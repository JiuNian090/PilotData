const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P14/.test(s.name || ""));
const task = hit ? await taskSpace(hit.id) : await taskSpace("SZX 台账 导航滚动检查");
const page = (await task.pages())[0] ?? (await task.newPage());
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 600, deviceScaleFactor: 1, mobile: false });
await page.goto(PAGE + "#/overview", { timeout: 30000 });
await page.waitForTimeout(700);
const before = await page.evaluate(() => {
  const side = document.querySelector(".side");
  side.scrollTop = 300;
  return {
    sideScrollable: side.scrollHeight > side.clientHeight,
    sideTop: side.scrollTop,
    sideH: side.clientHeight,
    sideSH: side.scrollHeight,
    winY: scrollY
  };
});
console.log("BEFORE", JSON.stringify(before));
await page.evaluate(() => {
  const a = [...document.querySelectorAll(".side .navi")].find((x) => /人员名册/.test(x.innerText));
  a && a.click();
});
await page.waitForTimeout(800);
const after = await page.evaluate(() => ({
  hash: location.hash,
  sideTop: document.querySelector(".side") ? document.querySelector(".side").scrollTop : -1,
  navTop: document.querySelector(".navtree") ? document.querySelector(".navtree").scrollTop : -1,
  winY: scrollY
}));
console.log("AFTER", JSON.stringify(after));
