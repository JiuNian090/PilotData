# SZXPilotData 只读审计与改造计划

- 项目：`E:\Code\CSNcode\SZXPilotData`（深圳飞行五分部 飞行员资质台账 / 搭组核查）
- 日期：2026-12-06
- 方式：四路并行只读子审计（架构 / 正确性 / 安全 / 可维护性）+ 主审复核关键结论
- 边界：**未修改项目任何文件**；所有命令只读，输出存于本工作区 `drafts/szxpd-audit/`

---

## 一、结论

底子比多数个人长期项目干净：状态集中、分层清楚、文档密度高，"无框架 / 无构建 / 数据不出本机"三条硬约束基本守住。

真正的问题不是"写得乱"，而是 **门禁是红的、接缝在漏水**：

- 发布检查 `sync_check` 自己就是 FAIL 的，等于没有发布门；
- 16 个测试没有一个跑在 CI 里，其中 2 个当前就是红的；
- 4 个 P0 会让使用者看到错数、或以为导入成功其实丢了数据。

所以改造方向不是重写，是 **先修绿门禁，再焊死接缝**。

---

## 二、P0：本周修（全部有代码级证据）

| # | 问题 | 证据 | 用户可见影响 | 修法 |
|---|---|---|---|---|
| P0-1 | **"今天"恒早一天** | `web/assets/engine.js:106` 本地零点，`:130` `fmtToday()` 却用 `toISOString()`；`:112`/`:131` 同病；`web/assets/lifecycle.js:80` 默认值同样 UTC；用法 `engine.js:910`、`:964`、`rules.js:458` | 上海时区下所有"剩余天数/预警"差一天；同一个人体检证在列表报红、规则却报黄（实测：列表剩 30 天，规则按 31 天算） | 本地日期函数（`getFullYear/getMonth/getDate`），禁 `toISOString().slice(0,10)` 做本地日期 |
| P0-2 | **内置快照的"今天"冻结在构建日** | `data/build/data.js` `meta.today=2026-12-04`；`web/assets/boot.js:79-82` 原样采用；全仓 `computeEngine` 只在 `app2.js:589`、`boot.js:292/308` 调用 | 双击打开永远显示 12-04 的剩余天数；"已到期"迟迟不出现（或反之） | 启动时用当前日期重算 days/plan，或至少顶部常驻"数据截至 X"并重算规则 |
| P0-3 | **本地导入 5 分钟后被静默回退** | `app2.js:594` 写 `szw5_data_src_v1` 缺 `local:true`；`boot.js:73-78` 只认 `local===true` 或 5 分钟内；`boot.js:79-82` 超时后用 `data.js` 覆盖（`boot.js:295` 的 `applyLocalFile` 是对的，导入路径没走它） | 导入成功 → 过几分钟刷新 → 回到旧数据，用户以为存住了 | 导入统一走 `applyLocalFile` 或写入持久 `local:true` |
| P0-4 | **发布检查自己 FAIL** | `node tools/kb/sync_check.js` exit=1：`RULE_COUNT=40` 而实际 50；8 条规则的条款不在 `clauses-lite.js`（`CP_A2_450D`、`CP_A2_24M`、`CP_B_540D`、`CP_B_210D`、`CP_C_540D`、`CP_D_540D`、`CP_E_540D`、`EN_EXP`）；`training-kb.js` 的 `docs/` 是数据字段误报 | CI 的 kb-sync 一直红 → 没人再信发布门 | 基线改 50 / 补 8 条条款 / 跳过数据字段；验收：exit 0 |
| P0-5 | **回归门不绿** | `node tools/test_rules.mjs` exit=1（29 项：27 条只挂 EXTERNAL、2 条 `kind="exp"` 不在白名单）；`test_ingest` 末行 SKIP（`:14` 查 `data/深圳五分部.xlsx`，实际在 `data/raw/`）；16 个测试末行不统一 | 改规则不知道有没有改坏 | 二选一：条款 id 指向真实条款，或白名单显式化；统一 `RESULT: PASS/FAIL` 末行；CI 跑 |

