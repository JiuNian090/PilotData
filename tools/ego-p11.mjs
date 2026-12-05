// P11 验收：侧栏收敛为任务入口 + 二级分栏 + 旧地址重定向 + 总览宏观缺口
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P11 导航合并");
const page = (await task.pages())[0] ?? (await task.newPage());
console.log("SPACE", task.spaceId, "PAGE", page.label);
const out = (k, v) => console.log(k, JSON.stringify(v));
const errs = [];
async function guard(label, fn) {
  try { return await fn(); }
  catch (e) { errs.push(label + ": " + String(e.message || e).slice(0, 220)); out(label + "_ERR", String(e.message || e).slice(0, 260)); }
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(500);
}
const txt = () => page.evaluate(() => document.body.innerText);

await open("#/overview");
await guard("INSTALL", () => page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
}));

await guard("NAV", async () => {
  const s = await page.evaluate(() => {
    const items = [...document.querySelectorAll(".side .navi .ntx b")].map((x) => x.innerText.trim());
    const groups = [...document.querySelectorAll(".side .ngh")].map((x) => x.innerText.replace(/\s+/g, ""));
    return { items, groups };
  });
  out("NAV", s);
  if (s.items.length !== 7) throw new Error("侧栏入口应为 7，实际 " + s.items.length + "：" + s.items.join("/"));
  if (s.items.some((t) => /资质到期|生命周期|资质矩阵|健康与体检|副驾驶晋升/.test(t))) throw new Error("侧栏仍有重复入口");
  if (!s.items.some((t) => /人员与资质/.test(t)) || !s.items.some((t) => /成长路径/.test(t)) || !s.items.some((t) => /规则与数据/.test(t))) throw new Error("缺少合并后的主入口");
});

await guard("OVERVIEW", async () => {
  const s = await page.evaluate(() => ({
    gap: document.body.innerText.includes("资质与经历缺口"),
    pills: document.querySelectorAll(".ovpill").length,
    texts: [...document.querySelectorAll(".ovpill")].map((x) => x.innerText.replace(/\s+/g, "")).slice(0, 6)
  }));
  out("OVERVIEW", s);
  if (!s.gap) throw new Error("总览缺少资质与经历缺口卡");
  if (s.pills < 5) throw new Error("总览人员结构指标过少：" + s.pills);
});

await guard("PEOPLE", async () => {
  await open("#/people");
  const s = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll(".hubtab b")].map((x) => x.innerText.trim()),
    rows: document.querySelectorAll(".wrap tbody tr").length,
    active: (document.querySelector(".hubtab.on b") || {}).innerText || ""
  }));
  out("PEOPLE", s);
  if (s.tabs.length !== 4) throw new Error("人员分栏应为 4，实际 " + s.tabs.length);
  if (s.active.indexOf("人员名册") < 0) throw new Error("默认分栏不是名册");
  if (s.rows < 50) throw new Error("名册行数过少：" + s.rows);
});

await guard("PEOPLE_CREDS", async () => {
  await open("#/people?tab=creds");
  const s = await page.evaluate(() => ({
    active: (document.querySelector(".hubtab.on b") || {}).innerText || "",
    kpis: document.querySelectorAll(".kpi").length,
    text: document.body.innerText.slice(0, 400)
  }));
  out("PEOPLE_CREDS", { active: s.active, kpis: s.kpis });
  if (s.active.indexOf("到期台账") < 0) throw new Error("到期台账分栏未激活");
  if (s.kpis < 4) throw new Error("到期台账 KPI 过少");
});

await guard("REDIRECT_QUALS", async () => {
  await open("#/quals");
  await page.waitForFunction(() => location.hash.indexOf("#/people") === 0, undefined, { timeout: 5000 });
  await page.waitForTimeout(350);
  const s = await page.evaluate(() => ({
    hash: location.hash,
    active: (document.querySelector(".hubtab.on b") || {}).innerText || "",
    matrix: document.querySelectorAll(".matrix2 tbody tr").length
  }));
  out("REDIRECT_QUALS", s);
  if (s.active.indexOf("资质矩阵") < 0) throw new Error("旧地址未落到资质矩阵分栏");
  if (!s.matrix) throw new Error("资质矩阵未渲染");
});

await guard("GROWTH", async () => {
  await open("#/growth");
  const s = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll(".hubtab b")].map((x) => x.innerText.trim()),
    rows: document.querySelectorAll(".wrap tbody tr").length,
    text: document.body.innerText.includes("下一动作") || document.body.innerText.includes("下一站")
  }));
  out("GROWTH", { tabs: s.tabs, rows: s.rows, next: s.text });
  if (s.tabs.length !== 6) throw new Error("成长分栏应为 6，实际 " + s.tabs.length);
  if (!s.rows) throw new Error("全生命周期清单为空");
});

await guard("EVENTS", async () => {
  await open("#/events");
  const s = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll(".hubtab b")].map((x) => x.innerText.trim()),
    rows: document.querySelectorAll(".wrap tbody tr").length
  }));
  out("EVENTS", { tabs: s.tabs, rows: s.rows });
  if (s.tabs.length !== 2) throw new Error("事件分栏应为 2");
  await page.click(".hubtab:nth-of-type(2)");
  await page.waitForFunction(() => location.hash.indexOf("tab=team") >= 0, undefined, { timeout: 5000 });
  await page.waitForTimeout(300);
  const team = await page.evaluate(() => ({ active: (document.querySelector(".hubtab.on b") || {}).innerText || "", hasTeam: document.body.innerText.includes("重点人员管控") }));
  out("EVENTS_TEAM", team);
  if (team.active.indexOf("队伍事务") < 0) throw new Error("队伍事务分栏未激活");
});

await guard("RULES", async () => {
  await open("#/rules");
  const s = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll(".hubtab b")].map((x) => x.innerText.trim()),
    nodes: document.querySelectorAll(".cfnode").length,
    rows: document.querySelectorAll(".cycle-tbl tbody tr").length
  }));
  out("RULES", { tabs: s.tabs, nodes: s.nodes, rows: s.rows });
  if (s.tabs.length !== 3) throw new Error("规则与数据分栏应为 3");
  if (s.nodes !== 14) throw new Error("全生命周期流程节点应为 14");
});

console.log("PAGE_ERRS", JSON.stringify(await page.evaluate(() => window.__errs || [])));
console.log("GUARD_ERRS", JSON.stringify(errs));
console.log("RESULT", errs.length === 0 ? "PASS" : "FAIL");
