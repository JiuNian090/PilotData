// P16 验收：数据质量页新增“字段字典”，能按表/字段/别名搜索并显示真实填充率
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P16/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P16 字段字典");
const page = (await task.pages())[0] ?? (await task.newPage());

let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}

await page.goto(PAGE, { timeout: 30000 }); await page.evaluate(() => localStorage.clear()); await page.goto(PAGE + "#/quality", { timeout: 30000 }); await page.reload({ waitUntil: "load", timeout: 30000 });
await page.waitForTimeout(700);
await page.click('text="字段字典"');
await page.waitForTimeout(500);

const s = await page.evaluate(() => {
  const txt = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
  return {
    kpis: [...document.querySelectorAll(".kpis .kpi")].map((x) => x.innerText.replace(/\s+/g, " ").trim()),
    rows: document.querySelectorAll(".tbl tbody tr").length,
    heads: [...document.querySelectorAll(".tbl thead th")].map((x) => x.innerText.trim()),
    first: [...document.querySelectorAll(".tbl tbody tr")].slice(0, 2).map((x) => x.innerText.replace(/\s+/g, " ").trim()),
    hint: txt(".card .hint"),
    errs: window.__errs || []
  };
});
ck("KPI 表总数 48", /表总数\s*48/.test(s.kpis.join(" ")) && /当前快照接入\s*48/.test(s.kpis.join(" ")), s.kpis);
ck("行数 682", s.rows >= 680, s.rows);
ck("表头 7 列", s.heads.join("|") === "表|字段|类型|必填|当前快照|填充率|说明", s.heads);
ck("首行有表名字段", /分部工作任务|人员基础信息/.test(s.first[0] || ""), s.first[0]);

await page.fill('section.card input[type="search"]', "体检");
await page.waitForTimeout(350);
const q = await page.evaluate(() => ({
  n: document.querySelectorAll(".tbl tbody tr").length,
  text: [...document.querySelectorAll(".tbl tbody tr")].map((x) => x.innerText).join("\n")
}));
ck("搜索体检有结果", q.n > 0 && /体检/.test(q.text), q.n);
ck("搜索后行数减少", q.n < s.rows, { before: s.rows, after: q.n });

await page.fill('section.card input[type="search"]', "英语到期");
await page.waitForTimeout(350);
const q2 = await page.evaluate(() => ({
  n: document.querySelectorAll(".tbl tbody tr").length,
  text: [...document.querySelectorAll(".tbl tbody tr")].map((x) => x.innerText).join("\n")
}));
ck("英语到期有真实填充率", q2.n > 0 && /%/.test(q2.text), q2.n);

const errs = await page.evaluate(() => window.__errs || []);
ck("无 JS 报错", errs.length === 0, errs);
console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
process.exit(failed ? 1 : 0);




