// P8 验收：全生命周期页 / 人员“规划”tab / 规划状态与动作
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data/work/shots");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(DIR, { recursive: true });

const task = await taskSpace("SZX 台账 P8 生命周期回归");
const page = (await task.pages())[0] ?? (await task.newPage());
const out = (k, v) => console.log(k, JSON.stringify(v));
const errs = [];
async function guard(label, fn) {
  try { return await fn(); }
  catch (e) { errs.push(label + ": " + String(e.message || e).slice(0, 160)); out(label + "_ERR", String(e.message || e).slice(0, 200)); }
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.waitForLoadState("load");
  await page.waitForTimeout(500);
}
async function snap() { return page.evaluate(() => ({
  hash: location.hash,
  kpis: [...document.querySelectorAll(".kpi")].map((n) => n.textContent.trim().replace(/\s+/g, " ")),
  rows: document.querySelectorAll(".tbl tbody tr").length,
  text: document.body.innerText.slice(0, 700)
})); }

await open("#/overview");
await guard("INSTALL_ERR", () => page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
}));

const pid = await guard("INJECT", () => page.evaluate(() => {
  const now = Date.now();
  const d = (n) => new Date(now + n * 86400000).toISOString().slice(0, 10);
  (window.DATA.people || []).slice(0, 6).forEach((p, i) => {
    p.cred = [
      { k: "MED", label: "I 级体检合格证", expires: d(5), days: 5, state: "red", source: "资质梳理表·体检" },
      { k: "REC", label: "定期复训", expires: d(200), days: 200, state: "valid", source: "资质梳理表·复训" }
    ];
    p.credIndex = { MED: p.cred[0], REC: p.cred[1] };
    p.credMissing = ["PBN"];
    p.credUrgent = 1;
    p.risk = { focusExit: d(20), focusLevel: "橙色", focusCategory: "技能", checkPlanDue: d(5), checkPlanOpen: true };
    p.events = [{ type: "check", label: "检查", date: d(-3), title: "CZ123 航前检查", detail: "发现问题", source: "检查计划" }];
  });
  return (window.DATA.people || []).find((p) => p.id)?.id || "";
}));
out("PID", pid);

await guard("OPEN_LIFECYCLE", async () => {
  await page.evaluate(() => { location.hash = "#/lifecycle"; });
  await page.waitForTimeout(500);
  const s = await snap();
  out("LIFECYCLE", { kpis: s.kpis, rows: s.rows, hasNext: s.text.includes("下一站"), hasAction: s.text.includes("下一动作") });
  if (s.kpis.length !== 5) throw new Error("KPI 数量应为 5，实际 " + s.kpis.length);
  if (!s.rows) throw new Error("生命周期表无行");
  if (!s.text.includes("下一站")) throw new Error("缺少“下一站”列");
});

await guard("OPEN_PERSON_PLAN", async () => {
  await page.evaluate((id) => { location.hash = "#/person/" + encodeURIComponent(id) + "?tab=plan"; }, pid);
  await page.waitForTimeout(450);
  const t = await page.evaluate(() => document.body.innerText);
  out("PERSON_PLAN", { hasPlan: t.includes("当前位置"), hasNext: t.includes("下一站"), hasBlockers: t.includes("卡点"), hasActions: t.includes("下一动作"), len: t.length });
  if (!t.includes("下一站")) throw new Error("人员规划 tab 没渲染");
  if (!t.includes("下一动作")) throw new Error("人员规划 tab 没有动作区");
});

const pageErrs = await page.evaluate(() => window.__errs || []);
out("PAGE_ERRS", pageErrs.slice(0, 10));
out("GUARD_ERRS", errs);
await page.waitForTimeout(400);
try {
  const p = await page.screenshot({ path: join(DIR, "p8-lifecycle.png") });
  out("SHOT", p);
} catch (e) { out("SHOT_SKIP", String(e.message || e).slice(0, 120)); }

await task.finish({ keep: [] });
