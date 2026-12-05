// P10 验收：规则说明页 / 导航入口 / 资质回退模型不报错
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P10 生命周期要求页");
const page = (await task.pages())[0] ?? (await task.newPage());
console.log("SPACE", task.spaceId, "PAGE", page.label);
const out = (k, v) => console.log(k, JSON.stringify(v));
const errs = [];
async function guard(label, fn) {
  try { return await fn(); }
  catch (e) { errs.push(label + ": " + String(e.message || e).slice(0, 200)); out(label + "_ERR", String(e.message || e).slice(0, 240)); }
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(450);
}
await open("#/cycle");
await guard("INSTALL", () => page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
}));

await guard("CYCLE", async () => {
  const s = await page.evaluate(() => ({
    nodes: document.querySelectorAll(".cfnode").length,
    rows: document.querySelectorAll(".cycle-tbl tbody tr").length,
    kpis: document.querySelectorAll(".kpi").length,
    courses: [...document.querySelectorAll(".card")].find((c) => c.innerText.includes("课程 / 检查节点"))?.querySelectorAll("tbody tr").length || 0,
    ruleRows: [...document.querySelectorAll(".card")].find((c) => c.innerText.includes("手册规则目录"))?.querySelectorAll("tbody tr").length || 0,
    text: document.body.innerText
  }));
  out("CYCLE", s);
  if (s.nodes !== 14) throw new Error("流程节点应为 14，实际 " + s.nodes);
  if (s.rows < 40) throw new Error("要求表行数过少：" + s.rows);
  if (!s.ruleRows) throw new Error("缺少手册规则目录");
  if (!s.text.includes("全生命周期流程")) throw new Error("缺少流程图标题");
  if (!s.text.includes("5.2.5.1")) throw new Error("缺少 90 天 3 起落条款");
  if (!s.text.includes("180 天未执行航线")) throw new Error("缺少 180 天未执行航线要求");
});

await guard("CYCLE_FILTER", async () => {
  await page.click(".cfnode:nth-of-type(5)");
  await page.waitForFunction(() => location.hash.indexOf("stage=") >= 0, undefined, { timeout: 5000 });
  await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({
    hash: location.hash,
    rows: document.querySelectorAll(".cycle-tbl tbody tr").length,
    active: document.querySelectorAll(".cfnode.on").length
  }));
  out("CYCLE_FILTER", s);
  if (!s.hash.includes("stage=")) throw new Error("点节点未带阶段筛选");
  if (!s.active) throw new Error("节点未高亮");
});

await guard("NAV_CYCLE", async () => {
  const s = await page.evaluate(() => {
    const items = [...document.querySelectorAll(".side .navi")].map((x) => x.innerText.replace(/\s+/g, ""));
    return { count: items.length, has: items.some((t) => t.indexOf("规则说明") >= 0) };
  });
  out("NAV_CYCLE", s);
  if (!s.has) throw new Error("侧栏缺少“规则说明”");
});

console.log("PAGE_ERRS", JSON.stringify(await page.evaluate(() => window.__errs || [])));
console.log("GUARD_ERRS", JSON.stringify(errs));
console.log("RESULT", errs.length === 0 ? "PASS" : "FAIL");
