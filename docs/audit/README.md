# 审计归档

本目录保存「每次审计」的批次记录，解决两个问题：审计结论过两个月就没人知道落在哪张表、修没修；以及下次审计不知道从哪儿查起。

## 结构

| 位置 | 内容 |
| --- | --- |
| `docs/audit/audit-log.json` | 审计总账：批次、日期、当时的 git HEAD、状态（open / closed） |
| `docs/audit/templates/sections.json` | 审计章节骨架：每次审计都按这六个章节查 |
| `docs/audit/templates/finding.json` | 单条问题的字段规范（`tools/test_audit_archive.mjs` 按它校验） |
| `docs/audit/<批次 id>/sections.json` | 该批次的实际审计结果，按章节挂 `findings` |
| `docs/audit/<批次 id>/` 下其它文件 | 证据：截图、探针输出、对拍结果，文件名写清是哪条 finding |

批次 id 用日期（`2026-12-06`），同一天多次审计加后缀（`2026-12-06-2`）。

## 六个章节

| key | 关注什么 |
| --- | --- |
| `security` | 认证、授权、数据边界、密钥与票据、越权读取 |
| `correctness` | 规则、引擎、导入、快照重算的判定是否正确、是否能复现 |
| `architecture` | 单一真源、模块依赖、启动顺序、缓存与版本号 |
| `data` | 数据模型、敏感字段、离线缓存、导入/云端/本地三路一致 |
| `delivery` | 构建、CI、隔离发布、版本号、目录与文档漂移 |
| `maintainability` | 门禁与回归、临时产物、规则入库、文档与代码同步 |

## 一次审计怎么走

1. 开工先建批次骨架：

   ```powershell
   node tools/audit_init.mjs --date 2026-12-06 --name "全面审计"
   ```

   它会按六个章节生成 `docs/audit/<批次 id>/sections.json`，并写进 `audit-log.json`。

2. 逐章节查，查出的问题按 `finding.json` 的字段加进 `findings`。**证据落在同目录**，`evidence` 里写文件路径，不写「见聊天记录」。

3. 修完之后把 `status` 改成 `fixed`，`fixedIn` 写修它的提交，`fixedAt` 写日期；不打算修的写 `accepted` 并在 `note` 说明理由。

4. 收尾：

   ```powershell
   node tools/test_audit_archive.mjs
   ```

   它校验骨架、字段、批次与总账是否对得上。四个季度至少跑一次，结论进 `audit-log.json` 的 `closed`。

## 迁移旧审计

`docs/SZXPilotData-审计报告与改造计划.md` 是 2026-12-06 的旧式报告，章节固定、表格齐全但不含 `finding.json` 的字段。迁移方式是**另起一条新审计**做对照，不回填旧报告：旧报告的 21 条在修复时已逐条落到提交说明和 `.tmp/progress.md`，新审计重新验一遍存量问题，比重写旧报告更可信。
