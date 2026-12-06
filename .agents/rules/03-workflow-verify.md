# 规则 03 · 改动验证与截图

适用：任何改 `web/` 的任务，交付前必须走一遍。

## 1. 语法

```powershell
$node = 'C:\Users\Jiunian\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
& $node --check web\assets\views\<page>.js
```

改 `engine.js / rules.js / ingest` 还要跑回归：

```powershell
node tools/regress.mjs   # 全量门禁，末行必须是 PASS n/n（失败会列出哪条）
```

推送前想先看 CI 会怎么判：同一条命令在干净检出里跑（没有 `data/`、没有 `data/build/data.js`），
依赖工作簿的门禁应输出 `SKIP` 而不是 FAIL：

```powershell
git clone . ..\tmp-ci; cd ..\tmp-ci; node tools/regress.mjs
```

GitHub 侧的 `.github/workflows/ci.yml` 就是这条命令；`data/**` 不入库，所以 CI 上那几条是 SKIP。

改目录结构（新增/删除/改名文件、加目录）后，README 的目录段要重新生成并检查：

```powershell
node tools/readme_tree.mjs --write   # 按 git 跟踪的文件重写 README 目录段
node tools/readme_tree.mjs --check   # 只检查（回归里也跑，末行要 PASS）
```

目录段**不要手改**；新文件要写说明就往 `tools/tree.json` 的 `desc` 里加一行。

## 2. 真机渲染

浏览器截图不要用会报错的会话内截屏；用无头 Chrome + CDP 脚本（放 `.tmp/`）：

- 启动参数必须带 `--force-device-scale-factor=1`（否则 3–4 倍缩放）、`--allow-file-access-from-files`；
- 每个页面 `Network.setCacheDisabled{true}`，否则 file:// 会吃旧 CSS；
- 视口 1440×1400 切片，移动端 390×844；脚本参考 `.tmp/audit-fixtures/shot.mjs`。

## 3. 数据

- 审班/导入类页面必须用**真实工作簿**验证一遍（`data/raw/*.xlsx`）；样例数据只用于边界测试，不写进仓库。
- 改解析逻辑后，打印关键统计（航班数、人次、匹配数、分级数）与页面显示核对。

## 4. 自查清单

- [ ] 页面能打开，控制台无报错
- [ ] 1440 宽不横向溢出；390 宽卡片化正常
- [ ] 表格头不压行、宽表可横滑
- [ ] 文案符合 `docs/UI-文案规范.md`
- [ ] 没有重复计数、没有新增色值
- [ ] `impeccable detect web` 无新增告警
- [ ] 版本号已 bump
- [ ] `.tmp/` 已清空