---

## 三、P1：修完 P0 再动

### 正确性
- `LDG_90D` 永不告警：`rules.js:409` 要求 `c.expires`，`engine.js:661-665` 偏写 `expires:null`。
- `CP_B_210D` 挂错阶段：`rules.js:105` 写 `CP_B`，`cycle.js:134` 实为 CAP_A 的 210 天。
- 复合等级被吞：`lifecycle.js:22` 的 `/教员/` 排最后，8 名"B类教员"被判 INS 终态；而 `engine.js:486` 注释说"教员资格旁挂，不占技术等级"。**已确认：教员算技术等级**，此处需修：`stageOf()` 先匹配技术等级前缀（B 类副驾驶等），"教员"只作旁挂标记，不单独成为阶段（或按等级序把 B类教员排到 B 类副驾驶之后）。
- 脏日期变有效：`engine.js:86-96` 不校验月日，"2026-13-45"能过；`engine.js:571` 对 NaN 返回 valid。
- 阈值三处重复：`cockpit.js:72-74`、`credential.js:46-48`、`channel.js:86/480`；730/1095/183 天与日历月对不上。

### 安全隐私
- 退出登录不断网可看：`sw.js:72-97` 只清 401；`boot.js:85-88` 有缓存就渲染；`app2.js:292` 退出默认保留数据 → 共用机 B 断网能看到 A 的健康/谈心/重点管控。
- `local` 免密入口换 cookie（`gate.js:93-96,134-149`），匿名可下拉受保护的条款/规则/训练知识库；与部署文档自相矛盾。
- 未配 `SITE_PASSWORD` 时全站与 `/api/ledger` 直通（`gate.js:60-67`）。
- 登录无速率限制（`gate.js:102` 只 sleep 400ms）。
- `/api/ledger` 原样返回整份快照含身份证列（`ledger-api.js:84-96`）。
- `.tmp/p1/profile-mobile` 里有 `Login Data` / `Network/Cookies` 明文。

### 架构接缝
- 审班双真源：`audit-data.js:15-31,264-372` 硬编码，`audit-kb.js` 才是生成库；条款分叉 `audit-data.js:284` 3.1.2 vs KB A08 2.4.1.1。
- 40 个脚本只靠 `index.html` 顺序，无依赖声明/启动自检；`views/lifecycle.js:37` 依赖第 33 位的 `SZStageBoard`；`person.js` 排在 `app2.js` 之后。
- SW 预缓存不带 `?v=` 且漏 `theme.css`（`sw.js:4-56`）；`sw.js:96` 兜底把 index.html 当 JS/CSS 返。
- 两套部署并存（`wrangler` 的 `gate.js` + `functions/_middleware.js`）。
- 生成物不能全量重建：`audit-kb.js` 无生成器；`schema.js` 指向已失效的 `_work/gen_schema.py`。

### 治理
- `.agents/rules` 与 `AGENTS.md` 被 `.gitignore:49-50` 排除，但 AGENTS.md 说"入库"；`git ls-files` 实测 164 个跟踪文件里一个都没有。
- `docs/开发约定-临时产物.md` 不存在；rules 03 的 `node tools/regress.mjs` 不存在；`.tmp/audit-fixtures/` 不存在。
- pre-commit 未随仓库携带，`.git/hooks` 无已安装钩子。
- 仓库卫生：`.tmp/` 430 文件 17.2MB（含 135 张截图、完整 Chrome profile），占全库磁盘 81%；24 个 `*.old` 全是 Chrome 日志不是源码备份。

### 文档漂移
- README:44 脚本顺序漏 7 类且 "views→app2" 写反；README:46 "5 组 18 入口" vs 实测 7 组 20/21；README:186 "32 文件 0.58MB" vs 53 文件 1.66MB。
- `docs/架构-v2-确认.md:43` 写"6 屏"、`:273` 引用不存在的 `SZApp`。

---

## 四、P2（速览，不影响使用）

