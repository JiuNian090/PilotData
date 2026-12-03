// 知识库 → 网页发布物 的一致性检查（零依赖，Node 直接跑）
// 背景：Cloudflare 只发布 ./web 目录，浏览器读的是 web/assets 下的三个生成物；
//       docs/kb 是“源”，不会上线。本脚本确保“源”和“上线的东西”没有脱节。
//
// 用法：node tools\kb\sync_check.js     （末行 PASS / FAIL，失败返回码 1）
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..", "..");
const KB = path.join(ROOT, "docs", "kb");
const WEB = path.join(ROOT, "web", "assets");

const fail = [];
const warn = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); return cond; };

function loadAsset(file, name) {
  const sandbox = { window: {}, console: { log() {} } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  return sandbox[name] || (sandbox.window && sandbox.window[name]);
}
const J = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

/* 1. 规则源：两份 md 的行数 = rules-v2.json = 发布用 rules-catalog.js */
const v2 = J(path.join(KB, "rules-v2.json"));
const ruleRows = v2.rules || v2.rows || v2;
const catalog = loadAsset(path.join(WEB, "rules-catalog.js"), "SZRuleCatalog");
const mdRows = (f) => fs.readFileSync(path.join(KB, f), "utf8")
  .split(/\r?\n/).filter((l) => /^\|\s*\d/.test(l.trim())).length;

const trainRows = mdRows("rules-train.md");
const qualRows = mdRows("rules-qual.md");
console.log("规则表 md      : train", trainRows, "/ qual", qualRows);
console.log("rules-v2.json  :", ruleRows.length);
console.log("rules-catalog  :", catalog.counts.total, JSON.stringify(catalog.counts));

ok(trainRows === 166, "rules-train.md 行数应为 166，实际 " + trainRows);
ok(qualRows === 101, "rules-qual.md 行数应为 101，实际 " + qualRows);
ok(ruleRows.length === 267, "rules-v2.json 应为 267 条，实际 " + ruleRows.length);
ok(catalog.counts.total === ruleRows.length,
  "rules-catalog.js(" + catalog.counts.total + ") 与 rules-v2.json(" + ruleRows.length + ") 条数不一致 → 重跑 tools/kb/gen_catalog_js.py");
ok(catalog.rows.length === ruleRows.length, "rules-catalog.rows 长度不对");

/* 2. 条款库：clauses.json 的条款 vs 网页里的 clauses-lite.js */
const clauses = J(path.join(KB, "clauses.json"));
const clauseIds = new Set();
(clauses.sections || clauses).forEach((s) => (s.clauses || []).forEach((c) => clauseIds.add(String(c.id))));
const lite = loadAsset(path.join(WEB, "clauses-lite.js"), "SZClauseText");
const liteIds = Object.keys(lite);

console.log("条款库         :", clauseIds.size, "条 / 发布子集", liteIds.length, "条");
const notInLib = liteIds.filter((id) => !clauseIds.has(id));
ok(notInLib.length === 0, "clauses-lite.js 里出现了条款库里没有的条款：" + notInLib.slice(0, 5).join(","));
if (clauseIds.size - liteIds.length > 5) {
  warn.push("条款库比发布子集多 " + (clauseIds.size - liteIds.length) + " 条（未引用的条款不会上线，正常）");
}

/* 3. 规则代码：每条规则的条款号都要能在发布的原文里找到 */
const rules = loadAsset(path.join(WEB, "rules.js"), "SZRules");
const missing = [];
rules.RULES.forEach((r) => {
  if (!lite[r.clause]) missing.push(r.id + "→" + r.clause);
});
console.log("可执行规则     :", rules.RULE_COUNT);
ok(rules.RULE_COUNT === 40, "可执行规则应为 40 条，实际 " + rules.RULE_COUNT);
ok(missing.length === 0, "有规则引用的条款不在 clauses-lite.js 里（抽屉会没有原文）：" + missing.slice(0, 8).join(" , "));

/* 4. 发布目录里不能出现 docs/ 依赖、也不能有数据文件 */
const webFiles = [];
(function walk(d) {
  fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else webFiles.push(p);
  });
})(path.join(ROOT, "web"));
const badExt = webFiles.filter((f) => /\.(xlsx|xls|csv|pdf|docx?)$/i.test(f));
ok(badExt.length === 0, "web/ 里不应有数据或手册原件：" + badExt.map((f) => path.relative(ROOT, f)).join(","));
const docRefs = webFiles.filter((f) => /\.(js|html|css|json)$/i.test(f))
  .filter((f) => /["'(](?:\.\.\/)*docs\//.test(fs.readFileSync(f, "utf8")));
ok(docRefs.length === 0, "运行时文件引用了 docs/（部署后不存在）：" + docRefs.map((f) => path.relative(ROOT, f)).join(","));

/* 5. 体积预算：整个站点要能一次拉完 */
const total = webFiles.reduce((n, f) => n + fs.statSync(f).size, 0);
console.log("web/ 合计      :", webFiles.length, "个文件", (total / 1024 / 1024).toFixed(2), "MB");
ok(total < 3 * 1024 * 1024, "web/ 超过 3MB，手机上首屏会慢");

/* 6. 部署密码门：配置对、且没有把密码写进代码 */
const gatePath = path.join(ROOT, "worker", "gate.js");
if (fs.existsSync(gatePath)) {
  const gate = fs.readFileSync(gatePath, "utf8");
  const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  const wranglerBare = wrangler.replace(/\/\/[^\n]*/g, "");
  console.log("密码门         :", "worker/gate.js", /run_worker_first"?\s*:\s*true/.test(wranglerBare) ? "已接在静态资源之前" : "⚠ 未接在资源之前");
  ok(/run_worker_first"?\s*:\s*true/.test(wranglerBare), "wrangler.jsonc 必须写 run_worker_first: true，否则 Worker 不会在返回页面之前执行，密码门等于没装");
  ok(/"binding"\s*:\s*"ASSETS"/.test(wranglerBare), "wrangler.jsonc 的 assets 需要 binding: ASSETS（密码门靠 env.ASSETS.fetch 取静态文件）");
  ok(!/SITE_PASSWORD\s*=\s*["'][^"']+["']/.test(gate), "worker/gate.js 里不能写死密码，密码只能来自环境变量 SITE_PASSWORD");
  ok(/env\.SITE_PASSWORD/.test(gate), "worker/gate.js 应读取 env.SITE_PASSWORD");

  // 登录表单字段名 ↔ 服务端读取的字段名必须对得上
  // （曾因页面 name="password" 而代码只读 form.get("p")，密码永远判错）
  const formNames = [...gate.matchAll(/<input[^>]*name="([^"]+)"/g)].map((m) => m[1]);
  const readNames = [...gate.matchAll(/form\.get\("([^"]+)"\)/g)].map((m) => m[1]);
  ok(formNames.length > 0, "worker/gate.js 登录页应有带 name 的 input");
  const unread = formNames.filter((n) => !readNames.includes(n));
  ok(unread.length === 0, "登录页表单字段名必须有对应的 form.get(...) 读取，漏读：" + (unread.join(",") || "无"));

  // Pages 版适配器（若存在）：必须把 ctx.env 透传给同一份逻辑
  const mw = path.join(ROOT, "functions", "_middleware.js");
  if (fs.existsSync(mw)) {
    const src = fs.readFileSync(mw, "utf8");
    ok(/export\s+const\s+onRequest/.test(src), "functions/_middleware.js 必须导出 onRequest（Pages Functions 的约定）");
    ok(/context\.env/.test(src), "functions/_middleware.js 必须把 context.env 透传（否则读不到 SITE_PASSWORD）");
    ok(!/SITE_PASSWORD\s*=\s*["'][^"']+["']/.test(src), "functions/_middleware.js 里不能写死密码");
  }
} else {
  warn.push("没有 worker/gate.js（部署密码门未启用）");
}

warn.forEach((w) => console.log("提示:", w));
if (fail.length) {
  console.log("\nFAIL");
  fail.forEach((f) => console.log("  ✗ " + f));
  process.exit(1);
}
console.log("\nPASS（发布物与知识库一致，且不依赖 docs/）");
