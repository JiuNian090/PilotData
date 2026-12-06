# 规则 04 · 临时产物与清理

适用：任何会产生截图、脚本、导出、测试数据的任务。本文件即完整说明（本机维护，不入库）。

## 唯一临时目录

仓库根 `.tmp/`（已 gitignore，`git check-ignore -v .tmp` 可验证）。按任务开子目录：

```
.tmp/
  audit-fixtures/    # 审班页截图与 CDP 脚本
  matrix-shots/
  import-check/
```

## 任务结束就删

```powershell
Get-ChildItem .tmp -Recurse -File | Measure-Object Length -Sum   # 看体量
Remove-Item .tmp -Recurse -Force -ErrorAction SilentlyContinue   # 清空
```

写在 `$env:TEMP` 下的同样要删，不要留在机器上。

## 不要写进

| 位置 | 只放 |
|---|---|
| `data/` | 原始工作簿、`data/build/data.js` |
| `docs/` | 交付文档、模板 |
| 仓库根 | 入口文件、`README.md`、`AGENTS.md`、`.gitignore` |

`outputs/` 已废弃，不要再建。

## 交付物

模板（如 `docs/人员运行资质补录模板.xlsx`）进 `docs/`；`.xlsx` 被全局 ignore，需要入库时单独确认，不要默认加例外。
