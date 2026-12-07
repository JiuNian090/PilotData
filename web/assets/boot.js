/* 启动引导：决定看板的数据从哪来。
   四种来源，优先级从高到低：
     1. localStorage 里"用户亲手导入的 xlsx" —— 刚拖进来的工作簿优先，否则刷新后又变回 data.js
     2. window.DATA —— 页面同级 ../data/build/data.js 存在时（本地开发用）
     3. 云端快照 —— /api/ledger（WPS 多维表格经 AirScript 推送到 Cloudflare KV）；1 小时内直接用缓存
     4. localStorage 旧缓存 —— 上一次算出来的结果
   都没有则渲染引导页，让用户拖一份表格进来就地计算。
   除 /api/ledger 外不发起任何网络请求；导入的文件不会上传。 */
(function (root) {
  "use strict";

  const DATA_KEY = "szw5_data_v1";
  const SRC_KEY = "szw5_data_src_v1";
  const REPORT_KEY = "szw5_import_report_v1";
  const REQUIRED = "人员基础信息";
  const CLOUD_TTL = 60 * 60 * 1000;
  const AUTO_SYNC_MS = 60 * 60 * 1000;
  /* 手动导入的 xlsx 与云端抢优先级时仍按 5 分钟算，不随数据源刷新频率放宽 */
  const RECENT_IMPORT_MS = 5 * 60 * 1000;
  const SYNCED_KEY = "szw5_synced_at";
  /* 登录页带来的进入方式：cloud=密码进入（只认云端）、local=选 Excel 进入（只认本地文件） */
  const ENTRY = (function () {
    try { return new URLSearchParams(location.search).get("entry") || ""; } catch (e) { return ""; }
  })();
  const cloudAllowed = typeof fetch === "function" && location.protocol !== "file:";

  function readCache() {
    try {
      const s = localStorage.getItem(DATA_KEY);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  /* 本机缓存不存身份/联系方式列：与 worker/ledger-api.js 的 SENSITIVE_COL 是同一套口径，
     改一边要改另一边（tools/test_cache_sensitive.mjs 会比对两处的正则）。
     只剔表头命中列名的整列，表头与每行同步删，列序不变；引擎不依赖这些列（对拍见 test_parity）。 */
  const SENSITIVE_COL = /身份证|证件号|手机号|电话|现住址|联系方式|微信号?|QQ|邮箱|银行卡|工资|薪酬|家庭住址|紧急联系人/i;

  function stripSensitive(tables) {
    const src = tables && typeof tables === "object" ? tables : {};
    const out = {};
    let removed = 0;
    Object.keys(src).forEach(function (name) {
      const rows = src[name];
      if (!Array.isArray(rows) || !rows.length) { out[name] = rows; return; }
      const head = Array.isArray(rows[0]) ? rows[0] : [];
      const drop = head
        .map(function (h, i) { return SENSITIVE_COL.test(String(h)) ? i : -1; })
        .filter(function (i) { return i >= 0; });
      if (!drop.length) { out[name] = rows; return; }
      removed += drop.length;
      out[name] = rows.map(function (row) {
        return Array.isArray(row)
          ? row.filter(function (_, i) { return drop.indexOf(i) < 0; })
          : row;
      });
    });
    return { tables: out, removed: removed };
  }

  function cachePayload(data) {
    const payload = Object.assign({}, data);
    let removed = 0;
    if (data && data.tables) {
      const s = stripSensitive(data.tables);
      payload.tables = s.tables;
      removed += s.removed;
    }
    // raw 是「原文抽样」表，同样会带身份列；实测 data.js 的 raw 里人员表就含身份证号
    if (data && data.raw) {
      const r = stripSensitive(data.raw);
      payload.raw = r.tables;
      removed += r.removed;
    }
    if (removed) payload.meta = Object.assign({}, data.meta, { cacheRedacted: removed });
    return payload;
  }

  function writeCache(data, src) {
    localStorage.setItem(DATA_KEY, JSON.stringify(cachePayload(data)));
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
  /* 退出登录要一起清掉：本机台账缓存、同步标记、离线页面缓存。
     共用机上“A 退出后 B 断网还能看到健康/谈心/重点管控”的漏洞，
     根因就是注销只清了 cookie，缓存还在，boot 照样渲染。 */
  function purgeLocal() {
    clearCache();
    try { sessionStorage.removeItem(SYNCED_KEY); } catch (e) {}
    // 名单缓存与角色也要清：共用机上 A 退出后 B 不能继承管理员身份或看到残留名单
    try { if (root.SZFocusData && root.SZFocusData.clearLocal) root.SZFocusData.clearLocal(); } catch (e) {}
    try { if (root.SZSession && root.SZSession.clear) root.SZSession.clear(); } catch (e) {}
  }
  function purgeCaches() {
    if (!root.caches || !root.caches.keys) return Promise.resolve();
    return root.caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return root.caches.delete(k); }));
    }).catch(function () {});
  }
  /* 用 data.js 里留存的原始表重算看板：meta.today 是构建日，
     不重算的话“数据截至”和阶段/缺口/预警会永远钉在构建那天。
     原始数据截止日（meta.asOf）单独保留，只用于界面显示。 */
  /* data.js 里留的是 ingest 输出的 tables（对象：表名 → 行数组），engine 吃的就是这份；
     不要再喂给 SZIngest.run（它要的是 wb.list 数组），否则会静默失败、快照日期继续冻着 */
  function rebaseData(data) {
    if (!data || !data.tables) return data;
    if (!root.SZEngine) return data;
    let fresh;
    try { fresh = root.SZEngine.computeEngine(data.tables); } catch (e) { return data; }
    if (!fresh || !fresh.people || !fresh.people.length) return data;
    if (data.raw) fresh.raw = data.raw;
    if (root.SZRaw) {
      try {
        const picked = root.SZRaw.pick(data.tables);
        if (picked && Object.keys(picked).length) fresh.raw = picked;
      } catch (e) {}
    }
    fresh.tables = data.tables;
    fresh.meta = fresh.meta || {};
    fresh.meta.asOf = (data.meta && (data.meta.asOf || data.meta.today)) || fresh.meta.today;
    if (data.meta && data.meta.source) fresh.meta.source = data.meta.source;
    return fresh;
  }

  /* 启动自检：index.html 的脚本只靠书写顺序，缺一个（文件丢了、路径写错、缓存只拿到一半）
     页面就只剩白屏，控制台报的是 .LEVEL / .qs 这类看不懂的错。这里只查“在不在”，
     把缺的模块和对应文件直接写给人看；模块内部是否可用仍由各视图自己负责。 */
  const REQUIRED_MODULES = [
    ["SZUI", "ui.js"],
    ["SZEngine", "engine.js"],
    ["SZRules", "rules.js"],
    ["SZRuleCatalog", "rules-catalog.js"],
    ["SZClauseText", "clauses-lite.js"],
    ["SZClauseUtil", "clause-util.js"],
    ["SZLifecycle", "lifecycle.js"],
    ["SZCycle", "cycle.js"],
    ["SZDB", "db.js"],
    ["SZSchema", "schema.js"],
    ["SZRaw", "raw.js"],
    ["SZXlsx", "xlsx.js"],
    ["SZIdentity", "identity.js"],
    ["SZIngest", "ingest.js"],
    ["SZTrainingText", "training-lite.js"],
    ["SZTrainingKB", "training-kb.js"],
    ["SZTrainingUtil", "training-util.js"],
    ["SZAuditData", "audit-data.js"],
    ["SZAUDIT_KB", "audit-kb.js"],
    ["SZSession", "session.js"],
    ["SZFocusData", "focus-data.js"],
    ["SZAlerts", "views/alerts.js"],
    ["SZCockpit", "views/cockpit.js"],
    ["SZRoster", "views/roster.js"],
    ["SZChannel", "views/channel.js"],
    ["SZPromotion", "views/promotion.js"],
    ["SZPerson", "views/person.js"],
    ["SZMatrix", "views/matrix.js"],
    ["SZTeam", "views/team.js"],
    ["SZHealth", "views/health.js"],
    ["SZCredential", "views/credential.js"],
    ["SZQuality", "views/quality.js"],
    ["SZStageBoard", "views/stage-board.js"],
    ["SZLifecycleView", "views/lifecycle.js"],
    ["SZCycleView", "views/cycle.js"],
    ["SZTrainingView", "views/training.js"],
    ["SZEvents", "views/events.js"],
    ["SZDirectory", "views/directory.js"],
    ["SZAuditView", "views/audit.js"]
  ];

  function selfCheck() {
    const missing = [];
    REQUIRED_MODULES.forEach(function (m) {
      if (!root[m[0]]) missing.push({ id: m[0], file: m[1] });
    });
    return missing;
  }

  function reportMissing(missing) {
    try {
      const wrap = document.createElement("div");
      wrap.className = "boot-err";
      wrap.innerHTML = "<h2>页面没有加载完整</h2>" +
        "<p>有 " + missing.length + " 个脚本没出现在页面上，所以界面起不来。常见原因：文件缺失、路径写错、或缓存只拿到一半。</p>" +
        "<ul>" + missing.map(function (m) {
          return "<li><code>" + m.id + "</code> · " + m.file + "</li>";
        }).join("") + "</ul>" +
        "<p class=\"note\">先刷新一次；仍然这样，请核对 web/index.html 的脚本清单，以及 web/assets/ 下对应文件是否存在。</p>";
      document.body.innerHTML = "";
      document.body.appendChild(wrap);
    } catch (e) {}
  }

  // 无论当前有没有数据，都要暴露这个口子：配置页的「换一份数据」靠它清缓存
  root.SZBoot = {
    DATA_KEY: DATA_KEY,
    clear: clearCache,
    src: readSrc,
    hasData: () => !!readCache(),
    refresh: function () { return refreshCloudNow(); },
    // 启动自检：app2 在首屏渲染前调用；缺模块时给一张能看懂的卡片，而不是白屏
    selfCheck: selfCheck,
    reportMissing: reportMissing,
    // 退出登录：先清本机缓存与离线页面，再离开页面（app2 的退出按钮走这里）
    logout: function () { purgeLocal(); return purgeCaches(); },
    // 缓存脱敏口径（tools/test_cache_sensitive.mjs 用它验证：本机缓存与云端接口剔的是同一批列）
    sensitiveRe: SENSITIVE_COL,
    stripSensitive: stripSensitive,
    cachePayload: cachePayload
  };

  // 直接打开 /?logout=1（file:// 或未配密码门的部署，服务器不会下发登录页）：这里兜底清干净
  if (/[?&]logout=1(?:&|$)/.test(location.search)) {
    purgeLocal();
    purgeCaches();
  }

  /* 身份和名单尽早开始问：普通用户只拿精简名单；本机 Excel 模式直接视作管理员。
     真正的拦截在 worker：普通用户即使改前端也拿不到完整名单、改不了云端。 */
  if (root.SZSession && root.SZSession.ensure) root.SZSession.ensure();
  // 名单强制拉云端：本机缓存可能过期甚至是「空名单」，不强制的话会一直被旧缓存挡住
  if (root.SZFocusData && root.SZFocusData.ensure) root.SZFocusData.ensure(true);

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
    // data.js 是真源：先用里面留存的原始表按“今天”重算一遍，再对齐缓存
    root.DATA = rebaseData(root.DATA);
    try { writeCache(root.DATA, { kind: "data.js", name: "data/build/data.js", at: minuteStamp() }); } catch (e) {}
    return;
  }

  const staleCache = cached && cached.people ? cached : null;

  // 先把旧数据显示出来：即使云端没更新/没连上，页面也照常打开
  if (staleCache) root.DATA = rebaseData(staleCache);

  if (cloudAllowed) {
    const isCloud = cachedSrc && cachedSrc.kind === "cloud";
    if (!staleCache) { hydrateFromCloud(); return; }        // 第一次打开：拉云端，失败才给引导页
    if (!localImport && (!isCloud || !isFresh(cachedSrc))) refreshFromCloud(); // 已有数据：后台对一次云端
    startAutoSync();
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
    if (/^(wps表格|wps文字|wps演示|wps|金山文档|kdocs|金山办公)$/i.test(s)) return "多维表格台账";
    return s || "多维表格台账";
  }

  /** 导入缓存里的 at 形如 "2026-12-03 12:24"：只认最近 5 分钟的导入 */
  function isRecentImport(at) {
    const m = String(at || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return false;
    const t = Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":00");
    return t > 0 && Date.now() - t < RECENT_IMPORT_MS;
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

  /** 手动刷新：绕过 1 小时缓存，直接问一次云端；有变化就整页重开 */
  function refreshCloudNow() {
    if (!cloudAllowed || ENTRY === "local") return Promise.resolve({ ok: false, reason: "not-cloud" });
    return fetchLedger().then(function (payload) {
      if (!payload) return { ok: false, reason: "no-cloud" };
      const at = payload.at || "";
      if (cachedSrc && (cachedSrc.at || "") === at) {
        return { ok: true, changed: false, at: at };
      }
      const data = compile(payload);
      writeCache(data, {
        kind: "cloud", name: cloudDocName(payload.doc),
        fetchedAt: new Date().toISOString(),
        at: at, runId: payload.runId || ""
      });
      location.reload();
      return { ok: true, changed: true, at: at };
    }).catch(function (err) {
      return { ok: false, reason: errText(err) };
    });
  }

  /** 开着页面也能收到新数据：每 1 小时问一次 /api/ledger；切回前台若距上次检查不满 1 小时则跳过 */
  function startAutoSync() {
    if (!cloudAllowed || ENTRY === "local") return;
    if (!cached || !cached.people) return;
    if (cachedSrc && cachedSrc.kind !== "cloud") return;
    let checking = false;
    let lastCheckAt = Date.now();
    function check(force) {
      if (checking) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (!force && Date.now() - lastCheckAt < AUTO_SYNC_MS) return;
      lastCheckAt = Date.now();
      checking = true;
      fetchLedger().then(function (payload) {
        checking = false;
        if (!payload) return;
        const at = payload.at || "";
        if (cachedSrc && (cachedSrc.at || "") === at) return;
        const data = compile(payload);
        writeCache(data, {
          kind: "cloud", name: cloudDocName(payload.doc),
          fetchedAt: new Date().toISOString(),
          at: at, runId: payload.runId || ""
        });
        try { sessionStorage.setItem(SYNCED_KEY, at); } catch (e) {}
        location.reload();
      }, function () { checking = false; });
    }
    setInterval(function () { check(true); }, AUTO_SYNC_MS);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") check(false);
      });
    }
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
      // 部署形态提示：没有 KV 时后端只能按单实例近似限流、票据退化为短时效
      const kv = r.headers.get("X-Gate-KV");
      if (kv === "0" || kv === "1") root.__GATE_KV__ = kv === "1";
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
    const d = new Date(), z = function (x) { return String(x).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) +
      " " + z(d.getHours()) + ":" + z(d.getMinutes());
  }

  function importPendingFile() {
    showBooting("正在读取 Excel 文件…", "文件仅在本机解析，不上传");
    pendingDb(function (db) {
      let got;
      try {
        const tx = db.transaction("files", "readonly");
        got = tx.objectStore("files").get("pending");
      } catch (e) {
        renderGuide("浏览器无法读取暂存文件，请返回登录页重新选择。");
        return;
      }
      got.onerror = function () { renderGuide("读取暂存文件失败，请返回登录页重新选择。"); };
      got.onsuccess = function () {
        const f = got.result;
        if (!f) {
          try { db.close(); } catch (e) {}
          renderGuide("未获取到所选文件，请返回登录页重新选择。");
          return;
        }
        applyLocalFile(f, db);
      };
    }, function () {
      renderGuide("当前浏览器不支持暂存文件，请返回登录页重新选择。");
    });
  }

  function applyLocalFile(f, db) {
    showBooting("正在解析 " + f.name + "…", "校验表名与列名，计算阶段、缺口与预警");
    const missing = [];
    if (!root.SZXlsx) missing.push("xlsx.js");
    if (!root.SZIngest) missing.push("ingest.js");
    if (!root.SZEngine) missing.push("engine.js");
    if (missing.length) {
      renderGuide("页面未加载到 " + missing.join("、") + "，请刷新后重试。");
      return;
    }
    root.SZXlsx.readSheets(f).then(function (sheets) {
      const res = root.SZIngest.run(sheets.list);
      if (!res.ok) throw new Error("「" + REQUIRED + "」未解析出人员，请确认表头位于首行且姓名列有值");
      const data = root.SZEngine.computeEngine(res.tables);
      if (root.SZRaw) data.raw = root.SZRaw.pick(res.tables);
      if (data.meta) data.meta.asOf = data.meta.today;
      if (!data.people || !data.people.length) throw new Error("未解析出人员");
      writeCache(data, { kind: "xlsx", local: true, name: f.name, at: minuteStamp() });
      try { localStorage.setItem(REPORT_KEY, JSON.stringify(root.SZIngest.report(res, { file: f.name }))); } catch (e) {}
      clearPending(db);
      location.replace("/"); // 去掉 ?entry=local，之后按普通页面打开
    }).catch(function (err) {
      renderGuide("Excel 读取失败：" + errText(err) + "。请返回登录页重新选择，或确认文件为多维表格导出的整份工作簿。");
    });
  }

  function compile(payload) {    if (!payload || !Array.isArray(payload.sheets) || !payload.sheets.length) throw new Error("快照为空");
    if (!root.SZIngest || !root.SZEngine) throw new Error("页面缺少解析脚本");
    const res = root.SZIngest.run(payload.sheets);
    if (!res.ok) throw new Error("快照没解析出人员");
    const data = root.SZEngine.computeEngine(res.tables);
    if (root.SZRaw) data.raw = root.SZRaw.pick(res.tables);
    if (data.meta) data.meta.asOf = data.meta.today;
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
    const h = title || "正在获取云端数据…";
    const s = sub || "WPS 多维表格快照";
    document.title = h + " · 飞行技术台账";
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px 20px;background:#f4f7fa;' +
      'font:14px/1.7 \'PingFang SC\',\'Microsoft YaHei\',system-ui,sans-serif;color:#0f1f2e">' +
      '<div style="text-align:center"><div style="font-size:20px;font-weight:800;margin:0 0 6px">' + escapeHtml(h) + "</div>" +
      '<div style="color:#5b6f82;font-size:13px">' + escapeHtml(s) + "</div></div></div>";
  }

  /** 线上取不到数据时的兜底：说明原因 + 回登录页，不再出现 Excel 导入界面 */
  function renderAuthFallback(warn) {
    const msg = String(warn || "").trim() ||
      "未获取到云端数据：可能尚未推送，或本次登录未生效。请返回登录页重新选择进入方式。";
    document.title = "未获取到数据 · 飞行技术台账";
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px 20px;' +
      'background:radial-gradient(1200px 600px at 20% -10%,#e8f2fb,transparent),#f4f7fa;' +
      'font:14px/1.7 \'PingFang SC\',\'Microsoft YaHei\',system-ui,sans-serif;color:#0f1f2e">' +
      '<div style="width:100%;max-width:480px;background:#fff;border:1px solid #e5ebf2;border-radius:18px;' +
      'box-shadow:0 30px 70px -50px rgba(9,26,42,.55);padding:30px 32px 26px;text-align:center">' +
      '<div style="font-size:22px;font-weight:800;margin:0 0 8px">未获取到数据</div>' +
      '<div style="color:#5b6f82;font-size:13px;line-height:1.8">' + escapeHtml(msg) + "</div>" +
      '<a href="/?logout=1" style="display:inline-block;margin-top:22px;background:#0b5cab;color:#fff;' +
      'text-decoration:none;font-weight:600;font-size:14px;padding:10px 22px;border-radius:9px">返回登录页</a>' +
      "</div></div>";
  }


  /* ---------- 4. 本地 file://：导入入口由 app2.js 的遮罩负责 ---------- */
  function renderGuide(warn) {
    if (location.protocol === "file:") {
      // 本地开发：app2.js 会渲染“选择工作簿”的遮罩，这里只把原因写到控制台
      if (warn) console.warn("[boot] " + warn);
      return;
    }
    renderAuthFallback(warn);
  }

})(typeof globalThis !== "undefined" ? globalThis : this);
