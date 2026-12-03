// P6 验收：投屏轮播 / 打印样式 / URL 筛选 / 手机卡片流 / 空态 / 对比度
const fs = await import("node:fs/promises");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data/work/shots");
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(DIR, { recursive: true });

const task = await taskSpace("SZX 台账 P6 四屏回归");
const page = (await task.pages())[0] ?? (await task.newPage());
const out = (k, v) => console.log(k, JSON.stringify(v));
async function shot(n) {
  try { await page.screenshot({ path: DIR + n }); return "ok"; }
  catch (e) { return "SKIP（环境截图不可用：" + String(e.message || e).slice(0, 60) + "）"; }
}
function guard(label, fn) { return fn().catch((e) => out(label + "_ERR", String(e.message || e).slice(0, 200))); }

async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.waitForLoadState("load");
  await page.waitForTimeout(800);
}
function installErrors() {
  return page.evaluate(() => {
    window.__errs = [];
    addEventListener("error", (e) => window.__errs.push(String(e.message)));
    addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
  });
}

await open("#/overview");
await installErrors();

/* 对比度：muted / KPI 数字按 WCAG 相对亮度算 */
await guard("CONTRAST", async () => {
  const data = await page.evaluate(() => {
    const L = (hex) => {
      const n = parseInt(hex.replace("#", ""), 16);
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const rgb = (s) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s); return m ? [m[1], m[2], m[3]].map(Number) : null; };
    const hexOf = (s) => { const v = rgb(s); return v ? "#" + v.map((x) => x.toString(16).padStart(2, "0")).join("") : "#000000"; };
    const ratio = (fg, bg) => { const a = L(fg), b = L(bg); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; };
    const get = (sel) => { const n = document.querySelector(sel); return n ? getComputedStyle(n).color : null; };
    const css = getComputedStyle(document.documentElement);
    const mut = (css.getPropertyValue("--muted") || "").trim();
    const muted = /^#/.test(mut) ? mut : "#5F7086";
    const amber = get(".kpi.amber .vv"), yellow = get(".kpi.yellow .vv"), gray = get(".kpi.gray .vv");
    return {
      muted: ratio(muted, "#ffffff"),
      amberKpi: amber ? ratio(hexOf(amber), "#ffffff") : null,
      yellowKpi: yellow ? ratio(hexOf(yellow), "#ffffff") : null,
      grayKpi: gray ? ratio(hexOf(gray), "#ffffff") : null
    };
  });
  out("CONTRAST", data);
});

/* 投屏轮播 */
await guard("TV", async () => {
  await open("?tv=1&cycle=5");
  await installErrors();
  await page.waitForTimeout(600);
  out("TV_BOOT", await page.evaluate(() => ({
    tv: document.body.classList.contains("tv"),
    bar: !!document.querySelector(".tvbar"),
    prog: !!document.querySelector(".tvprog i"),
    scene: (document.querySelector(".tvscene b") || {}).textContent,
    hash: location.hash
  })));
  await shot("/p6-1-tv-overview.png");
  const t0 = Date.now();
  let hash = "";
  while (Date.now() - t0 < 9000) {
    await page.waitForTimeout(400);
    hash = await page.evaluate(() => location.hash);
    if (hash === "#/alerts") break;
  }
  const progW = await page.evaluate(() => parseFloat((document.querySelector(".tvprog i") || {}).style?.width || "0"));
  out("TV_ROTATE", { hash, progress: progW, scene: await page.evaluate(() => (document.querySelector(".tvscene b") || {}).textContent) });
  await shot("/p6-2-tv-alerts.png");
  // 空格暂停
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true })));
  await page.waitForTimeout(200);
  const c1 = await page.evaluate(() => (document.querySelector(".tvcnt") || {}).textContent);
  await page.waitForTimeout(2500);
  const c2 = await page.evaluate(() => (document.querySelector(".tvcnt") || {}).textContent);
  const paused = await page.evaluate(() => !!document.querySelector(".tvbar.paused"));
  out("TV_PAUSE", { paused, cnt1: c1, cnt2: c2, same: c1 === c2 });
  // → 手动切屏
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  await page.waitForTimeout(400);
  out("TV_NEXT", { hash: await page.evaluate(() => location.hash), scene: await page.evaluate(() => (document.querySelector(".tvscene b") || {}).textContent) });
  // Esc 退出
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await page.waitForLoadState("load");
  await page.waitForTimeout(600);
  out("TV_EXIT", await page.evaluate(() => ({ tv: document.body.classList.contains("tv"), bar: !!document.querySelector(".tvbar"), hash: location.hash, search: location.search })));
  await shot("/p6-3-tv-exit.png");
});

/* URL 筛选：名册 */
await guard("ROSTER_URL", async () => {
  await open("#/people");
  await installErrors();
  const stage = await page.evaluate(() => {
    const sel = document.querySelectorAll(".filters select")[0];
    const op = sel && [...sel.options].find((o) => o.value && o.value !== "all");
    return op ? op.value : null;
  });
  if (!stage) return out("ROSTER_URL", { skipped: "no stage option" });
  await page.evaluate((v) => { const s = document.querySelectorAll(".filters select")[0]; s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, stage);
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => ({ hash: location.hash, rows: document.querySelectorAll(".tbl tbody tr").length }));
  await page.goto(PAGE + "#/people?stage=" + encodeURIComponent(stage));
  await page.waitForLoadState("load");
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({
    val: (document.querySelectorAll(".filters select")[0] || {}).value,
    rows: document.querySelectorAll(".tbl tbody tr").length,
    cnt: (document.querySelector(".filters .cnt") || {}).textContent,
    hash: location.hash
  }));
  out("ROSTER_URL", { stage, before, after });
  await shot("/p6-4-roster-url.png");
  // 清除筛选
  await page.evaluate(() => { const b = [...document.querySelectorAll(".filters button")].find((n) => n.textContent.indexOf("清除") >= 0); if (b) b.click(); });
  await page.waitForTimeout(500);
  out("ROSTER_RESET", await page.evaluate(() => ({ hash: location.hash, val: (document.querySelectorAll(".filters select")[0] || {}).value, rows: document.querySelectorAll(".tbl tbody tr").length })));
});

