// P5 四屏冒烟：人员名册 / 训练管道 / 资质矩阵 / 队伍与事务
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data/work/shots");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(DIR, { recursive: true });

const task = await taskSpace("SZX 台账 P5 四屏回归");
const page = (await task.pages())[0] ?? (await task.newPage());
await page.goto(PAGE, { timeout: 30000 });
await page.waitForLoadState("load");
await page.waitForTimeout(900);
await page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
});

const go = async (h, ms) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(ms || 700); };

/* 人员名册 */
await go("#/people");
console.log("ROSTER", JSON.stringify(await page.evaluate(() => ({
  kpis: [...document.querySelectorAll(".kpi .vv")].map((n) => n.textContent.trim()),
  rows: document.querySelectorAll(".tbl tbody tr").length,
  cols: [...document.querySelectorAll(".tbl thead th")].map((n) => n.textContent.trim()).length,
  cnt: (document.querySelector(".filters .cnt") || {}).textContent,
  first: (document.querySelector(".tbl tbody tr") || {}).innerText?.replace(/\s+/g, " ").slice(0, 80),
}))));
await page.screenshot({ path: DIR + "/p5-1-roster.png" });

await page.evaluate(() => { document.querySelector(".tbl tbody tr").click(); });
await page.waitForTimeout(400);
console.log("PERSON_DRAWER", JSON.stringify(await page.evaluate(() => ({
  title: (document.querySelector("#dwTitle") || {}).textContent,
  secs: [...document.querySelectorAll(".drawer .sec h4")].map((h) => h.textContent),
}))));
await page.screenshot({ path: DIR + "/p5-2-person.png" });
await page.evaluate(() => { document.querySelector("#dwX").click(); });

/* 训练管道 */
await go("#/pipeline", 900);
console.log("PIPELINE", JSON.stringify(await page.evaluate(() => ({
  lanes: document.querySelectorAll(".kanban.lanes").length,
  cols: [...document.querySelectorAll(".kanban.lanes")].map((k) => k.querySelectorAll(".col").length),
  cards: document.querySelectorAll(".pcard").length,
  firstCard: (document.querySelector(".pcard") || {}).innerText?.replace(/\s+/g, " ").slice(0, 60),
}))));
await page.screenshot({ path: DIR + "/p5-3-pipeline.png", fullPage: true });

/* 资质矩阵 */
await go("#/quals", 900);
console.log("MATRIX", JSON.stringify(await page.evaluate(() => ({
  rows: document.querySelectorAll(".tbl.matrix tbody tr").length,
  on: document.querySelectorAll(".qc.on").length,
  off: document.querySelectorAll(".qc.off").length,
  na: document.querySelectorAll(".qc.na").length,
  unk: document.querySelectorAll(".qc.unk").length,
}))));
await page.screenshot({ path: DIR + "/p5-4-matrix.png" });

/* 队伍与事务 */
await go("#/team", 900);
console.log("TEAM", JSON.stringify(await page.evaluate(() => ({
  cards: [...document.querySelectorAll(".kpi .lb")].map((n) => n.textContent.trim()),
  rows: document.querySelectorAll(".tbl tbody tr").length,
  heads: [...document.querySelectorAll(".tbl thead th")].map((n) => n.textContent.trim()),
  cnt: (document.querySelector(".filters .cnt") || {}).textContent,
}))));
await page.screenshot({ path: DIR + "/p5-5-team.png" });

// 切一个页签，确认表头跟着换
await page.evaluate(() => {
  const t = [...document.querySelectorAll(".kpi")].find((n) => n.innerText.indexOf("谈心谈话记录") >= 0);
  if (t) t.click();
});
await page.waitForTimeout(500);
console.log("TEAM_SWITCH", JSON.stringify(await page.evaluate(() => ({
  heads: [...document.querySelectorAll(".tbl thead th")].map((n) => n.textContent.trim()).slice(0, 6),
  rows: document.querySelectorAll(".tbl tbody tr").length,
}))));

// 矩阵点人，确认抽屉
await go("#/quals", 700);
await page.evaluate(() => { document.querySelector(".tbl.matrix tbody tr").click(); });
await page.waitForTimeout(400);
console.log("MATRIX_DRAWER", JSON.stringify(await page.evaluate(() => ({
  title: (document.querySelector("#dwTitle") || {}).textContent,
  secs: [...document.querySelectorAll(".drawer .sec h4")].map((h) => h.textContent),
}))));
await page.evaluate(() => { document.querySelector("#dwX").click(); });

/* 移动端（CDP 视口模拟） */
try {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.waitForTimeout(300);
  await go("#/people", 800);
  console.log("MOBILE", JSON.stringify(await page.evaluate(() => ({
    w: document.documentElement.clientWidth,
    sw: document.documentElement.scrollWidth,
    sideH: document.querySelector(".side") ? Math.round(document.querySelector(".side").getBoundingClientRect().height) : 0,
    rows: document.querySelectorAll(".tbl tbody tr").length,
  }))));
  await page.screenshot({ path: DIR + "/p5-6-mobile.png" });
  await page.cdp("Emulation.clearDeviceMetricsOverride");
} catch (e) { console.log("MOBILE_SKIP", String(e.message || e).slice(0, 80)); }

console.log("ERRORS", JSON.stringify(await page.evaluate(() => window.__errs || [])));
await task.finish({ keep: [] });


