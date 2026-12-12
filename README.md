# 飞行员资质台账

一个**纯静态、无构建**的网页工具：把金山多维表格导出的整份 Excel 拖进浏览器，就地算出每个人的**技术阶段、训练缺口、资质监控与预警**，并给出规章依据。默认数据不上传、不联网、只存在本机浏览器里；也支持**可选的云端数据源**——WPS AirScript 把整份快照推到自己的 Cloudflare KV，网页自动读取（见 `docs/云数据源-AirScript.md`）。

> 现在处于 P24：导入（P2）、规则层（P3）、外壳与驾驶舱/预警中心（P4）、四屏（P5）、打印/URL 筛选/手机卡片（P6）、资质长表与事件（P7）、全生命周期规划（P8）、大纲导航与跨页联动（P9）、跨表资质回退与全生命周期要求（P10）、页面合并与总览重构（P11）已完成；**导航拆回 19 个独立入口、标准化数据层、规则覆盖审计（P12）、预警按类别汇总（P13）、重点人员来源标记（P14）、导航回顶（P15）、全表数据底座与字段字典（P16）、总览重构（P17）、规则出处精确化（P18）、A320 训练大纲参考（P19）、无资质不预警（P20）、重点人员独立入口（P21）、A320 训练大纲知识库（P24）**已上线。A320 训练大纲（CSN-FLT-01-02，480 页）已按 PDF 页切成可检索知识库，从“规则与数据 → 训练大纲”进入，按页引用原文。侧栏 5 组，按“今日工作 → 人员 → 成长路径 → 事件与队伍 → 规则与数据”组织，审班提示单独置顶；页面按人、按生命周期、按事件查同一份标准化库，不再各扫一张工作表。**资质预警只对“有资质且已登记到期日”的人生成；没登记资质只做补录提示，不冒充“过期”。**

---

## 快速开始

1. 双击 `web/index.html`（Chrome/Edge）。
2. 线上打开 https://szxpd.776645.xyz ，两种进入方式：**输入密码**（读云端最新快照）或**选择 Excel**（本机解析，免密码）。
3. 云端数据取回后自动打开看板，并缓存在本机浏览器；本机 Excel 导入只在那台电脑生效，不写云端。
4. 只有审班任务表、没有人台账时（免密码）：进入后只开放「审班提示」与「数据源」两页，重点人员名单也在数据源页管理；人员台账之后可在数据源页补导入。

命令行/离线方式：

```powershell
# 从云端多维表格拉取最新数据，生成 data/build/data.js，再刷新网页
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1

# 用一份本地导出的 xlsx（离线）
.\tools\更新台账.ps1 -Local -Xlsx "D:\导出的台账.xlsx"
```

---

## 数据从哪来

| 来源 | 用途 | 说明 |
|---|---|---|
| 金山多维表格《飞行员台账》 | **唯一真源** | 48 张工作表、约 123 人、1130 数据行 |
| 导出的 `.xlsx` | 网页导入 | 必须导出全部工作表，表头在第一行 |
| 云端快照 `/api/ledger`（可选） | 密码进入后网页自动读取 | WPS AirScript 每次推整份快照到 Cloudflare KV；未配置或还没推送时，登录页会提示没有取到台账 |
| 《飞行技术管理手册》CSN-FLT-02 R08-28 | 规则与条款依据 | PDF 已转成知识库 `docs/kb/`，不用再翻原页 |

**只读约定**：云端那张多维表格只读，任何脚本/页面都不得写入、增删或改结构。`tools/pull-cloud.ps1` 只拉分页数据。

---

## 目录