/* URL 筛选：矩阵（只看缺项的链接直接打开） */
await guard("MATRIX_URL", async () => {
  await open("#/quals");
  await installErrors();
  const all = await page.evaluate(() => document.querySelectorAll(".tbl.matrix2 tbody tr").length);
  await open("#/quals?lack=1");
  out("MATRIX_URL", await page.evaluate((allRows) => ({
    hash: location.hash,
    allRows,
    rows: document.querySelectorAll(".tbl.matrix2 tbody tr").length,
    lackOn: !!document.querySelector(".filters .fchip.on"),
    reset: (() => { const b = [...document.querySelectorAll(".filters button")].find((n) => n.textContent.indexOf("清除") >= 0); return b ? b.textContent : null; })()
  }), all));
  await shot("/p6-5-matrix-url.png");
});

/* 空态：预警搜索无结果 */
await guard("EMPTY", async () => {
  await open("#/alerts");
  await installErrors();
  await page.evaluate(() => {
    const i = document.querySelector(".filters input");
    if (!i) return;
    i.value = "zzzzzz";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(600);
  out("EMPTY_ALERTS", await page.evaluate(() => ({
    hash: location.hash,
    empty: (document.querySelector(".empty") || {}).textContent,
    cards: document.querySelectorAll(".card").length,
    sections: document.querySelectorAll(".sec").length
  })));
  await shot("/p6-6-empty.png");
  await open("#/people?q=zzzzzz");
  out("EMPTY_ROSTER", await page.evaluate(() => ({
    hash: location.hash,
    empty: (document.querySelector(".tbl tbody .empty") || {}).textContent,
    rows: document.querySelectorAll(".tbl tbody tr").length
  })));
});

/* 打印样式（CDP 打印媒体模拟） */
await guard("PRINT", async () => {
  await open("#/people?stage=SIC");
  await installErrors();
  await page.cdp("Emulation.setEmulatedMedia", { media: "print" });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const vis = (sel) => { const n = document.querySelector(sel); return n ? getComputedStyle(n).display : null; };
    return {
      side: vis(".side"),
      topbar: vis(".topbar"),
      filters: vis(".filters"),
      printhead: vis(".printhead"),
      phTitle: (document.querySelector(".printhead .ph-t") || {}).textContent,
      phSub: (document.querySelector(".printhead .ph-s") || {}).textContent,
      mcards: vis(".mcards"),
      tvbar: vis(".tvbar"),
      thead: vis(".tbl thead"),
      cardShadow: (() => { const c = document.querySelector(".card"); return c ? getComputedStyle(c).boxShadow : null; })()
    };
  });
  out("PRINT", r);
  await shot("/p6-7-print.png");
  await page.cdp("Emulation.setEmulatedMedia", { media: "screen" });
});

/* 手机卡片流 + 矩阵保留表格 */
await guard("MOBILE", async () => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.waitForTimeout(300);
  await open("#/people");
  await installErrors();
  out("MOBILE_ROSTER", await page.evaluate(() => ({
    w: document.documentElement.clientWidth,
    sw: document.documentElement.scrollWidth,
    mcards: document.querySelectorAll(".mcard").length,
    rows: document.querySelectorAll(".tbl tbody tr").length,
    wraps: [...document.querySelectorAll(".tblwrap")].map((w) => ({ cls: w.className, d: getComputedStyle(w).display })),
    wide: [...document.querySelectorAll("body *")]
      .filter((n) => n.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .slice(0, 6)
      .map((n) => n.tagName + "." + String(n.className).slice(0, 24) + ":" + Math.round(n.getBoundingClientRect().right))
  })));
  await shot("/p6-8-mobile.png");
  await page.evaluate(() => { const c = document.querySelector(".mcard"); if (c) c.click(); });
  await page.waitForTimeout(500);
  out("MOBILE_DRAWER", { title: await page.evaluate(() => (document.querySelector("#dwTitle") || {}).textContent) });
  await shot("/p6-9-mobile-drawer.png");
  await page.evaluate(() => { const x = document.querySelector("#dwX"); if (x) x.click(); });
  await open("#/quals");
  out("MOBILE_MATRIX", await page.evaluate(() => ({
    w: document.documentElement.clientWidth,
    sw: document.documentElement.scrollWidth,
    mcards: document.querySelectorAll(".mcard").length,
    matrixWrap: getComputedStyle(document.querySelector(".tblwrap")).display
  })));
  await shot("/p6-10-mobile-matrix.png");
  await page.cdp("Emulation.clearDeviceMetricsOverride");
});

/* 切屏耗时：hash 改完到两帧后 */
await guard("TIMING", async () => {
  await open("#/overview");
  const res = [];
  for (const h of ["#/alerts", "#/people", "#/quals", "#/overview"]) {
    const ms = await page.evaluate(async (x) => {
      const t0 = performance.now();
      location.hash = x;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return Math.round(performance.now() - t0);
    }, h);
    res.push({ h, ms });
  }
  out("TIMING", res);
});

out("ERRORS", await page.evaluate(() => window.__errs || []));
await task.finish({ keep: [] });
