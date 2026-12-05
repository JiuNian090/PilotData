// P7 验收：资质监控台账 / 数据质量 / 人员资质·事件 tab / 矩阵入口
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data/work/shots");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(DIR, { recursive: true });

const task = await taskSpace("SZX 台账 P7 资质与质量回归");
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
  empty: document.body.textContent.includes("没有匹配") || document.body.textContent.includes("当前快照"),
  text: document.body.innerText.slice(0, 400)
})); }

await open("#/overview");
await guard("INSTALL_ERR", () => page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
}));

/* 给前 6 人注入资质与事件，验证非空渲染；不改 data.js */
const pid = await guard("INJECT", () => page.evaluate(() => {
  const now = Date.now();
  const d = (n) => new Date(now + n * 86400000).toISOString().slice(0, 10);
  (window.DATA.people || []).slice(0, 6).forEach((p, i) => {
    p.cred = [
      { k: "MED", label: "I 级体检合格证", clause: "3.1.13.1", expires: d(10 - i * 5), days: 10 - i * 5, state: i > 2 ? "amber" : "red", source: "人员运行资质梳理表·体检合格证有效期", evidence: "" },
      { k: "REC", label: "定期复训", clause: "6.14.1", expires: d(200), days: 200, state: "valid", source: "人员运行资质梳理表·复训", evidence: "" },
      { k: "PBN", label: "PBN / RNP 训练", clause: "6.14.1", expires: null, days: null, state: "missing", source: "人员运行资质梳理表·PBN训练到期日", evidence: "为空" }
    ];
    p.credIndex = { MED: p.cred[0], REC: p.cred[1], PBN: p.cred[2] };
    p.credMissing = ["PBN"];
    p.credUrgent = p.cred.filter((c) => c.state === "red" || c.state === "expired").length;
    p.events = [
      { type: "check", label: "检查", date: d(-3), title: "CZ123 航前检查", detail: "发现问题：准备不充分", source: "检查计划" },
      { type: "talk", label: "谈心", date: d(-10), title: "近期预警提醒", detail: "本人接受", source: "谈心谈话记录" }
    ];
    p.risk = { focusExit: d(20), focusLevel: "橙色", focusCategory: "技能", checkPlanDue: d(5), checkPlanOpen: true };
  });
  return (window.DATA.people || []).find((p) => p.id)?.id || "";
}));
out("PID", pid);

await guard("OPEN_CREDS", async () => {
  await page.evaluate(() => { location.hash = "#/creds"; });
  await page.waitForTimeout(400);
  const s = await snap();
  out("CREDS", s);
  if (!s.kpis.length) throw new Error("没有 KPI");
  if (!s.rows) throw new Error("明细表无行");
});

await guard("OPEN_QUALITY", async () => {
  await page.evaluate(() => { location.hash = "#/quality"; });
  await page.waitForTimeout(400);
  out("QUALITY_RULES", await snap());
  await page.evaluate(() => { const b = [...document.querySelectorAll(".filters button")].find((x) => x.textContent.trim() === "事件可归属"); if (b) b.click(); });
  await page.waitForTimeout(250);
  out("QUALITY_JOINS", await snap());
  await page.evaluate(() => { const b = [...document.querySelectorAll(".filters button")].find((x) => x.textContent.trim() === "资质覆盖"); if (b) b.click(); });
  await page.waitForTimeout(250);
  out("QUALITY_CRED", await snap());
  const k = await page.evaluate(() => document.querySelectorAll(".kpi").length);
  out("QUALITY_KPI_COUNT", k);
  if (k !== 5) throw new Error("tab 切换后 KPI 重复：期望 5，实际 " + k);
});

await guard("OPEN_PERSON_CRED", async () => {
  await page.evaluate((id) => { location.hash = "#/person/" + encodeURIComponent(id) + "?tab=cred"; }, pid);
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.body.innerText);
  out("PERSON_CRED_HAS", { hasCred: t.includes("到期资质"), hasEvent: t.includes("事件"), len: t.length });
  if (!t.includes("I 级体检合格证")) throw new Error("人员资质 tab 没显示注入的体检记录");
});

await guard("OPEN_PERSON_EVENT", async () => {
  await page.evaluate((id) => { location.hash = "#/person/" + encodeURIComponent(id) + "?tab=events"; }, pid);
  await page.waitForTimeout(350);
  const t = await page.evaluate(() => document.body.innerText);
  out("PERSON_EVENT_HAS", { has: t.includes("航前检查"), len: t.length });
});

await guard("OPEN_QUALS", async () => {
  await page.evaluate(() => { location.hash = "#/quals"; });
  await page.waitForTimeout(400);
  const has = await page.evaluate(() => !!document.querySelector('a[href="#/creds"]') && !!document.querySelector(".matrix2"));
  out("QUALS", { hasCredEntry: has });
});

const pageErrs = await page.evaluate(() => window.__errs || []);
out("PAGE_ERRS", pageErrs.slice(0, 10));
out("GUARD_ERRS", errs);
await page.waitForTimeout(600);
try {
  const p = await page.screenshot({ path: join(DIR, "p7-creds.png") });
  out("SHOT", p);
} catch (e) { out("SHOT_SKIP", String(e.message || e).slice(0, 120)); }

await task.finish({ keep: [] });