<!-- tree:start -->
```
.agents/        项目规则（入库，DSH 每个会话自动读）
  rules/
    01-ui-design.md        UI：配色、排版、卡片、表格、窄屏的硬约束
    02-code-structure.md   代码结构：视图/引擎/规则/导入的分层与改动边界
    03-workflow-verify.md  验收流程：改动后必跑的门禁与手工检查清单
    04-temp-files.md       临时产物：只进 .tmp/，任务结束删除（细则见 docs/）
    05-skills.md           技能：本机 DSH 技能的调用时机与组合
.github/        CI：数据边界检查 + 全量回归
  workflows/
    ci.yml          push/PR 跑全量回归（缺数据时门禁 SKIP）
    guard-data.yml  数据边界：拦截 data/ 与导出文件入库，查 kdocs 链接
functions/      Pages 版适配器：_middleware.js 把请求转发给 worker/gate.js
  _middleware.js  Pages 适配：把请求转发给 worker/gate.js
tools/          本机脚本（不进网页，全部可提交）
  fixtures/
    mini-ledger.json
  hooks/                    git 钩子
    pre-commit  拦截 data/ 与导出文件入库
  icons/                    PWA 图标生成
    make-icons.py  生成 web/assets 下的图标
  kb/                       手册 → 知识库抽取管线 + 规则库生成 + 条款/同步回查
    anchors2.py          手册 PDF：定位条款在正文中的页码/锚点
    build_kb4.py         手册 PDF → docs/kb 的 JSON（条款/章节/索引）
    clause_check.js      代码里引用的条款号是否真在手册正文
    extract_flat.py      手册 PDF → 纯文本（不入库）
    gen_catalog_js.py    docs/kb/rules*.json → web/assets/rules-catalog.js
    gen_clauses_lite.js  规则用到的条款子集 → web/assets/clauses-lite.js
    gen_rules_json.py    规则表 md → rules-v2.json
    sync_check.js        发布物与知识库一致性 + 体积预算 + docs/ 引用检查（部署前必跑）
    tocparse.py          手册目录解析（标题层级/页码）
  wps-airscript/            WPS 侧脚本（粘到多维表格 AirScript 里运行）
    探针.js      只读自检：表头/行数/主键是否齐
    推送快照.js  整份快照 → POST /api/ingest（DRY_RUN 可先干跑）
  更新台账.ps1              一键：云端或本地 xlsx → dump → data.js
  audit_init.mjs            新建审计批次骨架并登记总账（--date/--name）
  build_cred_template.py    生成 docs/资质到期模板.xlsx
  build_training_kb.py      A320 训练大纲 PDF → web/assets/training-kb.js
  build-dump.js             从 xlsx 生成 data/work/dump.json（导入链路的中间产物）
  check-nav-scroll.mjs      导航点击后侧栏/整页回顶检查（Headless 截图对照）
  ego-*.mjs                 浏览器验收脚本（四屏/打印/大纲/预警/规则出处/字段字典/冒烟，需 Full Access）
  ego-registry.md           ego 验收脚本登记：每个脚本验什么、前置条件、维护约定
  gate_test.mjs             密码门与数据接口路由自测
  gen_schema.py             从 live-schema.json 重新生成 web/assets/schema.js
  gen.js                    从云端 dump 生成 data/build/data.js（旧入口，保留兼容）
  kb.py                     条款查询：python tools\kb.py 3.4.4.8
  live-schema.json          48 表字段字典的源数据（schema.js 的输入）
  local-config.ps1          本地配置：工作簿路径、dump/data.js 位置
  make_datajs.cjs           从整份 xlsx 重新生成 data/build/data.js
  parse.js                  旧版解析脚本（历史，保留）
  pull-cloud.ps1            云端分页拉取（只读）
  readme_tree.mjs           README 目录段生成/检查（--write / --check）
  regress.mjs               全量回归入口：门禁 + 信息型自测，末行 PASS n/n
  release_check.mjs         发布物版本号：按内容重写 index.html 的 ?v= 与 sw.js 的 CACHE（--write / --check）
  test_audit_archive.mjs    审计归档校验：骨架/字段/总账三方一致
  test_audit_roster.mjs     名单与审班联动回归：互斥只算作风/技术、健康三人制、三关只标注、台账不参与审班
  test_audit_rules.mjs      审班规则条款单一来源：条款号只从 audit-kb.js 取（不再手写分叉）
  test_boot_cloud.mjs       云端同步 / 1 小时自动检查 / 本地模式不轮询（vm 造环境，不启浏览器）
  test_boot_rebase.mjs      快照重算：data.js 的 tables 载入后按今天重算，asOf 保留（vm 造环境）
  test_boot_selfcheck.mjs   启动自检：缺脚本时点名文件，不再留白屏（vm 造环境）
  test_cache_sensitive.mjs
  test_clauses.mjs          规则出处审计：50 条规则条款均在库或外部依据，节选 ≤320 字
  test_cred_expiry.mjs      资质到期口径回归：有效/缺数据/未登记三态
  test_cycle.mjs            P10 回归：跨表资质回退、飞行经历、54 项要求完整性
  test_default_entry.mjs    默认入口：过门禁后落审班提示·需提示；冷启动忽略上次筛选（源码契约）
  test_docs.mjs             门禁：文档里的规则条数与 rules.js 实际条数一致
  test_ego_registry.mjs     门禁：ego-*.mjs 与登记表一一对应，且每个脚本首行写明验什么
  test_focus_parse.mjs      重点人员名单解析回归：四区块工作簿、三关列序纠正、跨类别合并、去重与跳过
  test_focus_split.mjs      P21 回归：重点人员关注在“人员”组、队伍事务不重复
  test_gitignore.mjs        仓库边界：AGENTS.md/.agents/rules 入库，data/、.tmp/、.dsh/ 仍忽略
  test_ingest.mjs           导入与规则回归（末行 PASS 才算过；没有私有工作簿时 test_ingest 打印 SKIP）
  test_ledger_api.mjs       云端台账接口自测（内存 KV，不联网）
  test_lifecycle.mjs        P8 回归：阶段映射、规划状态优先级、动作排序、engine 接入
  test_logout.mjs           退出登录清本机缓存与离线页面 / 正常进入不误清（vm 造环境）
  test_no_qual.mjs          P20 回归：无资质不产生到期预警；有等级无日期只报数据缺口
  test_p12.mjs              P12 回归：标准化数据层实体/查询/统计
  test_p7.mjs               P7 回归：身份解析、资质长表、事件归属、规则覆盖度
  test_parity.mjs           三路对拍：data.js / 导入页 / 云端算出的 people 逐字段一致（需工作簿，缺则 SKIP）
  test_raw_cols.mjs         门禁：raw 列选取——关键列（关注类别等）不被列上限截掉（模拟 WPS 表尾新列）
  test_rule_coverage.mjs    P12 规则覆盖审计：54 项要求 → 规则/手工，禁止缺规则
  test_rules.mjs            规则引擎回归：条数、条款依据、预警分级、触发/沉默
  test_share_card.mjs       发群提醒卡片：文字分组 / 裁剪 / 保存路径（vm，不启浏览器）
  test_sw_shell.mjs         SW 外壳：预缓存清单对齐 index.html、离线不拿 HTML 冒充脚本（vm 造环境）
  test_training_kb.mjs      P24 知识库：480 页/39 章/检索/节点页码
  test_training.mjs         A320 训练大纲审计：9 个节点页码/节选、6 条规则参考映射
  tree.json                 目录说明文字与分组（readme_tree.mjs 的输入）
web/            发布物（可直接静态托管）
  assets/               页面、引擎与样式（全部纯静态）
    views/                18 个页面视图（每个一个入口）
      alerts.js       预警中心：四级看板、筛选（进 URL）、抽屉、CSV 导出
      audit.js        审班提示：今日航段红线/重点人员/规则依据（只读参考）
      channel.js      晋升通道：副驾驶/机长/教员三页，阶段漏斗 + 看板 + 卡点
      cockpit.js      驾驶舱：四级 KPI、阶段态势、人员结构、资质与经历缺口、今日必办
      credential.js   资质监控台账：人 × 资质、30/60/90 天、证据列、覆盖度
      cycle.js        规则说明：14 阶段流程图、54 项要求、267 条手册规则目录与当前覆盖
      directory.js    功能目录：按任务找、5 组大纲、每页什么时候用
      events.js       事件追踪：8 类事件按人合并去重，同一件事只出现一次
      health.js       健康与体检：BMI/血压/锻炼/抽烟标签、BMI 分布、历史抽屉
      lifecycle.js    生命周期行动清单：风险→卡点→缺数据→可报检，点行进人员规划
      matrix.js       资质矩阵：九类运行资质 × 人、英语到期着色、覆盖度、资质台账入口
      person.js       人员规划：14 阶段时间轴、下一站、缺口与动作
      promotion.js    拟升级监控 / 左座监控：两道过渡关口的独立页
      quality.js      数据质量：规则覆盖、要求审计（要求→规则/手工/缺规则）、事件可归属率、资质覆盖率
      roster.js       人员名册：筛选、全量表格、个人档案抽屉、CSV 导出
      stage-board.js  阶段看板：14 阶段人数与名单（生命周期页依赖）
      team.js         队伍事务（整改/工作任务）+ 重点人员关注（独立 #/focus）；重点人员显示关注类别与分部/基地来源标记
      training.js     训练大纲检索页：章节索引 + 全文检索 + 按页抽屉
    app2.js               应用外壳：5 组 18 个独立入口、路由与旧 hub 地址跳转、面包屑、数据与规则页、打印页眉
    apple-touch-icon.png  iOS 主屏图标
    audit-data.js         审班规则与判定（条款号只从 audit-kb.js 取；审班只认上传名单，台账只在台账页）
    audit-kb.js           审班条款知识库（生成物：docs/kb/audit/*.json）
    audit.css             审班页版式（只作用于 #/audit）
    boot.js               引导：数据来源选择、云端快照、缓存、退出清缓存、启动自检
    clause-util.js        条款状态：手册正文 / 外部依据 / 缺失
    clauses-lite.js       规则引用的条款原文（生成物，抽屉里展示）
    cycle.js              全生命周期要求知识库：14 阶段、54 项资质/经历/起落/课程/年龄要求、法规条款
    db.js                 标准化数据层：人员/资质/事件/飞行经历/风险/规划摊平成实体，页面按问题查询
    engine.js             ★ 事实计算：阶段、剩余天数、缺口、资质长表、风险/事件旁挂（Node 与浏览器共用）
    favicon-32.png        浏览器标签图标
    focus-data.js         机密重点人员名单：解析基地四区块表、本机缓存、精简名单云端广播
    icon-*.png            PWA 图标（192 / 512 / maskable）
    icon.svg              矢量图标（清单与页面共用）
    identity.js           身份解析：姓名/工号/姓名+工号/多姓名串/自由文本（Node 与浏览器共用）
    ingest.js             48 表导入、清洗、校验
    lifecycle.js          全生命周期模型：14 阶段、下一站、就绪度、卡点、动作、时间轴（纯函数）
    print.css             打印/另存 PDF：A4 横向、页眉签字栏、表头重复
    raw.js                原始记录表抽取（队伍与事务用的 8 张表，随 DATA 一起存）
    rules-catalog.js      规则说明页目录（267 条，生成物）
    rules.js              ★ 规则判定：50 条可执行规则 + 条款/证据/动作 + 覆盖度（P3/P7/P12）
    schema.js             48 表字段字典（生成物）
    session.js            身份：管理员/普通/本机三角色（/api/session），只控制按钮显隐，真正的拦截在 Worker
    share-card.js
    theme.css             设计 token：主色/侧栏/间距/圆角/字体
    training-kb.js        A320 训练大纲 480 页知识库（按页切块，676 KB）
    training-lite.js      A320 训练大纲节选（CSN-FLT-01-02，9 个训练节点）
    training-util.js      训练大纲取原文/页码；只作“训练大纲参考”，不冒充手册依据
    ui.js                 共享小件：元素工厂、级别语义、抽屉、标签、对话框
    v2.css                设计系统 v2：卡片、表格、看板、抽屉、窄屏
    xlsx.js               工作簿解析（零依赖）
  _headers              部署头：缓存策略与安全头
  index.html            外壳：脚本顺序（xlsx→schema→ingest→identity→lifecycle→cycle→db→engine→rules→boot→ui→views→app2）
  manifest.webmanifest  PWA 清单（名称/图标/主题色）
  sw.js                 PWA 离线外壳：预缓存入口与静态资源，401 清缓存
worker/         部署密码门 + 云端台账接口（Cloudflare Worker，读 SITE_PASSWORD / INGEST_TOKEN）
  gate.js        密码门：登录页、cookie/票据、限流、静态资源与 /api 路由
  ledger-api.js  /api/ingest（推送，剔敏感列）、/api/ledger（读取，最小字段+限流）
.gitignore      忽略 data/、导出文件、.tmp/、.dsh/、PDF 与每日快照
AGENTS.md       DSH 会话入口：规矩索引与硬约束
README.md       本文件：来源、目录、命令、设计约束、部署
wrangler.jsonc  Cloudflare Worker/Pages 配置：静态资源目录、KV 绑定
```
<!-- tree:end -->

