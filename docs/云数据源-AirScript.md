# 云端数据源：WPS 多维表格 → AirScript → Cloudflare KV → 网页

目标：**在 WPS 多维表格里改一条记录，网页刷新就能看到**，不再“导出 xlsx → 拖进网页”。

```
WPS 多维表格
   │  ① AirScript 读取全部数据表，打包成“整份快照” JSON
   │  ② HTTP.post → https://szxpd.776645.xyz/api/ingest（Bearer INGEST_TOKEN）
   ▼
Cloudflare Worker/Pages Function（worker/gate.js + worker/ledger-api.js）
   │  ③ 校验 token、清洗数据，写入 KV 的 ledger:current
   ▼
浏览器打开 https://szxpd.776645.xyz
   │  ④ boot.js 读 /api/ledger（仍在站点密码门之后）
   │  ⑤ 在浏览器里跑 ingest.js + engine.js，规则和 tools/gen.js 完全同一份
   ▼
   看板
```

关键点：

- **页面不直连 WPS**，不把 WPS 的 app_id/secret 放进前端。
- **推送的是整份快照，不是增量**。Webhook 给的是变更记录，48 张表合并容易错；整份替换简单、可重放、失败不污染上一版。
- **推送全有或全无**：任一张表读取失败，AirScript 直接中止，不会用残缺数据覆盖云端。
- 没配置 `LEDGER` / `INGEST_TOKEN` 时：`/api/ingest` 返回 503，`/api/ledger` 返回 404，网页行为与现在完全一样。

---

## 一、Cloudflare 侧（一次性，约 5 分钟）

> 本项目线上是 **Cloudflare Pages + Git 集成**：项目名 `pilotdata`，生产分支 `main`，
> 推送到 `main` 就自动发布（不是 `wrangler deploy`）。下面按这条路径写；
> Workers 路径只作为以后迁移的备选。

### A. Pages（本项目实际使用的路径）

已完成（2026-12-04，Jiunian 账号）：

- KV 命名空间 `LEDGER`：id `6f147d048c8f45bf8c4e18ad8539def4`
- Secret `INGEST_TOKEN` 已写入 production

还差一步，只能在控制台点（命令行的 `pages secret put` 管不到绑定）：

1. 控制台 → **Workers & Pages** → `pilotdata` → **设置 / Settings** → **绑定 / Bindings**
2. 添加 → **KV 命名空间 / KV namespace**
3. 变量名 `LEDGER`，命名空间选 `LEDGER`，保存
4. **Deployments** → 最新一次部署右侧 `⋯` → **Retry deployment**（绑定要新部署才生效）

之后每次改代码：`git push origin main` 即可，不需要手动上传。

### B. Workers + Assets（备选，当前未启用）

```bash
npx wrangler kv namespace create LEDGER          # 建命名空间，记下 id
# 把 id 填进 wrangler.jsonc 的 kv_namespaces（文件里已留好注释位置）
npx wrangler secret put INGEST_TOKEN             # 写入推送令牌
npx wrangler deploy
```

> 令牌生成：PowerShell `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`，
> 或 `openssl rand -hex 32`。不要用生日、手机号。

### 验证接口

```bash
# 未带 token：应返回 401
curl -i -X POST https://szxpd.776645.xyz/api/ingest -H "Content-Type: application/json" -d "{}"

# 带对 token、空数据：应返回 400 no_sheets（说明鉴权已通过）
curl -i -X POST https://szxpd.776645.xyz/api/ingest \
  -H "Authorization: Bearer <INGEST_TOKEN>" -H "Content-Type: application/json" \
  -d "{\"sheets\":[]}"
```

---

## 二、WPS 侧

### 1. 先跑探针，确认环境

打开多维表格 → 右上角「扩展 / 工具」→ **AirScript**（脚本编辑器）→ 新建脚本 →
粘贴 `tools/wps-airscript/探针.js` → 运行 → 看日志。

- 能打印出「工作表数量」「字段列表」「GetRecords 内容」→ 环境可用。
- 报 `Application 未定义` / `Sheet 未定义` → 进错编辑器（进成了表格/文字的 AirScript），
  或这个版本还不支持多维表格数据表。
- 报 `HTTP 未定义` → 还没加「网络API」服务（见下一步）。

### 2. 添加网络服务

脚本编辑器工具栏 → **服务** → 添加 **网络API**。这一步只做一次。

### 3. 跑推送脚本（先干跑）

> 2026-12-04 实测（脚本环境 2.0）：`Application.Sheet/Field/Record` 全部可用；
> `GetRecords` 返回 `{records:[{id, fields}]}`，**没有 `Offset` 字段**，所以脚本自己递增
> `Offset`、读到不足 `PageSize` 就停。字段值按「字段显示名」作为 key 返回。

粘贴 `tools/wps-airscript/推送快照.js`：

1. `TOKEN` 填成和 Cloudflare 的 `INGEST_TOKEN` 一模一样。
2. 保持 `DRY_RUN: true`，运行。日志里应看到每张表的行数、总字符数，以及
   「表名示例：人员基础信息 / 人员综合信息 / …」——表名必须是真的中文名，
   如果显示「未命名表N」或提示读不到 Name，把那行日志发我。
   对照一下：约 49–60 张表、约 120 人；如果某张表 0 行，先确认它本来是不是空表。
