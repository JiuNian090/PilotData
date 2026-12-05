// P14 验收：重点人员关注类别 + 分部/基地来源标签
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });
const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P14/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P14 重点人员标签");
const page = (await task.pages())[0] ?? (await task.newPage());
let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}
const FIXTURE = {
  v: 1,
  date: "2026-12-15",
  flights: [{
    crew: [
      { id: "210166", name: "丁念", star: true, is3: false, is55: false, cat3: false, i4: false, zk: { cat: "综治类", level: "重点关注" } },
      { id: "240679", name: "梁家茂", star: false, is3: true, is55: false, cat3: false, i4: false, zk: { cat: "作风类", level: "预防关注" } },
      { id: "281201", name: "刘席玮", star: false, is3: false, is55: true, cat3: false, i4: false, zk: { cat: "技术类", level: "预防关注" } },
      { id: "228943", name: "郭帅", star: false, is3: false, is55: false, cat3: true, i4: false, zk: { cat: "安全类", level: "一般关注" } }
    ]
  }]
};
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => { window.__errs = []; addEventListener("error", (e) => __errs.push(String(e.message))); addEventListener("unhandledrejection", (e) => __errs.push("reject " + String(e.reason))); });
  await page.waitForTimeout(650);
}
// 先给页面写入“基地审班”夹具，再重载
await page.goto(PAGE, { timeout: 30000 });
await page.evaluate((fx) => localStorage.setItem("sz_audit_roster_v1", JSON.stringify(fx)), FIXTURE);
await open("#/focus");

const a = await page.evaluate(() => {
  const rows = [...document.querySelectorAll(".tbl.team tbody tr")];
  const byName = {};
  rows.forEach((tr) => {
    const tds = [...tr.querySelectorAll("td")];
    const name = (tds[0] && tds[0].innerText || "").trim();
    if (name) byName[name] = tr.innerText.replace(/\s+/g, " ");
  });
  return {
    rows: rows.length,
    summary: (document.querySelector(".focus-cats") || {}).innerText || "",
    chips: [...document.querySelectorAll(".focus-cats [data-cat]")].map((b) => b.innerText.replace(/\s+/g, " ")),
    tagged: rows.filter((tr) => /基地审班/.test(tr.innerText)).length,
    ding: byName["丁念"] || "",
    chipTops: (() => {
      const tr = rows.find((r) => /丁念/.test(r.innerText));
      if (!tr) return [];
      return [...tr.querySelectorAll("td:nth-child(4) .chip")].map((c) => Math.round(c.getBoundingClientRect().top));
    })(),
    errs: window.__errs
  };
});
ck("FOCUS_ROWS", a.rows === 18, a.rows);
ck("CAT_SUMMARY", /重点关注类别/.test(a.summary) && a.chips.length >= 6, a.chips);
ck("SOURCE_SUMMARY", /分部内标记\s*18/.test(a.summary) && /基地审班标记\s*4/.test(a.summary), a.summary.slice(0, 160));
ck("AUDIT_TAGGED", a.tagged === 4, a.tagged);
ck("DING_TAGS", /分部内/.test(a.ding) && /基地审班/.test(a.ding) && /★/.test(a.ding), a.ding.slice(0, 160));
ck("CAT_CHIPS_ONE_LINE", a.chipTops.length === 3 && new Set(a.chipTops).size === 1, a.chipTops);

// 类别筛选
await page.evaluate(() => {
  const b = [...document.querySelectorAll(".focus-cats [data-cat]")].find((x) => /技术类/.test(x.innerText));
  b && b.click();
});
await page.waitForTimeout(450);
const f = await page.evaluate(() => ({
  rows: document.querySelectorAll(".tbl.team tbody tr").length,
  on: (document.querySelector(".focus-cats .chip.on") || {}).innerText || "",
  cnt: (document.querySelector(".filters .cnt") || {}).innerText || ""
}));
ck("CAT_FILTER", f.rows > 0 && f.rows < 18 && /技术类/.test(f.on), f);

// 队伍事务不再重复显示重点人员
await open("#/team");
const t = await page.evaluate(() => ({
  text: document.body.innerText,
  kpis: [...document.querySelectorAll(".grid.kpis .kpi")].map((k) => k.innerText.replace(/\s+/g, " ")),
  rows: document.querySelectorAll(".tbl.team tbody tr").length,
  errs: window.__errs
}));
ck("TEAM_NO_FOCUS", !/重点人员管控/.test(t.text), t.text.slice(0, 120));
ck("TEAM_TABS", /分部整改帮扶记录/.test(t.text) && /分部工作任务/.test(t.text), t.kpis);
ck("TEAM_NO_ERRS", t.errs.length === 0, t.errs);

// 无审班数据：只显示分部标记，不报错
await page.goto(PAGE + "#/focus", { timeout: 30000 });
await page.evaluate(() => localStorage.removeItem("sz_audit_roster_v1"));
await open("#/focus");
const b = await page.evaluate(() => ({
  rows: document.querySelectorAll(".tbl.team tbody tr").length,
  summary: (document.querySelector(".focus-cats") || {}).innerText || "",
  tagged: [...document.querySelectorAll(".tbl.team tbody tr")].filter((tr) => /基地审班/.test(tr.innerText)).length,
  errs: window.__errs
}));
ck("NO_AUDIT_ROWS", b.rows === 18, b.rows);
ck("NO_AUDIT_HINT", /未导入/.test(b.summary) && b.tagged === 0, b.summary.slice(0, 160));
console.log("PAGE_ERRS", JSON.stringify(b.errs));
console.log(failed ? "RESULT FAIL" : "RESULT PASS");
if (failed) process.exitCode = 1;