> 上面这段由 `node tools/readme_tree.mjs --write` 生成，**不要手改**；说明文字写在 `tools/tree.json`。
> 过程文件（截图、抓取脚本、中间数据）只放 `.tmp/`，任务结束整个删掉，不进目录树。

---

## 常用命令

```powershell
# 1. 回归（改 ingest/engine/rules 后必跑，末行要 PASS）
node tools\test_ingest.mjs
node tools\test_rules.mjs
node tools\gate_test.mjs          # 密码门与 /api 路由用例
node tools\test_ledger_api.mjs    # 云端台账接口：内存 KV 往返
node tools\kb\clause_check.js     # 代码里的条款号是否真在手册正文
node tools\kb\sync_check.js       # 知识库与网页发布物是否一致（部署前必跑）
node tools\release_check.mjs --check # 静态资源 ?v= 与 sw.js CACHE 是否随内容更新（--write 自动重写）
node tools\audit_init.mjs --date 2026-12-06 --name "全面审计"  # 新建审计批次骨架（docs/audit/<日期>/）
node tools\test_audit_archive.mjs  # 审计归档字段与总账校验（回归里也跑）
node tools\readme_tree.mjs --check # README 目录段是否与仓库文件一致

# 2. 手册条款查询（规则写进代码前先查原文）
python tools\kb.py 3.4.4.8
python tools\kb.py 90个连续日历日
python tools\kb.py --list

# 3. 手册换版后重建知识库（4 步，见 docs/kb/README.md）
python tools\kb\extract_flat.py
python tools\kb\tocparse.py
python tools\kb\anchors2.py
python tools\kb\build_kb4.py
    # 规则表有改动时，再补两步
    python tools\kb\gen_rules_json.py
    python tools\kb\gen_catalog_js.py
```