3. 行数对得上，把 `DRY_RUN` 改成 `false`，再运行一次。
   日志应出现 `HTTP 200` 和 `{"ok":true,...}`。

### 4. 让它自动跑

多维表格 → **自动化** → 新建：

- 触发条件：**定时触发**（例如每天 07:30）或 **Webhook 触发**；
- 执行动作：**执行 AirScript 脚本** → 选上面的推送脚本。

WPS 各版本入口略有差异；如果找不到「执行 AirScript 脚本」这个动作，就先用**手动运行**
（每天上班点一下，30 秒），或退一步用定时导出 xlsx + 手动拖入，功能不受影响。

> 令牌写在 AirScript 里，能编辑这张表的人都能看到。建议：令牌只用于 `/api/ingest`，
> 泄露了就 `wrangler secret put INGEST_TOKEN` 换一个，旧令牌立刻失效。

---

## 三、网页侧行为

登录页提供两种进入方式：

- **密码进入（云端）**：拿到 7 天有效的密码 cookie，页面只认云端快照；之前留在浏览器里的旧 Excel 缓存会被清掉，避免旧表盖住云端数据。
- **选择 Excel 进入（本地）**：不用密码，选一份 `.xlsx` 后暂存进浏览器 IndexedDB，解析成功再打开看板；数据只在这台电脑，`/api/ledger` 对本地模式返回 401，看不到云端。
- 两种方式都会在「数据与规则 → 数据源」显示来源：「文件名 + 云端/本地」标签、获取时间、最后修改时间与修改人。点「切换数据源」会清空本机数据并退回登录页重新选。

`web/assets/boot.js` 的数据优先级：

1. 本地 Excel 模式导入的 xlsx（`kind:"xlsx", local:true`）——一直用到用户切换数据源；
2. 密码模式下手动导入的 xlsx（5 分钟内优先，之后让位云端）；
3. 本地开发用的 `../data/build/data.js`（`window.DATA`）；
4. **云端快照** `/api/ledger`：5 分钟内直接用 localStorage 缓存；
5. 旧缓存兜底。

细节：

- 第一次打开且没有缓存：显示「正在从云端获取台账…」，成功后写入缓存并刷新。
- 已有缓存：先把旧数据渲染出来，后台再对一次云端；**只有 `at` 变了才刷新页面**，平时无感。
- 云端 404（没配置）→ 回到原来的「导入 Excel」引导页，不报错。
- 云端 500/断网 → 继续用缓存；没有缓存才显示错误 + 引导页。

缓存里的 `src` 会记录 `{kind:"cloud", doc, at, runId, fetchedAt}`，登录页「切换数据源」会一并清掉。快照里的 `doc` 来自 AirScript 的 `CFG.DOC_NAME`（`DOC_NAME` 留空时自动读取文档名），显示在数据源卡片上。

---

## 四、安全与隐私

- 快照存在 Cloudflare KV，键名 `ledger:current`，只有绑定了 `LEDGER` 的 Worker 能读；
  浏览器必须**先过站点密码门**才能请求 `/api/ledger`。
- `/api/ingest` 用 Bearer token，比较时先做 SHA-256 再定长比较，避免时间侧信道。
- 不要把这套 token / KV 读权限给无关的人；离职或换人时轮换 `INGEST_TOKEN`。
- 快照包含「人员综合信息」「健康信息收集_月度」等敏感表（身份证、家庭、健康）。
  既然放上云，就按内部敏感数据对待：Cloudflare 账号开 2FA，密码门密码定期换。
- 如果哪天不想上云：删掉 KV 绑定或 `INGEST_TOKEN`，接口自动失效，网页回到手动导入模式，
  已在浏览器里的缓存不受影响。

---

## 五、回滚

| 想回退的部分 | 操作 |
| --- | --- |
| 网页不再读云端 | 删 `LEDGER` 绑定并重新部署（`/api/ledger` → 404，走引导页） |
| 只停推送 | 删掉 WPS 自动化 / 把脚本 `DRY_RUN` 改回 `true` |
| 换令牌 | `wrangler secret put INGEST_TOKEN`（Pages 改环境变量）后重新部署 |
| 清空云端快照 | `npx wrangler kv key delete --binding LEDGER ledger:current` |

前端与接口是解耦的：接口 404 时前端一定回落到手动导入，不会白屏。

---

## 六、常见问题

**Q：为什么不用 Webhook 直接把变更推到网页？**
Webhook 推的是“某几条记录变了”，不是整表；48 张表要做增量合并、处理删除、乱序、重试，
任何一处错都会让台账长期偏差。整份快照每次全量替换，逻辑简单，出错也能靠下一次推送自愈。

**Q：一次推送多大？**
实测整份 dump 约 700KB–1MB JSON；KV 单值上限 25MB，接口限制 8MB，够用。
AirScript 的 `HTTP.post` 超时上限 60 秒；如果日志里出现超时，把 `PAGE_SIZE` 降到 100 以下
或分两次推送（先推基础表，再推其余表）——目前不需要。

**Q：网页上改了数据会回流 WPS 吗？**
不会。这条链路是单向只读；网页只做展示和计算。

**Q：本地双击 `index.html` 会去请求云端吗？**
不会。`location.protocol === "file:"` 时跳过云端逻辑，仍然走本地导入。
