// P6 验收：打印样式 / URL 筛选 / 手机卡片流 / 空态 / 对比度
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
  await page.evaluate((v) => {
    const s = document.querySelectorAll(".filters select")[0];
    s.value = v;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  }, stage);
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
    reset: (() => {
      const b = [...document.querySelectorAll(".filters button")].find((n) => n.textContent.indexOf("清除") >= 0);
      return b ? b.textContent : null;
    })()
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
      thead: vis(".tbl thead"),
      cardShadow: (() => { const c = document.querySelector(".card"); return c ? getComputedStyle(c).boxShadow : null; })()
    };
  });
  out("PRINT", r);
  await shot("/p6-7-print.png");
  await page.cdp("Emulation.setEmulatedMedia", { media: "screen" });
});

/* 人员详情页（OA / 云枢式）：标题栏、标签页、字段表单、右侧状态栏、打印 */
await guard("DETAIL", async () => {
  await open("#/person/303776");
  const r = await page.evaluate(() => {
    const s = document.querySelector(".detail");
    const tabs = [...document.querySelectorAll(".dtab")].map((x) => x.textContent.trim());
    return {
      hash: location.hash,
      has: !!s,
      h2: s && s.querySelector("h2").textContent,
      tabs,
      fields: s ? s.querySelectorAll(".fitem").length : 0,
      rail: s ? s.querySelectorAll(".drail .fitem").length : 0,
      overX: document.documentElement.scrollWidth - innerWidth
    };
  });
  await page.evaluate(() => { const b = [...document.querySelectorAll(".dtab")].filter((x) => /硬性项/.test(x.textContent))[0]; if (b) b.click(); });
  await page.waitForTimeout(600);
  r.items = await page.evaluate(() => ({ hash: location.hash, rows: document.querySelectorAll(".dtable tbody tr").length }));
  await page.evaluate(() => { const b = [...document.querySelectorAll(".dtab")].filter((x) => /晋升规则/.test(x.textContent))[0]; if (b) b.click(); });
  await page.waitForTimeout(600);
  r.rules = await page.evaluate(() => ({ next: (document.querySelector(".nextstage b") || {}).textContent, conds: document.querySelectorAll(".ruleconds li").length }));
  await page.cdp("Emulation.setEmulatedMedia", { media: "print" });
  r.print = await page.evaluate(() => ({
    tabs: getComputedStyle(document.querySelector(".dtabs")).display,
    rail: getComputedStyle(document.querySelector(".drail")).display
  }));
  await page.cdp("Emulation.setEmulatedMedia", { media: "screen" });
  /* 抽屉与返回手势：打开预警抽屉 → history.back 应先关抽屉 */
  await open("#/person/303776");
  await page.evaluate(() => { const t = [...document.querySelectorAll(".dtab")].filter((x) => /预警/.test(x.textContent))[0]; if (t) t.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const a = document.querySelector(".ali"); if (a) a.click(); });
  await page.waitForTimeout(500);
  r.drawerOpen = await page.evaluate(() => document.body.classList.contains("drawer-open"));
  await page.evaluate(() => history.back());
  await page.waitForTimeout(600);
  r.afterBack = await page.evaluate(() => ({ open: document.body.classList.contains("drawer-open"), hash: location.hash }));
  await shot("/p6-11-detail.png");
  out("DETAIL", r);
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
  await page.waitForTimeout(600);
  out("MOBILE_DETAIL", await page.evaluate(() => ({
    hash: location.hash,
    title: (document.querySelector(".detail h2") || {}).textContent,
    tabs: document.querySelectorAll(".dtab").length,
    overX: document.documentElement.scrollWidth - innerWidth
  })));
  await shot("/p6-9-mobile-detail.png");
  await page.evaluate(() => { const b = document.querySelector(".dback"); if (b) b.click(); });
  await page.waitForTimeout(500);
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

/* 平板横屏：1180 名册/矩阵压进一屏，表头照旧吸在顶栏下；
   1024 宽表改为表体滚动，表头冻结在表体顶部，页面不横向溢出 */
await guard("TABLET", async () => {
  const res = [];
  for (const [w, h, tag] of [[1180, 820, "fit"], [1024, 768, "scroll"]]) {
    await page.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    for (const v of ["#/people", "#/quals"]) {
      await open(v);
      await installErrors();
      res.push(await page.evaluate((args) => {
        const [view, tag] = args;
        const wr = document.querySelector(".tblwrap");
        const th = document.querySelector(".tbl thead th");
        const r = {
          view, tag,
          scrollX: wr.classList.contains("scroll-x"),
          ow: getComputedStyle(wr).overflowX,
          hint: !!(wr.nextElementSibling && wr.nextElementSibling.classList.contains("thint")),
          bodyOver: document.body.scrollWidth - document.documentElement.clientWidth,
          thPos: getComputedStyle(th).position
        };
        if (tag === "fit") {
          window.scrollTo(0, 600);
          r.topbarH = Math.round(document.querySelector(".topbar").getBoundingClientRect().height);
          r.thTop = Math.round(th.getBoundingClientRect().top);
          r.fitted = wr.scrollWidth <= wr.clientWidth + 2;
          window.scrollTo(0, 0);
        } else {
          wr.scrollTop = 300;
          r.thTop = Math.round(th.getBoundingClientRect().top);
          r.wrapTop = Math.round(wr.getBoundingClientRect().top);
          wr.scrollTop = 0;
        }
        return r;
      }, [v, tag]));
    }
  }
  out("TABLET", res);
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