> Windows 提示：不要用管道接 `node`/`git` 的输出（本机沙箱会报 named pipe 拒绝）；中文乱码时先 `$env:PYTHONIOENCODING='utf-8'`。

---

## 设计约束（不要破）

1. **无后端、无框架、无构建**：双击可用、断网可看。改代码不需要 `npm`。
2. **默认数据不出本机**：解析与计算都在浏览器；仓库里 `data/**` 整目录忽略，`*.xlsx/*.csv/*.pdf` 全局忽略，另有 pre-commit 与 CI 双闸。启用云端数据源时，快照只进使用者自己的 Cloudflare KV（需显式配置 `LEDGER` + `INGEST_TOKEN`），不经过任何第三方服务。
3. **规则只有一份**：事实与阈值写在 `web/assets/engine.js`（算）与 `web/assets/rules.js`（判），页面里出现 `120`/`210`/`45` 这类数字就是 bug。
4. **每条预警可解释**：必须带条款号、算式、建议动作（见 `docs/架构-v2-确认.md` §7）。
5. **手册是权威**：判定口径以 R08-28 为准；存疑条款按更严一侧实现并标"待确认"。
6. **临时产物只进 `.tmp/`**：截图、抓取脚本、中间数据、无头浏览器 profile 一律放仓库根的 `.tmp\`（已在 `.gitignore`），**任务结束就删掉整个目录**；不要写进 `data/`、`outputs/`、`docs/` 或仓库根。交付物（模板、报告）才进 `docs/`；细则见 `docs/开发约定-临时产物.md`。

---

## 隐私

`人员综合信息`、`健康信息收集_月度` 含身份证、家庭、健康等信息。页面默认遮蔽敏感字段，导出前弹确认；不要把这些数据发给外部工具或粘贴到网上。

启用云端数据源后，快照会存进你账号下的 Cloudflare KV（键 `ledger:current`），并由 `/api/ledger` 在密码门之后提供给浏览器。**身份证号、手机号、住址、联系方式这类列在入库时就整列剔除**（护照有效期保留，PASS 规则要用），KV 里不留，响应里也不会有；`/api/ledger` 另有每 IP 每分钟 60 次的读取限流。Cloudflare 账号请开 2FA；`INGEST_TOKEN` 只发给 WPS AirScript，泄露后立即轮换。不想上云就删掉 `LEDGER` 绑定，接口自动 404，网页回到手动导入。

---

## 部署

`web/` 目录即发布物（`wrangler.jsonc` 的 `assets.directory` 就是 `./web`，实测整个目录 32 个文件 0.58MB）。也可直接丢到任意静态服务器或共享盘。

### 部署密码门（可选，只在云端生效）

`worker/gate.js` 是 Cloudflare Worker：**环境变量 `SITE_PASSWORD` 设了就要输密码，不设就直通**。本地双击 `index.html`（`file://`）没有服务端，永远不需要密码。

