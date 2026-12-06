# 规则 05 · 技能清单与调用时机

技能装在 `.dsh/skills/<name>/SKILL.md`（本机，已 gitignore，不进仓库）。用 `skill` 工具按名加载；加载后按它的完整指令执行。

| 技能 | 什么时候用 | 关键约束 |
|---|---|---|
| `frontend-design` | 新建或重塑界面、定视觉方向 | 先定「这一版想让人记住什么」，拒绝模板化默认值 |
| `ui-ux-pro-max` | 选配色/字体/密度、查组件与栈的规则 | 本地数据，需 python：`C:\Users\Jiunian\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe scripts\search.py "<query>" --domain <domain>` |
| `impeccable` | 上线前扫「AI 味」、做设计评审 | `cmd /c .dsh\skills\impeccable\scripts\impeccable.cmd detect web`；静态扫描有盲区，元素级规则要解析页面 |
| `web-design-guidelines` | 可用性/可达性核查（表单、焦点、键盘、触控、断行） | 规则在 `references/command.md`，离线快照，不要去网上取 |
| `dsh-doc` | 问 DSH 本身的能力/配置/插件/技能写法 | 只读查询；改配置或装插件要先得到用户同意 |
| `office` / `office-docx` / `office-xlsx` / `office-pptx` | 读写 Office 与 PDF | 先加载 `office` 再调 `office_render` 等工具 |
| `ego-browser` | 需要真实浏览器点页面、抓数据 | 先跑 `ego-browser skill` 看使用约束 |
| `reverse-engineer-anything` | 逆向原生/Electron/打包产物 | 只在有产物证据时用，普通源码架构分析不用 |

## 本项目的组合套路

- **改 UI**：`frontend-design`（方向）→ `ui-ux-pro-max`（配色/密度参考）→ 实现 → `impeccable detect`（清告警）→ `web-design-guidelines`（可达性核对）。
- **写规则/页面没把握**：先 `dsh-doc` 确认 DSH 侧机制，再动文件。
- **不要**为了用技能而用技能；技能与任务不匹配就不加载。
