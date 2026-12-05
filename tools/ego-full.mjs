// P16 全表数据验收：48 表快照进入页面后，主要页面不空、不崩、无 JS 报错
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P16全表/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P16全表");
const page = (await task.pages())[0] ?? (await task.newPage());

let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}

async function open(hash) {
  await page.goto(PAGE + hash, { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => {
    window.__errs = [];
    addEventListener("error", (e) => window.__errs.push(String(e.message)));
    addEventListener("unhandledrejection", (e) => window.__errs.push("reject " + String(e.reason)));
  });
  await page.waitForTimeout(900);
}
async function snap() {
  return page.evaluate(() => ({
    hash: location.hash,
    title: document.title,
    h: (document.querySelector(".wrap h1, .wrap h2, .topbar h1")?.innerText || "").trim(),
    cards: document.querySelectorAll(".card").length,
    rows: document.querySelectorAll(".tbl tbody tr").length,
    kpis: [...document.querySelectorAll(".kpi")].slice(0, 8).map((x) => x.innerText.replace(/\s+/g, " ").trim()),
    empty: (document.querySelector(".empty")?.innerText || "").trim(),
    errs: window.__errs || []
  }));
}

await page.goto(PAGE, { timeout: 30000 });
await page.evaluate(() => localStorage.clear());
await open("#/overview");
const ov = await snap();
ck("总览有卡片", ov.cards > 0, ov.cards);
ck("总览含在册", /在册/.test(await page.evaluate(() => document.body.innerText)), ov.kpis);
ck("总览无报错", ov.errs.length === 0, ov.errs);

await open("#/alerts");
const al = await snap();
ck("预警有数据", al.rows > 100, al.rows);
ck("预警类别总览", /资质监控/.test(JSON.stringify(await page.evaluate(() => document.body.innerText))), null);

await open("#/creds");
const cr = await snap();
ck("资质台账有行", cr.rows > 20 && /1741/.test(await page.evaluate(() => document.body.innerText)), cr.rows);
ck("资质 KPI 正常", cr.kpis.length >= 4, cr.kpis);

await open("#/lifecycle");
const lc = await snap();
ck("生命周期 123 行", lc.rows === 123, lc.rows);

await open("#/events");
const ev = await snap();
ck("事件流有行", ev.rows > 50 && /事件\s*99/.test(await page.evaluate(() => document.body.innerText)), ev.rows);

await open("#/quality");
await page.click('text="字段字典"');
await page.waitForTimeout(500);
const q = await snap();
ck("字段字典 682 行", q.rows === 682, q.rows);

await open("#/data");
const da = await snap();
ck("数据页有标准化库卡", /标准化|数据层/.test(await page.evaluate(() => document.body.innerText)), da.h);

await open("#/people");
const pid = "#/person/305241";
ck("名册有 123 行", (await page.evaluate(() => document.querySelectorAll(".tbl tbody tr").length)) === 123, null);
if (pid) {
  await open(pid.replace(/^#/, "#") + (pid.indexOf("?") >= 0 ? "&tab=cred" : "?tab=cred"));
  const pc = await snap();
  ck("人员资质页有内容", /到期资质|缺数据/.test(await page.evaluate(() => document.body.innerText)), pc.h);
  await open(pid + (pid.indexOf("?") >= 0 ? "&tab=events" : "?tab=events"));
  const pe = await snap();
  ck("人员事件页有内容", /事件/.test(await page.evaluate(() => document.body.innerText)), pe.h);
}

const errs = await page.evaluate(() => window.__errs || []);
ck("全程无 JS 报错", errs.length === 0, errs);
console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
process.exit(failed ? 1 : 0);