```powershell
npx wrangler secret put SITE_PASSWORD     # 普通用户密码：看数据、同步/清除本机数据
npx wrangler secret put ADMIN_PASSWORD    # 管理员密码：上传/修改云端审班与机密重点人员名单
npx wrangler deploy
```

两个密码都设时，输管理员密码进管理员角色、输普通密码进普通角色；只设 `SITE_PASSWORD` 时所有人都是普通用户，**没有任何人能改云端数据**。机密重点人员名单（.xlsx）只能管理员在「数据」页 →「审班数据源」上传，云端广播精简版（员工号/姓名/类别/级别）参与审班提示，普通用户看不到名单入口、人数与更新提示，重点人员板块也不显示「具体原因/管控措施」两列。角色写在 cookie 里只是前端按钮显隐，真正的拦截在 Worker（普通用户 `PUT/DELETE /api/audit`、`PUT/DELETE /api/focus` 一律 403）。

项目是 **Pages**（Git 自动部署）而不是 Worker 时：同一份逻辑由 `functions/_middleware.js` 转发，密码在 Dashboard → Pages 项目 → Settings → Environment variables（Production，选 Encrypt）里加，加完必须 **Retry deployment** 才生效。两种类型的分步截图级说明见 `docs/部署-密码门.md`。

行为：未登录时所有路径（包括 `/assets/clauses-lite.js`）返回 401 登录页（深蓝夜空 + 航迹云动画，纯 CSS/SVG，无外部图片），连条款原文都取不到；登录页提供两种进入方式——**密码进入**（只认云端快照，7 天 `HttpOnly; Secure; SameSite=Lax` cookie，时间戳 + 角色 + HMAC，不含明文密码，自动续期）与**选择 Excel 进入**（免密码，但只发 2 分钟一次性票据、换 1 小时本地会话，读不到云端接口）；改密码后旧 cookie 全部失效；访问 `/?logout=1` 可主动退出；被 401 过之后 Service Worker 会清缓存，避免断网时翻出旧外壳。本地 Excel 模式能看静态页面与规则，但拿不到人员数据。

