// P9 验收：大纲导航 / 功能目录 / 事件去重 / 跨页联动的 URL 筛选
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P9 导航与联动回归");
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
  await page.waitForLoadState("load");
  await page.waitForTimeout(450);
}

await open("#/overview");
await guard("INSTALL", () => page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
}));

const ids = await guard("INJECT", () => page.evaluate(() => {
  const ppl = (window.DATA.people || []).filter((p) => p.id);
  const day = "2026-11-20";
  ppl.slice(0, 6).forEach((p, i) => {
    p.events = [{ type: "check", label: "检查", date: day, title: "CZ123 航前检查", detail: "发现问题：航前准备不充分", source: "检查计划" }];
    p.cred = [{ k: "MED", label: "I 级体检合格证", expires: "2026-12-20", days: 5, state: "red", source: "资质梳理表·体检" }];
    p.credIndex = { MED: p.cred[0] };
    p.credMissing = ["PBN"];
    p.credUrgent = 1;
  });
  // 第二个人与第一个人同一件事：事件页应合并成一条，两个人员标签
  if (ppl[1]) ppl[1].events = ppl[0].events.slice();
  return ppl.slice(0, 6).map((p) => ({ id: p.id, name: p.name }));
}));
out("PEOPLE", ids);

await guard("DIRECTORY", async () => {
  await open("#/directory");
  const s = await page.evaluate(() => ({
    groups: document.querySelectorAll(".dirgroup").length,
    cards: document.querySelectorAll(".dircard").length,
    quick: document.querySelectorAll(".dirq").length,
    kpis: document.querySelectorAll(".kpi").length,
    text: document.body.innerText.slice(0, 500)
  }));
  out("DIRECTORY", s);
  if (s.groups !== 5) throw new Error("目录分组应为 5，实际 " + s.groups);
  if (s.cards < 17) throw new Error("目录入口过少：" + s.cards);
  if (!s.text.includes("按任务找")) throw new Error("目录缺少“按任务找”");
});

await guard("NAV_TREE", async () => {
  const s = await page.evaluate(() => {
    const groups = [...document.querySelectorAll(".side .ng")];
    return {
      groups: groups.length,
      open: groups.filter((g) => g.classList.contains("open")).length,
      items: document.querySelectorAll(".side .navi").length,
      hasSearch: !!document.querySelector(".side .navsearch"),
      crumb: (document.querySelector(".topbar .crumb") || {}).innerText || ""
    };
  });
  out("NAV", s);
  if (s.groups !== 5) throw new Error("侧栏分组应为 5，实际 " + s.groups);
  if (!s.hasSearch) throw new Error("侧栏缺少搜索");
  if (!s.crumb.includes("功能目录")) throw new Error("顶栏缺少面包屑");
  const m = await page.evaluate(() => {
    const g = document.querySelector(".side .ng.open .ngh");
    const it = document.querySelector(".side .ng.open .navi");
    const list = document.querySelector(".side .ng.open .ngl");
    if (!g || !it || !list) return null;
    return {
      g: parseFloat(getComputedStyle(g).fontSize),
      i: parseFloat(getComputedStyle(it).fontSize),
      indent: parseFloat(getComputedStyle(list).paddingLeft),
      gLeft: g.getBoundingClientRect().left,
      iLeft: it.getBoundingClientRect().left
    };
  });
  out("NAV_HIERARCHY", m);
  if (!m) throw new Error("找不到展开的分组/子项");
  if (m.i > m.g + 0.1) throw new Error("二级字号 " + m.i + " 大于一级 " + m.g);
  if (m.indent < 12) throw new Error("二级缺少缩进：" + m.indent);
  if (m.iLeft <= m.gLeft + 4) throw new Error("二级视觉未缩进");
});