版本号手工改 43 处；`.tmp` 磁盘卫生；CSV 注入（`roster.js:398`）；`audit.js:723` 未转义 `join`；无 CSP/HSTS；HMAC 直接拿密码当密钥；视图绕过 `db` 直读 `D.raw`（`health.js:17`、`quality.js:164`、`team.js:88`）；工具平铺 57 个、10 个 ego 脚本写死 `E:/Code`。

---

## 五、改造计划（三阶段，带验收）

### 阶段 0 · 预备（1 小时）
1. 确认两个业务口径：① "B类教员"算不算技术等级；② 页面是否要常驻"数据截至日"。
2. 备份 `data/build/` 与 `.agents/`（复制到 `.tmp/backup-日期/`）。
3. 清理 `.tmp` 17.2MB（走统一删除脚本，回收站优先）。
4. 在项目建 `drafts/`，之后所有过程文件进这里。

### 阶段 1 · 止血（半天）
修 P0-1～P0-5，验收命令：

```bat
cd /d E:\Code\CSNcode\SZXPilotData
node tools\kb\sync_check.js        :: 期望无 FAIL，exit 0
node tools\test_rules.mjs          :: 期望 RESULT: PASS，exit 0
node tools\test_ingest.mjs         :: 期望 PASS（或明确 SKIP 且 exit 0 带原因）
```

手动验收：
- 系统时间 12-06 打开页面，`meta.today` 显示 2026-12-06；
- 导入 Excel → 等 6 分钟 → 刷新 → 数据仍在；
- 断网刷新 → 顶部能看到"数据截至 X"。

### 阶段 2 · 结构（2–3 天）
- 安全三条：退出登录清缓存（或强制联网校验）、`local` 改一次性票据、`/api/ledger` 最小字段 + 限流。
- 架构三条：审班条款单一来源、SW 缓存带版本号、启动依赖自检。
- 治理三条：`.agents` 入库、补 `docs/开发约定-临时产物.md`、`regress.mjs` 补上或删引用。
- 验收：同一份数据在 `data.js` / 导入 / 云端三条路径算出的 `people` 逐字段一致（写一个对拍脚本，进 `tools/`）。

### 阶段 3 · 流程（持续）
- CI（GitHub Actions）跑 `test_rules / sync_check / test_cycle / gate_test / ledger_api`；
- README 的目录段用脚本生成，禁手写；
- 发布检查脚本自动 bump `?v=` 与 SW 版本；
- 每季度复跑本审计，对照 P1 清单销项。

### 不做（守住项目硬约束）
不引框架/构建/依赖；不重写视图；不发一行数据出本机；不全量重构 `app2.js`（只拆导入与退出路径）。

---

## 六、这套工作流的实话

**有效的**：4 路并行约 20 分钟，产出 40 余条带文件行号的结论；主审复核了 6 条关键 claim（sync_check、test_rules、日期偏移、导入回退、跟踪文件、文档缺失），**全部坐实**。

**误报 / 待确认**：
- 24 个 `.old` 被当成"源码备份"，实为 Chrome `LOG.old`（子代理误报）；
- "B类教员判 INS" 与 `engine.js:486` 注释矛盾，但可能是刻意设计，需业务确认；
- `sync_check` 里 `training-kb.js` 的 `docs/` 引用是数据字段，属检查器误报。

**结论**：pstack 真正可移植的是"分工 + 复核"，不是 slash 命令。建议把这套固化成 skill：`arch-design` / `project-audit` / `refactor-plan` / `verify`，并强制"每条结论带证据 + 主审复核"两道。

---

## 七、交接约定

1. **"B类教员"算技术等级**（用户 2026-12-06 确认）→ P1 的 INS 判定按上条修法处理。
2. **所有修复在项目工作区 `E:\Code\CSNcode\SZXPilotData` 进行**，本工作区只保留审计报告与证据，不改项目代码。
3. 修完 P0 后按「阶段 1 验收命令」跑一遍；报告留在本工作区 `drafts/szxpd-audit/`，验收时一并清理。

