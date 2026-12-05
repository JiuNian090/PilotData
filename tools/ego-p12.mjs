// P12 验收：19 个独立入口 + 旧 hub 地址跳转 + 标准化 DB 层 + 要求审计
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P12/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P12 导航与数据库");
const page = (await task.pages())[0] ?? (await task.newPage());
console.log("SPACE", task.spaceId, "PAGE", page.label);
const out = (k, v) => console.log(k, JSON.stringify(v));
const errs = [];
async function guard(label, fn) {
  try { return await fn(); }
  catch (e) { errs.push(label + ": " + String(e.message || e).slice(0, 260)); out(label + "_ERR", String(e.message || e).slice(0, 300)); }
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(550);
  return page.evaluate(() => location.hash);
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
    const groups = [...document.querySelectorAll(".side .ngh")].map((x) => x.innerText.replace(/\s+/g, ""));
    const items = [...document.querySelectorAll(".side .navi .ntx b")].map((x) => x.innerText.trim());
    return { groups, items };
  });
  out("NAV", s);
  if (s.groups.length !== 5) throw new Error("侧栏应为 5 组，实际 " + s.groups.length);
  if (s.items.length !== 19) throw new Error("侧栏入口应为 19，实际 " + s.items.length + "：" + s.items.join("/"));
  if (s.items[0] !== "审班提示") throw new Error("审班提示应单独置顶，实际第一项是 " + s.items[0]);
  ["总览", "预警中心", "人员名册", "重点人员关注", "资质矩阵", "资质监控", "全生命周期", "副驾驶晋升", "机长晋升", "左座监控", "拟升级监控", "教员资格", "事件追踪", "队伍事务", "规则说明", "数据源与刷新", "数据质量"].forEach((t) => {
    if (!s.items.includes(t)) throw new Error("缺少入口：" + t);
  });
  const order = ["全生命周期", "副驾驶晋升", "机长晋升", "左座监控", "拟升级监控", "教员资格"];
  const got = s.items.filter((x) => order.indexOf(x) >= 0);
  if (got.join(">") !== order.join(">")) throw new Error("成长路径未按阶段排序：" + got.join(">"));
});

await guard("DB", async () => {
  const s = await page.evaluate(() => {
    const d = window.DATA && window.DATA.db;
    return d ? { stats: d.stats, gaps: d.gaps(), cred: d.credentials.length, ev: d.events.length, fl: d.flights.length } : null;
  });
  out("DB", s);
  if (!s) throw new Error("DATA.db 未构建");
  if (s.stats.people < 100) throw new Error("DB 人员过少：" + s.stats.people);
  if (!s.cred && !s.stats.people) throw new Error("DB 未建立人员索引");


});

await guard("REDIRECT_QUALS", async () => {
  await open("#/people?tab=quals");
  const h = await page.evaluate(() => location.hash);
  out("REDIRECT_QUALS", h);
  if (h.indexOf("#/quals") < 0) throw new Error("未跳到 #/quals：" + h);
  if ((await txt()).indexOf("资质矩阵") < 0) throw new Error("资质矩阵页未渲染");
});
await guard("REDIRECT_GROWTH", async () => {
  await open("#/growth?tab=plan");
  const h = await page.evaluate(() => location.hash);
  out("REDIRECT_GROWTH", h);
  if (h.indexOf("#/lifecycle") < 0) throw new Error("未跳到 #/lifecycle：" + h);
});
await guard("REDIRECT_RULES", async () => {
  await open("#/rules?tab=cycle");
  const h = await page.evaluate(() => location.hash);
  out("REDIRECT_RULES", h);
  if (h.indexOf("#/cycle") < 0) throw new Error("未跳到 #/cycle：" + h);
});
await guard("REDIRECT_TEAM", async () => {
  await open("#/events?tab=team");
  const h = await page.evaluate(() => location.hash);
  out("REDIRECT_TEAM", h);
  if (h.indexOf("#/team") < 0) throw new Error("未跳到 #/team：" + h);
});

await guard("QUALITY_AUDIT", async () => {
  await open("#/quality");
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".filters button")].find((x) => /要求审计/.test(x.innerText));
    if (b) b.click();
  });
  await page.waitForTimeout(350);
  const s = await page.evaluate(() => ({
    rows: document.querySelectorAll(".wrap tbody tr").length,
    kpis: document.querySelectorAll(".kpi").length,
    text: document.body.innerText.slice(0, 500)
  }));
  out("QUALITY_AUDIT", { rows: s.rows, kpis: s.kpis });
  if (s.rows < 50) throw new Error("要求审计行数过少：" + s.rows);
  if (s.kpis < 4) throw new Error("要求审计 KPI 过少");
  if (s.text.indexOf("生命周期要求审计") < 0) throw new Error("要求审计卡未出现");
});

await guard("CREDS_DB", async () => {
  await open("#/creds");
  const s = await page.evaluate(() => ({
    rows: document.querySelectorAll(".wrap tbody tr").length,
    kpis: document.querySelectorAll(".kpi").length,
    hasDb: !!(window.DATA && window.DATA.db)
  }));
  out("CREDS_DB", s);
  if (!s.hasDb) throw new Error("db 未加载");
  if (s.rows < 10) throw new Error("到期台账表格未渲染：" + s.rows);
  if (s.kpis < 4) throw new Error("KPI 过少：" + s.kpis);
});

await guard("DATA_DB_CARD", async () => {
  await open("#/data");
  const t = await txt();
  if (t.indexOf("标准化数据层") < 0) throw new Error("数据页缺标准化库卡");
  if (t.indexOf("一次清洗") < 0) throw new Error("标准化库说明缺失");
});

const errsJs = await page.evaluate(() => window.__errs || []);
out("PAGE_ERRS", errsJs);
out("GUARD_ERRS", errs);
const ok = !errs.length && !errsJs.length;
console.log(ok ? "RESULT PASS" : "RESULT FAIL");

