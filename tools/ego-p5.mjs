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

/* 晋升通道（三页） */
for (const k of ["fo", "cap", "ins"]) {
  await go("#/" + k, 900);
  console.log("CH_" + k.toUpperCase(), JSON.stringify(await page.evaluate(() => ({
    kpis: [...document.querySelectorAll(".kpi .vv")].map((n) => n.textContent.trim()),
    funnel: document.querySelectorAll(".fr").length,
    cols: document.querySelectorAll(".kanban.lanes .col").length,
    cards: [...document.querySelectorAll(".kanban.lanes .col")].map((c) => c.querySelectorAll(".ccard").length),
    chips: document.querySelectorAll(".ccard .chip").length,
    firstCard: (document.querySelector(".ccard") || {}).innerText?.replace(/\s+/g, " ").slice(0, 80),
  }))));
  await page.screenshot({ path: DIR + "/p5-3-" + k + ".png" });
  if (k === "fo") {
    await page.evaluate(() => { const b = document.querySelectorAll(".stageblock")[2]; if (b) b.scrollIntoView({ block: "start" }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: DIR + "/p5-3-fo-board.png" });
    // 切到卡片模式，看大卡片
    await page.evaluate(() => { const b = document.querySelector('.modebtn [data-m="card"]'); if (b) b.click(); });
    await page.waitForTimeout(450);
    console.log("CH_FO_CARD", JSON.stringify(await page.evaluate(() => ({
      cards: document.querySelectorAll(".ccard").length,
      w: Math.round((document.querySelector(".ccard") || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width),
    }))));
    await page.screenshot({ path: DIR + "/p5-3-fo-card.png" });
    await page.evaluate(() => { const b = document.querySelector('.modebtn [data-m="table"]'); if (b) b.click(); });
    await page.evaluate(() => { const c = document.querySelectorAll(".stageblock")[2]; if (c) c.scrollIntoView({ block: "start" }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: DIR + "/p5-3-fo-table.png" });
    await page.evaluate(() => window.scrollTo(0, 0));
  }
}

/* 卡片抽屉 */
await go("#/fo", 700);
await page.evaluate(() => {
  const row = document.querySelector(".tbl.ch tbody tr");
  if (row) { row.click(); return; }
  const c = document.querySelector(".ccard");
  if (c) c.click();
});
await page.waitForTimeout(400);
console.log("CH_DRAWER", JSON.stringify(await page.evaluate(() => ({
  title: (document.querySelector("#dwTitle") || {}).textContent,
  secs: [...document.querySelectorAll(".drawer .sec h4")].map((h) => h.textContent),
}))));
await page.screenshot({ path: DIR + "/p5-3b-drawer.png" });
await page.evaluate(() => { const x = document.querySelector("#dwX"); if (x) x.click(); });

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

/* 健康与体检（人员管理） */
await go("#/health", 900);
console.log("HEALTH", JSON.stringify(await page.evaluate(() => ({
  kpis: [...document.querySelectorAll(".kpi .vv")].map((n) => n.textContent.trim()),
  rows: document.querySelectorAll(".tbl.health tbody tr").length,
  heads: [...document.querySelectorAll(".tbl.health thead th")].map((n) => n.textContent.trim()),
  red: document.querySelectorAll(".tbl.health .chip.red").length,
  amber: document.querySelectorAll(".tbl.health .chip.amber").length,
  first: (document.querySelector(".tbl.health tbody tr") || {}).innerText?.replace(/\s+/g, " ").slice(0, 90),
}))));
await page.screenshot({ path: DIR + "/p5-7-health.png" });
await page.evaluate(() => { const r = document.querySelector(".tbl.health tbody tr"); if (r) r.click(); });
await page.waitForTimeout(400);
console.log("HEALTH_DRAWER", JSON.stringify(await page.evaluate(() => ({
  title: (document.querySelector("#dwTitle") || {}).textContent,
  secs: [...document.querySelectorAll(".drawer .sec h4")].map((h) => h.textContent),
}))));
await page.screenshot({ path: DIR + "/p5-8-health-drawer.png" });
await page.evaluate(() => { const x = document.querySelector("#dwX"); if (x) x.click(); });

/* 队伍与事务：确认表单元数据列被过滤 */
await go("#/team", 900);
console.log("TEAM_COLS", JSON.stringify(await page.evaluate(() => ({
  heads: [...document.querySelectorAll(".tbl thead th")].map((n) => n.textContent.trim()),
  hasMeta: [...document.querySelectorAll(".tbl thead th")].some((n) => /提交时间|答题时间|填写ID|数据源/.test(n.textContent)),
  first: (document.querySelector(".tbl tbody tr") || {}).innerText?.replace(/\s+/g, " ").slice(0, 90),
}))));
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







