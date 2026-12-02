const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data/work/shots");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(DIR, { recursive: true });

const task = await taskSpace("SZX 台账 P4 骨架回归");
const page = (await task.pages())[0] ?? (await task.newPage());

await page.goto(PAGE, { timeout: 30000 });
await page.waitForLoadState("load");
await page.waitForTimeout(900);
await page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
});

await page.evaluate(() => { location.hash = "#/alerts"; });
await page.waitForTimeout(700);
console.log("ALERTS_HEAD", JSON.stringify(await page.evaluate(() =>
  [...document.querySelectorAll(".col > header")].map((h) => h.innerText.replace(/\s+/g, " ").trim()))));
await page.screenshot({ path: DIR + "/p4-2-alerts.png", fullPage: false });

await page.evaluate(() => { location.hash = "#/data"; });
await page.waitForTimeout(900);
console.log("DATA", JSON.stringify(await page.evaluate(() => ({
  chips: [...document.querySelectorAll(".card .tag")].slice(0, 6).map((t) => t.textContent.trim()),
  cnt: (document.querySelector(".filters .cnt") || {}).textContent,
  rows: document.querySelectorAll(".tbl tbody tr").length,
  first: (document.querySelector(".tbl tbody tr") || {}).innerText?.replace(/\s+/g, " ").slice(0, 90),
}))));
await page.screenshot({ path: DIR + "/p4-4-data.png", fullPage: true });

// 条款原文抽屉抽查
await page.evaluate(() => { location.hash = "#/alerts?level=red"; });
await page.waitForTimeout(600);
await page.evaluate(() => { document.querySelector(".ac.red").click(); });
await page.waitForTimeout(400);
console.log("DRAWER2", JSON.stringify(await page.evaluate(() => ({
  secs: [...document.querySelectorAll(".drawer .sec h4")].map((h) => h.textContent),
  qlen: ((document.querySelector(".drawer .quote") || {}).innerText || "").length,
  needs: ((document.querySelectorAll(".drawer .sec p")[2] || {}).innerText || "").slice(0, 60),
}))));
await page.screenshot({ path: DIR + "/p4-3-drawer.png" });

// 投屏模式
await page.evaluate((u) => { document.querySelector("#dwX").click(); location.href = u + "?tv=1#/overview"; }, PAGE);
await page.waitForLoadState("load");
await page.waitForTimeout(1200);
console.log("TV", JSON.stringify(await page.evaluate(() => ({
  tv: document.body.classList.contains("tv"),
  side: !!document.querySelector(".side") && getComputedStyle(document.querySelector(".side")).display,
  kpis: [...document.querySelectorAll(".kpi .vv")].map((n) => n.textContent.trim()),
}))));
await page.screenshot({ path: DIR + "/p4-5-tv.png" });

console.log("ERRORS", JSON.stringify(await page.evaluate(() => window.__errs || [])));
await task.finish({ keep: [] });
