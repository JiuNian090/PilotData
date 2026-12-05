// P17 总览验收：默认入口、三块结构、一图一结论、可点明细、无重复 KPI
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");

const task = await taskSpace("SZX P17 overview " + Date.now());
const page = (await task.pages())[0] ?? (await task.newPage());
let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => {
    window.__errs = [];
    addEventListener("error", (e) => window.__errs.push(String(e.message)));
    addEventListener("unhandledrejection", (e) => window.__errs.push("reject " + String(e.reason)));
  });
  await page.waitForTimeout(800);
}
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

await page.goto(PAGE, { timeout: 30000 });
await page.evaluate(() => localStorage.clear());
await open("");
const home = await page.evaluate(() => ({
  hash: location.hash,
  kpis: [...document.querySelectorAll(".kpis .kpi")].map((x) => x.innerText.replace(/\s+/g, " ").trim()),
  cards: [...document.querySelectorAll(".card>header h3")].map((x) => x.innerText.trim()),
  stacks: document.querySelectorAll(".ovstack").length,
  notes: [...document.querySelectorAll(".ovnote")].map((x) => x.innerText.trim()),
  errs: window.__errs || []
}));
ck("默认进入总览", home.hash === "#/overview", home.hash);
ck("4 个宏观 KPI", home.kpis.length === 4, home.kpis);
ck("KPI 不重复", ["在册", "需要关注", "30 天内到期", "缺关键数据"].every((k, i) => home.kpis[i].indexOf(k) === 0), home.kpis);
ck("三块五卡", home.cards.join("|") === "风险长什么样|今天先找谁|人员结构|资质监控|经历与课程", home.cards);
ck("两张主图", home.stacks === 2, home.stacks);
ck("每图一句结论", home.notes.length >= 3 && home.notes.every((x) => x.length > 8), home.notes);
ck("总览无报错", home.errs.length === 0, home.errs);

// 点阶段段 -> 人员名册按阶段筛
await page.evaluate(() => { document.querySelectorAll(".ovstack")[1].querySelectorAll("i")[1].click(); });
await page.waitForTimeout(600);
const stageHash = await page.evaluate(() => location.hash);
ck("点人员结构段可下钻", /#\/people\?stage=/.test(stageHash), stageHash);
ck("人员页显示阶段筛选", /阶段/.test(await text()), null);

// 点资质桶 -> 资质台账已逾期筛选
await open("#/overview");
await page.evaluate(() => { document.querySelector(".bars .bar").click(); });
await page.waitForTimeout(700);
const cred = await page.evaluate(() => ({
  hash: location.hash,
  state: document.querySelector(".filters select")?.value,
  rows: document.querySelectorAll(".tbl tbody tr").length,
  txt: document.body.innerText.replace(/\s+/g, " ")
}));
ck("点资质桶可下钻", /#\/creds\?state=expired/.test(cred.hash), cred.hash);
ck("台账状态筛已生效", cred.state === "expired", cred.state);
ck("已逾期有明细", cred.rows > 0 && /已逾期/.test(cred.txt), cred.rows);

// 点 KPI“30 天内到期” -> 逾期/30 天
await open("#/overview");
await page.evaluate(() => { document.querySelectorAll(".kpis .kpi")[2].click(); });
await page.waitForTimeout(700);
const kc = await page.evaluate(() => ({ hash: location.hash, state: document.querySelector(".filters select")?.value }));
ck("KPI 可下钻", /#\/creds\?state=urgent/.test(kc.hash) && kc.state === "urgent", kc);

const errs = await page.evaluate(() => window.__errs || []);
ck("全程无 JS 报错", errs.length === 0, errs);
console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
process.exit(failed ? 1 : 0);
