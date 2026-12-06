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