`sync_check.js` 会检查 `run_worker_first: true`、`ASSETS` 绑定、以及代码里有没有写死密码；`node tools\gate_test.mjs` 覆盖密码门、两种进入方式与 `/api` 路由。细节见 `docs/部署-密码门.md`。

> 说明：这是门锁不是堡垒（密码共享即谁都能进）。要按内部资料级别保护，用 Cloudflare Access 或内网托管；`worker/gate.js` 与 Access 可以并存，也可以只要 Access。

### 云端数据源（可选）

想让网页打开就是最新台账，不再手动导 Excel：

```powershell
npx wrangler kv namespace create LEDGER   # 把返回的 id 填进 wrangler.jsonc
npx wrangler secret put INGEST_TOKEN      # 交互输入一串随机令牌（32 位以上）
npx wrangler deploy
```

再到 WPS 多维表格的 AirScript 里粘贴 `tools/wps-airscript/推送快照.js` 并填写 `TOKEN`，`DOC_NAME` 改成台账名（会显示在网页「数据源」卡片上）；先把 `DRY_RUN` 保持 `true` 干跑，行数对得上再改 `false` 发送；最后在 WPS「自动化」里加定时触发或手动运行。

没配置 `LEDGER` / `INGEST_TOKEN` 时，`/api/ingest` 返回 503、`/api/ledger` 返回 404；密码进入后页面显示“没有取到台账 + 回到登录页”，改用登录页的 Excel 入口仍可正常使用。完整步骤、Pages 版本配置、回滚与安全说明见 **`docs/云数据源-AirScript.md`**。

