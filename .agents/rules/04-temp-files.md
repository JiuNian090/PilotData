# 规则 04 · 临时产物与清理

适用：任何会产生截图、脚本、导出、测试数据的任务。完整约定见 `docs/开发约定-临时产物.md`（随仓库发布，冲突时以它为准）；本文件只列要点，供本机会话快速读取。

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
pwsh -NoProfile -File C:\Users\Jiunian\.dsh\tools\recycle.ps1 -Path .tmp   # 进回收站，可恢复
# 回收站不可写（workspace-write 沙箱）时：同上加 -Permanent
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
