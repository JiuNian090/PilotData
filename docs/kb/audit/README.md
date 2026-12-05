# 审班知识库（docs/kb/audit）

把《飞行部三级审班管理规定（11月16日修订）》转成**可检索条款 + 可执行规则**，供“审班提示”页面与每日排班风险提示直接调用。目标不是“存一份规定”，而是让每条提示都能回答：**触发什么规则、依据哪一条、还缺什么数据、建议做什么**。

> 定位：只读信息提示。规则输出的是“建议核对/建议三人制/存在搭组风险”等提示，不执行审批、不放行、不替代天健/南航智飞，不作为公司运行依据。

## 文件

| 文件 | 内容 | 说明 |
|---|---|---|
| `audit-clauses.json` | 29 节 / 4,644 字，含正文 | `sections[]`：id、title、text；按"章—节—条"编号，已人工校订 |
| `audit-rules.json` | 22 条规则 A01–A22 | `id/level/title/clause/trigger/logic/action/inputs/quote/verdicts` |
| `index.md` | 章节 + 规则索引 | 按主题分组，便于人工查 |
| `../../web/assets/audit-kb.js` | 发布副本 | `window.SZAUDIT_KB = {version, clauses, rules}`，浏览器直接加载 |

条款编号说明：原 docx 的标题样式不可靠，`2.4.1.1`、`3.8`、`4.2` 等编号是按正文语义人工校订的；引用时以 `audit-rules.json` 的 `clause` 为准。

## 怎么查

页面/脚本直接读 JSON：

```js
const kb = window.SZAUDIT_KB;              // web/assets/audit-kb.js
const rule = kb.rules.find(r => r.id === 'A08');
console.log(rule.quote, rule.clause, rule.action);
```

命令行（PowerShell，中文先设 UTF-8）：

```powershell
$env:PYTHONIOENCODING='utf-8'
python -c "import json;d=json.load(open(r'docs/kb/audit/audit-rules.json',encoding='utf-8'));[print(r['id'],r['level'],r['title'],r['clause']) for r in d['rules']]"
```

## 规则分级

| 级别 | 含义 | 页面表现 |
|---|---|---|
| `red` | 红线提示，建议调整 | 标红，提示值班干部重点核对；不是“禁止放行” |
| `amber` | 建议核对/建议三人制 | 标橙，提示补足人数或人工核对 |
| `yellow` | 一般提示 | 中性灰，不抢注意力 |
| `info` | 流程/数据维护类 | 只展示条款，不报警 |

注意：`amber` 规则若**已满足**（如 55 岁机长已配 3 人且含 B 类以上），页面必须降为“已满足/无提示”，不能继续报“需三人制”——这是原型里已经踩过的误报点。

## 规则与条款的对应（摘要）

| 规则 | 条款 | 主题 |
|---|---|---|
| A01–A07 | 4.2 | 关注人员搭班、三新、新运行、健康 |
| A08–A16 | 2.4.1.1 | 55 岁、特殊机场、国际、四段、C+B、受关注航线 |
| A17 | 2.3.1 | 180 天未飞机场 |
| A18–A19 | 3.7 / 3.8 | 角色回避、变更重审 |
| A20 | 6 | 六时限 |
| A21 | 3.8 | 外公司机组 |
| A22 | 5 | 名单与标签维护 |

## 怎么扩

1. 改 `audit-rules.json`（加规则或调阈值），保持 `id` 稳定；废弃规则不要删，标 `deprecated: true`。
2. 若规定改版：先更新 `audit-clauses.json`，再改规则里的 `clause/quote`，最后跑同步脚本生成 `web/assets/audit-kb.js`。
3. 版本号写在 `audit-rules.json` 顶层 `version`（当前 `2026-12-05.2`），页面每条提示都要记录该版本，便于回溯“当时按哪版规则提示的”。
4. 新增字段（如"高高原""重要航班"）先加到规则的 `inputs`，再改解析器；不要先改页面。

## 已知缺口

- 文档没有表格；"三人制尽量满足"与"优先级"是文字描述，规则里已转成"建议/需"两档，但**没有量化阈值**。
- 55 岁、三新、A2 放行日期等字段，任务表只有部分标记；缺日期时规则应判 `unknown`，不能默认“无提示”。
- 关注人员的"关注级别"在现有台账 18 人中仅 4 人有值；缺失时 A02/A03/A04 只能降级为"需人工核对"。
- 原文"每航班最多 1 名作风类/技术类关注人员"与"每套飞行组最多 1 名"需按航班口径执行；规则 A01 采用**每航班**口径。

## 安全

规定原文属公司内部规章，`audit-clauses.json` 含全文，**只在本地/密码门后的站点使用**，不要上传到公开仓库或第三方服务。
