/* 启动引导：决定看板的数据从哪来。
   四种来源，优先级从高到低：
     1. localStorage 里"用户亲手导入的 xlsx" —— 刚拖进来的工作簿优先，否则刷新后又变回 data.js
     2. window.DATA —— 页面同级 ../data/build/data.js 存在时（本地开发用）
     3. 云端快照 —— /api/ledger（WPS 多维表格经 AirScript 推送到 Cloudflare KV）；5 分钟内直接用缓存
     4. localStorage 旧缓存 —— 上一次算出来的结果
   都没有则渲染引导页，让用户拖一份表格进来就地计算。
   除 /api/ledger 外不发起任何网络请求；导入的文件不会上传。 */
(function (root) {
  "use strict";

  const DATA_KEY = "szw5_data_v1";
  const SRC_KEY = "szw5_data_src_v1";
  const REPORT_KEY = "szw5_import_report_v1";
  const REQUIRED = "人员基础信息";
  const BUILD = "2026-12-03 00:20";
  const CLOUD_TTL = 5 * 60 * 1000;
  /* 登录页带来的进入方式：cloud=密码进入（只认云端）、local=选 Excel 进入（只认本地文件） */
  const ENTRY = (function () {
    try { return new URLSearchParams(location.search).get("entry") || ""; } catch (e) { return ""; }
  })();

  function readCache() {
    try {
      const s = localStorage.getItem(DATA_KEY);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  function writeCache(data, src) {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    if (src) localStorage.setItem(SRC_KEY, JSON.stringify(src));
  }
  function readSrc() {
    try { return JSON.parse(localStorage.getItem(SRC_KEY) || "null"); } catch (e) { return null; }
  }
  function clearCache() {
    try {
      localStorage.removeItem(DATA_KEY); localStorage.removeItem(SRC_KEY);
      localStorage.removeItem("szw5_import_report_v1");
    } catch (e) {}
  }

  // 无论当前有没有数据，都要暴露这个口子：配置页的「换一份数据」靠它清缓存
  root.SZBoot = {
    DATA_KEY: DATA_KEY,
    clear: clearCache,
    src: readSrc,
    hasData: () => !!readCache()
  };

  /* ---------- 1/2/3. 已有数据 + 云端快照 ---------- */
  let cached = readCache();
  let cachedSrc = readSrc();

  // 从登录页“密码进入”：这次只认云端，旧的本地 Excel 缓存让位（否则会一直显示旧表）
  if (ENTRY === "cloud" && cachedSrc && cachedSrc.kind === "xlsx") {
    clearCache();
    cached = null;
    cachedSrc = null;
  }
  // 从登录页“选 Excel 进入”：先把暂存的文件取出来解析，成功后才显示看板
  if (ENTRY === "local") {
    importPendingFile();
    return;
  }

  // 用户刚导入的工作簿优先：否则刷新一下就被 data.js 盖回去，导入等于没做
  // 但只认「5 分钟内」的导入——再早的导入应该让位给云端快照，否则那份旧表格会永远挡着
  // 云端数据进不来。P5 起队伍页要用 raw（原始记录），老缓存没有 raw 时让 data.js 顶上
  const localImport = cachedSrc && cachedSrc.kind === "xlsx" && cachedSrc.local === true;
  const recentlyImported = cachedSrc && cachedSrc.kind === "xlsx" && isRecentImport(cachedSrc.at);
  if (cached && cached.people && (localImport || recentlyImported) && (cached.raw || !root.DATA)) {
    root.DATA = cached;
    return;
  }
  if (root.DATA) {
    // data.js 是真源，顺手把缓存对齐，之后断网/移走 data.js 也能用
    try { writeCache(root.DATA, { kind: "data.js", name: "data/build/data.js", at: new Date().toISOString().slice(0, 16).replace("T", " ") }); } catch (e) {}
    return;
  }

  const cloudAllowed = typeof fetch === "function" && location.protocol !== "file:";
  const staleCache = cached && cached.people ? cached : null;

  // 先把旧数据显示出来：即使云端没更新/没连上，页面也照常打开
  if (staleCache) root.DATA = staleCache;

  if (cloudAllowed) {
    const isCloud = cachedSrc && cachedSrc.kind === "cloud";
    if (!staleCache) { hydrateFromCloud(); return; }        // 第一次打开：拉云端，失败才给引导页
    if (!localImport && (!isCloud || !isFresh(cachedSrc))) refreshFromCloud(); // 已有数据：后台对一次云端
    return;
  }
  if (staleCache) return;

  renderGuide("");

  /* ---------- 云端快照（AirScript → Cloudflare KV） ---------- */

  function isFresh(src) {
    const t = Date.parse((src && src.fetchedAt) || "");
    return t > 0 && Date.now() - t < CLOUD_TTL;
  }

  /** 云端快照的文档名；窗口标题可能带「- WPS表格」，产品名一律不算 */
  function cloudDocName(d) {
    let s = String(d || "").trim();
    s = s.replace(/\s*[-–—|]\s*(WPS表格|WPS文字|WPS演示|WPS|金山文档|金山办公|Kdocs)\s*$/i, "");
    s = s.replace(/^(WPS表格|WPS文字|WPS演示|WPS|金山文档|金山办公|Kdocs)\s*[-–—|]\s*/i, "");
    s = s.replace(/\.(xlsx|xls|dbt|docx|doc)$/i, "");
    if (/^(wps表格|wps文字|wps演示|wps|金山文档|kdocs|金山办公)$/i.test(s)) return "深圳飞行五分部台账";
    return s || "深圳飞行五分部台账";
  }

  /** 导入缓存里的 at 形如 "2026-12-03 12:24"：只认最近 5 分钟的导入 */
  function isRecentImport(at) {
    const m = String(at || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return false;
    const t = Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":00");
    return t > 0 && Date.now() - t < CLOUD_TTL;
  }

  /** 首页没有数据：必须等云端结果，成功就写成缓存并重开看板 */
  function hydrateFromCloud() {
    showBooting();
    fetchLedger().then(function (payload) {
      if (!payload) { renderGuide(""); return; } // 服务端没配置数据源（404）
      const data = compile(payload);
      writeCache(data, {
        kind: "cloud", name: cloudDocName(payload.doc),
        fetchedAt: new Date().toISOString(),
        at: payload.at || "", runId: payload.runId || ""
      });
      location.reload();
    }).catch(function (err) {
      renderGuide("云端台账没取到（" + errText(err) + "）。请回登录页重新选择进入方式。");
    });
  }

  /** 已有缓存：静默对一次云端，只有内容真的变了才刷新页面 */
  function refreshFromCloud() {
    fetchLedger().then(function (payload) {
      if (!payload) return;
      const data = compile(payload);
      const changed = !cachedSrc || !cachedSrc.at || cachedSrc.at !== (payload.at || "");
      writeCache(data, {
        kind: "cloud", name: cloudDocName(payload.doc),
        fetchedAt: new Date().toISOString(),
        at: payload.at || "", runId: payload.runId || ""
      });
      if (changed) location.reload();
    }).catch(function (err) {
      if (root.console && console.warn) console.warn("云端台账暂不可用，继续用缓存：", errText(err));
    });
  }

  function fetchLedger() {
    return fetch("/api/ledger", { credentials: "same-origin", cache: "no-store" }).then(function (r) {
      if (r.status === 404) return null; // 没配置云端数据源
      if (r.status === 401) return null; // 本地 Excel 模式：云端锁着，不打扰
      if (r.status === 503) {
        // 绑了 KV 但还没建 / 没配令牌：当作“没配置”，安静回落，不吓用户
        return r.json().then(function (body) {
          if (body && (body.error === "kv_not_bound" || body.error === "ingest_token_not_set")) return null;
          throw new Error("HTTP " + r.status);
        }, function () { return null; });
      }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /* ---------- 登录页“选 Excel 进入”：从 IndexedDB 取回暂存文件 ---------- */
  function pendingDb(onOk, onErr) {
    if (typeof indexedDB === "undefined") { onErr(); return; }
    let req;
    try { req = indexedDB.open("szx-pending", 1); } catch (e) { onErr(); return; }
    req.onupgradeneeded = function () { req.result.createObjectStore("files"); };
    req.onerror = function () { onErr(); };
    req.onsuccess = function () { onOk(req.result); };
  }

  function clearPending(db) {
    try {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete("pending");
      tx.oncomplete = function () { try { db.close(); } catch (e) {} };
    } catch (e) {}
  }

  function minuteStamp() {
    return new Date().toISOString().slice(0, 16).replace("T", " ");
  }

  function importPendingFile() {
    showBooting("正在读取你选择的 Excel…", "文件只在这台电脑解析，不会上传");
    pendingDb(function (db) {
      let got;
      try {
        const tx = db.transaction("files", "readonly");
        got = tx.objectStore("files").get("pending");
      } catch (e) {
        renderGuide("浏览器不允许读取暂存文件，请回到登录页重新选择。");
        return;
      }
      got.onerror = function () { renderGuide("读取暂存文件失败，请回到登录页重新选择。"); };
      got.onsuccess = function () {
        const f = got.result;
        if (!f) {
          try { db.close(); } catch (e) {}
          renderGuide("没有拿到你选择的文件，请回到登录页重新选择 Excel。");
          return;
        }
        applyLocalFile(f, db);
      };
    }, function () {
      renderGuide("这个浏览器不支持暂存文件，请回到登录页重新选择。");
    });
  }

  function applyLocalFile(f, db) {
    showBooting("正在解析 " + f.name + " …", "校验表名与列名，算出阶段、缺口和预警");
    const missing = [];
    if (!root.SZXlsx) missing.push("xlsx.js");
    if (!root.SZIngest) missing.push("ingest.js");
    if (!root.SZEngine) missing.push("engine.js");
    if (missing.length) {
      renderGuide("页面没加载到 " + missing.join("、") + "，先刷新一次再试。");
      return;
    }
    root.SZXlsx.readSheets(f).then(function (sheets) {
      const res = root.SZIngest.run(sheets.list);
      if (!res.ok) throw new Error("「" + REQUIRED + "」里没有解析出人员，确认表头在第一行、姓名列有值");
      const data = root.SZEngine.computeEngine(res.tables);
      if (!data.people || !data.people.length) throw new Error("没有解析出人员");
      writeCache(data, { kind: "xlsx", local: true, name: f.name, at: minuteStamp() });
      try { localStorage.setItem(REPORT_KEY, JSON.stringify(root.SZIngest.report(res, { file: f.name }))); } catch (e) {}
      clearPending(db);
      location.replace("/"); // 去掉 ?entry=local，之后按普通页面打开
    }).catch(function (err) {
      renderGuide("这份 Excel 没读成功：" + errText(err) + "。请回到登录页重新选择，或确认它是多维表格导出的整份工作簿。");
    });
  }

  function compile(payload) {    if (!payload || !Array.isArray(payload.sheets) || !payload.sheets.length) throw new Error("快照为空");
    if (!root.SZIngest || !root.SZEngine) throw new Error("页面缺少解析脚本");
    const res = root.SZIngest.run(payload.sheets);
    if (!res.ok) throw new Error("快照没解析出人员");
    const data = root.SZEngine.computeEngine(res.tables);
    if (!data.people || !data.people.length) throw new Error("快照里没有人员");
    return data;
  }

  function errText(err) { return err && err.message ? err.message : String(err); }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function showBooting(title, sub) {
    const h = title || "正在从云端获取台账…";
    const s = sub || "WPS 多维表格 · 云端快照";
    document.title = h + " · 飞行员资质台账";
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f7fa;' +
      'font:14px/1.7 \'PingFang SC\',\'Microsoft YaHei\',system-ui,sans-serif;color:#0f1f2e">' +
      '<div style="text-align:center"><div style="font-size:12px;letter-spacing:.14em;color:#0b5cab;font-weight:700">' +
      'PILOT QUAL · LEDGER</div><div style="font-size:20px;font-weight:800;margin:8px 0 4px">' + escapeHtml(h) + "</div>" +
      '<div style="color:#5b6f82;font-size:13px">' + escapeHtml(s) + "</div></div></div>";
  }

  /** 线上取不到数据时的兜底：说明原因 + 回登录页，不再出现 Excel 导入界面 */
  function renderAuthFallback(warn) {
    const msg = String(warn || "").trim() ||
      "云端台账还没有取到：可能还没推送过数据，或者这次登录没有生效。回到登录页重新选择进入方式即可。";
    document.title = "没有取到台账 · 飞行员资质台账";
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px 20px;' +
      'background:radial-gradient(1200px 600px at 20% -10%,#e8f2fb,transparent),#f4f7fa;' +
      'font:14px/1.7 \'PingFang SC\',\'Microsoft YaHei\',system-ui,sans-serif;color:#0f1f2e">' +
      '<div style="width:100%;max-width:480px;background:#fff;border:1px solid #e5ebf2;border-radius:18px;' +
      'box-shadow:0 30px 70px -50px rgba(9,26,42,.55);padding:30px 32px 26px;text-align:center">' +
      '<div style="font-size:12px;letter-spacing:.14em;color:#0b5cab;font-weight:700">PILOT QUAL · LEDGER</div>' +
      '<div style="font-size:22px;font-weight:800;margin:8px 0 6px">没有取到台账</div>' +
      '<div style="color:#5b6f82;font-size:13px;line-height:1.8">' + escapeHtml(msg) + "</div>" +
      '<a href="/?logout=1" style="display:inline-block;margin-top:22px;background:#0b5cab;color:#fff;' +
      'text-decoration:none;font-weight:600;font-size:14px;padding:10px 22px;border-radius:9px">回到登录页</a>' +
      "</div></div>";
  }

  /* ---------- 4. 引导页（仅本地 file:// 使用） ---------- */
  function renderGuide(warn) {
    if (location.protocol !== "file:") { renderAuthFallback(warn); return; }
    const css = `
  .boot-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px 20px;
    background:radial-gradient(1200px 600px at 20% -10%,#e8f2fb,transparent),#f4f7fa;
    font:14px/1.7 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#0f1f2e}
  .boot-card{width:100%;max-width:660px;background:#fff;border:1px solid #e5ebf2;border-radius:18px;
    box-shadow:0 30px 70px -50px rgba(9,26,42,.55);padding:30px 32px 26px}
  .boot-kicker{font-size:12px;letter-spacing:.14em;color:#0b5cab;font-weight:700;text-transform:uppercase}
  .boot-h1{font-size:22px;font-weight:800;margin:6px 0 4px;letter-spacing:-.01em}
  .boot-sub{color:#5b6f82;font-size:13.5px}
  .boot-drop{margin:20px 0 14px;border:1.5px dashed #b9cde2;border-radius:14px;background:#fbfdff;
    padding:26px 18px;text-align:center;cursor:pointer;transition:.15s}
  .boot-drop:hover,.boot-drop.over{border-color:#0b5cab;background:#f2f8ff}
  .boot-drop b{display:block;font-size:15px;margin-bottom:4px}
  .boot-drop span{color:#5b6f82;font-size:12.5px}
  .boot-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .boot-btn{border:1px solid #d5e2ef;background:#fff;color:#0b5cab;font:inherit;font-size:13px;font-weight:600;
    padding:8px 14px;border-radius:9px;cursor:pointer}
  .boot-btn:hover{background:#f2f8ff;border-color:#9cc0e2}
  .boot-btn.primary{background:#0b5cab;border-color:#0b5cab;color:#fff}
  .boot-btn.primary:hover{background:#0a529b}
  .boot-state{margin-top:12px;font-size:12.5px;color:#5b6f82;min-height:20px}
  .boot-state.err{color:#c0392b}
  .boot-state.ok{color:#1b7a49}
  .boot-note{margin-top:18px;padding-top:14px;border-top:1px solid #eef2f7;color:#7b8ea1;font-size:12px;line-height:1.8}
  .boot-note code{background:#f2f6fa;border-radius:4px;padding:1px 5px;font-size:11.5px}
  .boot-pick{display:none}
  .boot-warn{margin:14px 0 0; padding:10px 12px; border-radius:9px; background:#fdeceb; border:1px solid #f3c9c5;
    color:#a32b23; font-size:12.5px; line-height:1.7}
  `;

  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const _miss = [];
  if (!root.SZEngine) _miss.push("assets/engine.js");
  if (!root.SZXlsx) _miss.push("assets/xlsx.js");
  const _warn = _miss.length
    ? '<div class="boot-warn">页面没加载到 ' + _miss.join("、") + '，导入会失败。先刷新一次；如果还是这样，说明部署里缺了这几个文件。</div>'
    : "";

  document.title = "载入数据 · 飞行员资质台账";
  document.body.innerHTML = `
    <div class="boot-wrap"><div class="boot-card">
      <div class="boot-kicker">PILOT QUAL · LEDGER</div>
      <div class="boot-h1">飞行员资质台账</div>
      <div class="boot-sub">把资质表载入浏览器，就能看到阶段、缺口和到期预警。解析与计算都在本机完成，文件不会上传。</div>
      ${_warn}${warn ? '<div class="boot-warn">' + escapeHtml(warn) + "</div>" : ""}

      <div class="boot-drop" id="bootDrop">
        <b>把整份台账工作簿拖到这里，或点击选择</b>
        <span>.xlsx · 从多维表格导出全部工作表（48 张），拖进来立刻校验、算出阶段/缺口/预警</span>
      </div>
      <div class="boot-row">
        <button class="boot-btn primary" id="bootPickXlsx">选择 Excel</button>
        <button class="boot-btn" id="bootPickJs">选择 data.js</button>
      </div>
      <div class="boot-state" id="bootState"></div>

      <div class="boot-note">
        只发网页、不发数据：仓库里的 <code>data/</code> 从不入库，线上只有 html/css/js。
        <code>data.js</code> 是本地跑 <code>tools/更新台账.ps1</code> 生成的成品，选中它同样不会联网。<br>
        计算规则与 <code>tools/gen.js</code> 共用 <code>assets/engine.js</code>，线上线下一套逻辑。<br>
        <span style="opacity:.65">build ${BUILD}</span>
      </div>

      <input type="file" class="boot-pick" id="bootFileXlsx" accept=".xlsx,.csv">
      <input type="file" class="boot-pick" id="bootFileJs" accept=".js,.json,.txt">
    </div></div>`;

  const $ = (s) => document.querySelector(s);
  const state = (msg, cls) => { const n = $("#bootState"); n.textContent = msg || ""; n.className = "boot-state" + (cls ? " " + cls : ""); };

  const REPORT_KEY = "szw5_import_report_v1";
  function packReport(res, file) {
    return root.SZIngest.report(res, { file: file });
  }

  async function applyXlsx(file) {
    state("正在解析 " + file.name + " …");
    try {
      const miss = [];
      if (!root.SZXlsx) miss.push("assets/xlsx.js");
      if (!root.SZEngine) miss.push("assets/engine.js");
      if (miss.length) {
        state("页面没加载到计算脚本（" + miss.join("、") + "）。先刷新一次；如果仍然这样，说明部署里少了 web/assets 目录，或者路径大小写不对。", "err");
        return;
      }
      if (/\.csv$/i.test(file.name)) {
        state("CSV 只有一张表，算不出阶段和内控线。请选择从多维表格导出的整份 .xlsx 工作簿，或先在本机跑一遍 tools/更新台账.ps1。", "err");
        return;
      }
      const sheets = await root.SZXlsx.readSheets(file);
      let tables, how, report = null;
      if (root.SZIngest) {
        state("正在校验 " + sheets.list.length + " 张表 …");
        const res = root.SZIngest.run(sheets.list);
        if (!res.ok) {
          state("表格读到了，但「人员基础信息」没有解析出人员。检查一下表头是否在第一行、姓名列有没有值。", "err");
          return;
        }
        tables = res.tables;
        report = res;
        how = sheets.list.length + " 张表 / " + res.stats.people + " 人 / " + res.stats.issues + " 条数据问题";
      } else if (sheets.data[REQUIRED]) {
        tables = sheets.data;
        how = "多表 " + sheets.list.length + " 张";
      } else {
        state("这份表里没有「" + REQUIRED + "」工作表。" +
          "读到的表是：" + sheets.list.join("、") + "。" +
          "请导出整个多维表格的全部工作表（不要只导一张），并确认第一行是表头。", "err");
        return;
      }
      state("解析完成（" + how + "），正在计算 …");
      const data = root.SZEngine.computeEngine(tables);
      if (!data.people || !data.people.length) {
        state("表读到了，但没解析出人员。检查一下表头是否在第一行、姓名列有没有值。", "err");
        return;
      }
      writeCache(data, { kind: "xlsx", name: file.name, at: new Date().toISOString().slice(0, 16).replace("T", " ") });
      if (report) { try { localStorage.setItem(REPORT_KEY, JSON.stringify(packReport(report, file.name))); } catch (e) {} }
      state("已算出 " + data.people.length + " 人、" + data.alertsAll.length + " 条预警，正在打开看板 …", "ok");
      setTimeout(() => location.reload(), 320);
    } catch (e) {
      state("解析失败：" + (e && e.message ? e.message : e), "err");
    }
  }

  async function applyDataJs(file) {
    state("正在读取 " + file.name + " …");
    try {
      const text = await file.text();
      const body = text.trim().replace(/^window\.DATA\s*=\s*/, "").replace(/;\s*$/, "");
      const data = JSON.parse(body);
      if (!data.people || !data.people.length) throw new Error("这个文件里没有 people 数据");
      writeCache(data, { kind: "data.js", name: file.name, at: new Date().toISOString().slice(0, 16).replace("T", " ") });
      state("已载入 " + data.people.length + " 人，正在打开看板 …", "ok");
      setTimeout(() => location.reload(), 300);
    } catch (e) {
      state("读取失败：" + (e && e.message ? e.message : e) + "（应当是本机生成的 data.js）", "err");
    }
  }

  const drop = $("#bootDrop");
  const fx = $("#bootFileXlsx");
  const fj = $("#bootFileJs");

  drop.onclick = () => fx.click();
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => {
    e.preventDefault(); drop.classList.remove("over");
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (/\.js$/i.test(f.name)) applyDataJs(f); else applyXlsx(f);
  };
  $("#bootPickXlsx").onclick = () => fx.click();
  $("#bootPickJs").onclick = () => fj.click();
  fx.onchange = () => { if (fx.files[0]) applyXlsx(fx.files[0]); };
  fj.onchange = () => { if (fj.files[0]) applyDataJs(fj.files[0]); };
  }

})(typeof globalThis !== "undefined" ? globalThis : this);