await guard("NAV_SEARCH", async () => {
  await page.fill(".side .navsearch", "体检");
  await page.waitForTimeout(200);
  const vis = await page.evaluate(() => [...document.querySelectorAll(".side .navi")]
    .filter((b) => !b.hidden)
    .map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  out("NAV_SEARCH", vis);
  if (!vis.some((t) => /健康|资质/.test(t))) throw new Error("搜索“体检”没有命中健康/资质");
});

await guard("EVENTS", async () => {
  await open("#/events");
  const s = await page.evaluate(() => ({
    rows: document.querySelectorAll(".tbl tbody tr").length,
    links: document.querySelectorAll(".plink").length,
    kpis: [...document.querySelectorAll(".kpi")].map((n) => n.innerText.replace(/\s+/g, " ")),
    text: document.body.innerText.slice(0, 500)
  }));
  out("EVENTS", s);
  if (!s.rows) throw new Error("事件页没有行");
  // 6 人同一件事只应出现 1 行；同一行应有 2 个人员标签
  const dup = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".tbl tbody tr")];
    const same = rows.filter((r) => r.innerText.includes("CZ123 航前检查"));
    return { sameRows: same.length, linksInRow: same[0] ? same[0].querySelectorAll(".plink").length : 0 };
  });
  out("EVENT_DEDUPE", dup);
  if (dup.sameRows !== 1) throw new Error("同一件事被重复成 " + dup.sameRows + " 行");
  if (dup.linksInRow < 2) throw new Error("合并且人员标签未合并");
});

await guard("CREDS_PERSON", async () => {
  const first = ids[0];
  await open("#/creds?person=" + encodeURIComponent(first.id));
  const s = await page.evaluate(() => {
    const table = document.querySelector(".card .tbl");
    const rows = table ? [...table.querySelectorAll("tbody tr")] : [];
    return {
      rows: rows.length,
      chip: (document.querySelector(".filters .fchip") || {}).innerText || "",
      names: rows.map((r) => (r.querySelector("td:first-child") || {}).innerText || "").map((t) => t.trim())
    };
  });
  out("CREDS_PERSON", { rows: s.rows, chip: s.chip, names: s.names.slice(0, 5) });
  if (!s.chip.includes(first.name)) throw new Error("资质页缺少“只看某人”筛选");
  if (s.names.some((n) => !n.includes(first.name))) throw new Error("资质页没有按人过滤");
});

await guard("PERSON_CROSS", async () => {
  const first = ids[0];
  await open("#/person/" + encodeURIComponent(first.id) + "?tab=events");
  const s = await page.evaluate(() => ({
    text: document.body.innerText,
    links: [...document.querySelectorAll(".detail a")].map((a) => ({ text: a.innerText, href: a.getAttribute("href") }))
  }));
  out("PERSON_LINKS", s.links.filter((x) => /lifecycle|creds|alerts|events/.test(x.href || "")).slice(0, 10));
  if (!s.text.includes("在“事件追踪”里看完整时间轴")) throw new Error("人员事件页缺少事件追踪链接");
  const life = s.links.find((x) => (x.href || "").includes("/lifecycle"));
  if (!life) throw new Error("人员页缺少生命周期联动");
});

await guard("TEAM_NO_DUP", async () => {
  await open("#/team");
  const s = await page.evaluate(() => ({
    kpis: [...document.querySelectorAll(".kpi")].map((n) => n.innerText.split("\n")[0]),
    text: document.body.innerText.slice(0, 400)
  }));
  out("TEAM", s);
  if (s.kpis.some((t) => t.includes("检查计划") || t.includes("谈心谈话") || t.includes("学习记录"))) throw new Error("队伍页仍重复事件表");
  if (!s.text.includes("事件追踪")) throw new Error("队伍页缺少事件追踪链接");
});

const pageErrs = await page.evaluate(() => window.__errs || []);
out("PAGE_ERRS", pageErrs.slice(0, 10));
out("GUARD_ERRS", errs);
await page.waitForTimeout(300);
try {
  const p = await page.screenshot({ path: join(ROOT, "data/work/shots", "p9-directory.png") });
  out("SHOT", p);
} catch (e) { out("SHOT_ERR", String(e.message || e).slice(0, 120)); }

await task.finish({ keep: [] });
