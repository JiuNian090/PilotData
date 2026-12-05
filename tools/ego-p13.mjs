// P13 验收：全部功能一行、预警按类别汇总、成长路径非白屏
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });
const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P13/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P13 预警与导航");
const page = (await task.pages())[0] ?? (await task.newPage());
const errs = [];
let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => { window.__errs = []; addEventListener("error", (e) => __errs.push(String(e.message))); addEventListener("unhandledrejection", (e) => __errs.push("reject " + String(e.reason))); });
  await page.waitForTimeout(650);
}
await open("#/alerts");
const a = await page.evaluate(() => {
  const cards = [...document.querySelectorAll(".card")];
  return {
    chips: [...document.querySelectorAll(".catrow .fchip")].map((b) => b.innerText.replace(/\s+/g, " ")),
    sum: [...cards[0].querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].slice(0, 3).map((td) => td.innerText.trim())),
    head: [...cards[2].querySelectorAll("thead th")].map((th) => th.innerText.trim()),
    errs: window.__errs
  };
});
ck("CAT_CHIPS", a.chips.length >= 6, a.chips);
ck("CAT_SUMMARY", a.sum.length === 5 && a.sum.every((r) => r[0]), a.sum);
ck("CAT_TABLE9", a.head.length === 9, a.head);
// 类别筛选写 URL
await page.evaluate(() => { const b = [...document.querySelectorAll(".catrow .fchip")].find((x) => /资质监控/.test(x.innerText)); b && b.click(); });
await page.waitForTimeout(450);
const catHash = await page.evaluate(() => location.hash);
ck("CAT_URL", /cat=cred/.test(catHash), catHash);
for (const r of ["fo", "cap", "ins", "upg", "seat"]) {
  await page.evaluate((h) => { location.hash = h; }, "#/" + r);
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => ({ cards: document.querySelectorAll(".wrap .card").length, text: document.querySelector(".wrap")?.innerText.trim().length || 0, errs: window.__errs }));
  ck("GROWTH_" + r.toUpperCase(), s.cards > 0 && s.text > 80, s);
}
await open("#/overview");
const nd = await page.evaluate(() => ({ text: document.querySelector(".side .navdir").innerText.replace(/\s+/g, " "), small: document.querySelectorAll(".side .navdir small").length }));
ck("NAVDIR_ONE_LINE", nd.small === 0 && /全部功能/.test(nd.text) && nd.text.indexOf("\n") < 0, nd);
const allErrs = await page.evaluate(() => window.__errs);
console.log("PAGE_ERRS", JSON.stringify(allErrs));
console.log(failed ? "RESULT FAIL" : "RESULT PASS");
if (failed) process.exitCode = 1;