**知识库与部署的关系（容易踩的坑）**

| 在哪 | 是什么 | 会不会上线 |
|---|---|---|
| `docs/kb/*.json`、`*.md` | 知识库的**结构化源文件**（740 条款、267 条规则、条款索引） | 不会。只发布 `web/`，`docs/` 不参与 |`
| `web/assets/rules.js` | 50 条可执行规则的**代码**（手写） | 会 |
| `web/assets/rules-catalog.js` | 267 条规则表的**发布副本**（`tools/kb/gen_catalog_js.py` 生成） | 会 |
| `web/assets/clauses-lite.js` | 规则会用到的条款原文子集（当前 138 条，`tools/kb/gen_clauses_lite.js` 生成） | 会 |
| `docs/.../手册 R08-28 正文.pdf` | 手册原件 | **从不入库**（`.gitignore` 里的 `*.pdf`） |
| `docs/kb/manual*.txt` | 手册正文的纯文本副本 | **不入库**（`.gitignore` 已忽略），本地生成 |

所以：浏览器**不读** `docs/kb`，条款原文与规则表都在上面三个 js 里；`docs/kb` 的结构化产物（`clauses.json`、`rules*.json/md`）应提交，手册正文副本与 PDF 不提交；改了源文件后必须重新生成发布副本，否则线上还是旧条款——这正是 `node tools\kb\sync_check.js` 要拦的事（比对条数、条款覆盖、`docs/` 引用、体积预算）。

手册换版时，PDF 只存在于本地：把新 PDF 放到 `docs/`，按"四条命令"第 3 步重跑，再重生成两个 js，最后跑一遍 `sync_check.js` 与三套回归。

发布前确认：仓库里没有 `data/`，`sw.js` 的缓存版本号已随资源更新，`sync_check.js` 末行 PASS，`node tools\test_ledger_api.mjs` 末行“全部通过”；要开密码门就先 `wrangler secret put SITE_PASSWORD` 再部署。

> 公开站提示：`web/` 里的 267 条规则与 138 条条款原文会随站点公开（人员数据始终不进站点）。要么开上面那个密码门，要么用 Cloudflare Access，要么内网托管。

---

## 文档

| 文件 | 内容 |
|---|---|
| `docs/架构-v2-确认.md` | **当前架构基准**：分层、数据契约、规则层、6 屏 IA、设计系统、路线图、待拍板项 |
| `docs/数据解剖与字段映射-v1.md` | 48 表角色判定、实体字段映射、规范化规则、导入契约 |
| `docs/P2-导入引擎-实现说明.md` | 导入器分层、17 类校验码、实测数据、已知限制 |
| `docs/P3-规则层-实现说明.md` | 规则对象、规则分布、实测计数、沉默原因、回归命令 |
| `docs/P4-骨架与驾驶舱-实现说明.md` | 六屏外壳、驾驶舱/预警中心、数据流、视觉规范、实测与已知问题 |
| `docs/P5-四屏-实现说明.md` | 人员名册/晋升通道/资质矩阵/队伍与事务：数据流、每屏实现、实测、限制 |
| `docs/P7-资质与事件-实现说明.md` | 资质长表、身份解析、9 条死规则修复、规则覆盖度、验收与下一步 |
| `docs/P8-生命周期-实现说明.md` | 14 阶段模型、状态判定、动作优先级、生命周期页、规划 tab、验收与限制 |
| `docs/P9-导航与联动-实现说明.md` | 5 组大纲导航、功能目录、事件去重、跨页 URL 联动、验收与限制 |
| `docs/P10-全生命周期要求-实现说明.md` | 跨表资质回退、飞行经历、54 项要求、条款核对、验收与限制 |
| `docs/P11-导航合并与总览-实现说明.md` | 7 项任务入口、二级分栏、旧地址重定向、总览缺口卡（P12 已拆回独立入口，保留作历史） |
| `docs/P12-标准化数据层与导航-实现说明.md` | 18 个独立入口、标准化库实体/查询、50 条规则、54 项要求审计、验收与限制 |
| `docs/P13-预警分类与导航修复-实现说明.md` | 预警按 5 类汇总、成长路径白屏修复、全部功能单行、验收 |
| `docs/P14-重点人员来源标记-实现说明.md` | 关注类别汇总、分部内/基地审班标签、审班数据匹配、验收 |
| `docs/P15-导航回顶-实现说明.md` | 导航点击后侧栏/整页回顶，桌面与移动端验收（并入 P16 提交） |
| `docs/P16-全表数据与字段字典-实现说明.md` | 48 表重建、data.profile、字段填充率、全表冒烟、限制 |
| `docs/P17-总览-实现说明.md` | 今日运行/人员结构/资质与经历缺口、数据口径、下钻、验收、限制 |
| `docs/P18-规则出处精确化-实现说明.md` | 依据只取手册、外部口径不展示、条款节选边界、规则映射审计、验收 |
| `docs/P19-A320训练大纲-实现说明.md` | A320 训练大纲 9 个训练节点、页码/原文、规则参考映射、与手册依据分层、验收 |
| `docs/P20-无资质不预警-实现说明.md` | 有资质才预警：有效/缺数据/未登记三态、到期台账口径、规则与测试 |
| `docs/P21-重点人员独立入口-实现说明.md` | 重点人员关注从队伍事务拆到人员组：独立 #/focus、来源标记保留、旧 #/team 只留整改/任务 |
| `docs/P24-A320训练大纲知识库-实现说明.md` | 480 页知识库生成、章节索引、全文检索、6 条规则训练节点引用、限制 |
| `docs/数据源管理与退出登录.md` | 配置页切换/清除数据源、退出登录（保留或清空）、无数据遮罩 |
| `docs/部署-密码门.md` | 环境变量 `SITE_PASSWORD` 密码门：原理、配置、行为、自测、局限 |
| `docs/云数据源-AirScript.md` | WPS AirScript → Cloudflare KV → 网页：KV/令牌配置、WPS 操作、行为、回滚、安全 |
| `docs/kb/README.md` | 手册知识库：抽取原理、文件说明、查询方式、重生成步骤 |
| `docs/kb/rules-train.md` / `rules-qual.md` | 267 条规则表（训练章 166 / 资格章 101）与存疑清单 |
| `docs/kb/rules-v2.json` | 规则库机器可读版（规则代码与说明页的数据源） |


