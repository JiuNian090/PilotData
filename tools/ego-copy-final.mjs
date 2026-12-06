// 文案终检：扫描页面可见文案的错别字/多余空格/英文小标
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
const task = await taskSpace("SZX 台账文案终检");
const page = (await task.pages())[0] ?? (await task.newPage());
await page.goto(PAGE + "#/overview", { timeout: 30000 });
await page.waitForLoadState("load");
await page.waitForTimeout(1200);
await page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
});
const routes = ["overview", "alerts", "audit", "people", "focus", "quals", "creds", "health", "lifecycle", "fo", "cap", "seat", "upg", "ins", "events", "team", "cycle", "training", "data", "quality", "directory"];
const banned = /点击|点行|点表头|点条目|点色条|先看|一眼|一键|找谁|看谁|沉默|误报|卡住|到顶|健康度|缺哪|拖放|拖到|不会|建议在|为什么/;
let bad = 0;
for (const r of routes) {
  await page.evaluate((h) => { location.hash = "#/" + h; }, r);
  await page.waitForTimeout(450);
  const res = await page.evaluate((src) => {
    const re = new RegExp(src);
    const sel = "h1,.sub,.hint,.kpi .lb,.kpi .sub,.card>header,.empty,.note,button,.ng-drop,.ng-k,.ng-t,.ng-p,.dempty,.au-note,.au-empty";
    const lines = [...document.querySelectorAll(sel)].map((n) => (n.innerText || "").replace(/\s+/g, " ").trim()).filter(Boolean);
    return {
      h1: (document.querySelector("h1") || {}).innerText || "",
      sub: (document.querySelector(".sub") || {}).innerText || "",
      hits: [...new Set(lines.filter((s) => re.test(s)))],
      errs: (window.__errs || []).slice()
    };
  }, banned.source);
  if (!res.h1 || res.hits.length || res.errs.length) {
    bad++;
    console.log("!! " + r, JSON.stringify(res, null, 1));
  }
}
console.log(bad ? "ISSUES " + bad : "ALL 21 ROUTES OK");
await task.finish({ keep: [] });
