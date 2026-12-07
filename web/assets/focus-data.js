/* 重点人员名单（机密，仅供管理员上传/修改）：
 * - 解析管理员上传的「精细化管控排班限制人员表」工作簿（4 个并排区块）
 * - 云端只存精简名单；普通用户 GET 拿到的只有 姓名/员工号/类别/级别
 * - 本机只缓存精简名单，不缓存任何“原因/措施/分部”文本（普通用户看不到）
 * 对外接口：SZFocusData.parseFile / pullCloud / pushCloud / clearCloud / load / save /
 *           clearLocal / ensure / items / zk / stats / CATS / KEY / VERSION
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SZFocusData = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var KEY = "sz_focus_roster_v1";
  var VERSION = 1;
  var API = "/api/focus";
  var CATS = ["作风类", "技术类", "三关", "健康类"];
  var CAT_ORDER = { "作风类": 0, "技术类": 1, "三关": 2, "健康类": 3 };
  var listeners = [];

  function s(v) { return v == null ? "" : String(v).replace(/\s+/g, " ").trim(); }
  function isFile() {
    try { return /^file:/i.test((root.location && root.location.protocol) || ""); } catch (e) { return false; }
  }
  function notify(detail) {
    listeners.slice().forEach(function (fn) { try { fn(detail); } catch (e) {} });
    try {
      if (typeof root.document !== "undefined" && root.document.dispatchEvent && typeof root.CustomEvent === "function") {
        root.document.dispatchEvent(new root.CustomEvent("szfocus:change", { detail: detail || {} }));
      }
    } catch (e) {}
  }

  /* ---------- 解析 ---------- */

  /* 表头行：哪一行同时出现「员工号」和「姓名/关注级别/健康证等级」 */
  function findHeaderRow(rows) {
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i] || [];
      var hasId = false, hasName = false;
      for (var j = 0; j < row.length; j++) {
        var t = s(row[j]);
        if (t === "员工号") hasId = true;
        if (t === "姓名" || t === "关注级别" || t === "健康证等级") hasName = true;
      }
      if (hasId && hasName) return i;
    }
    return -1;
  }

  /* 按「员工号」列把表头切成若干个并排区块 */
  function findBlocks(header) {
    var blocks = [];
    for (var j = 0; j < header.length; j++) {
      if (s(header[j]) !== "员工号") continue;
      var start = j > 0 && s(header[j - 1]) === "序号" ? j - 1 : j;
      var prev = blocks[blocks.length - 1];
      if (prev) prev.end = start - 1;
      blocks.push({ start: start, end: header.length - 1 });
    }
    return blocks;
  }

  function blockTitle(rows, headerRow, start, end) {
    for (var r = headerRow - 1; r >= 0 && r >= headerRow - 2; r--) {
      var row = rows[r] || [];
      var text = [];
      for (var j = start; j <= end && j < row.length; j++) text.push(s(row[j]));
      var t = text.filter(Boolean).join(" ");
      if (t) return t;
    }
    return "";
  }

  function blockCategory(title, header, start, end, levels) {
    var head = [];
    for (var j = start; j <= end; j++) head.push(s(header[j]));
    var all = title + " " + head.join(" ") + " " + levels.join(" ");
    if (/健康/.test(all)) return "健康类";
    if (/三关/.test(all)) return "三关";
    if (/技术/.test(all)) return "技术类";
    if (/作风/.test(all)) return "作风类";
    return "";
  }

  function colOf(header, start, end, names) {
    for (var j = start; j <= end; j++) {
      var t = s(header[j]);
      for (var k = 0; k < names.length; k++) if (t === names[k]) return j;
    }
    return -1;
  }

  /* 三关区块的台账原表把「姓名/分部」两列写反了（表头是 姓名/分部，数据是 分部/姓名）。
   * 搬迁不上改原表，这里按内容纠正：姓名格看起来像分部、分部格看起来像人名时互换。 */
  function looksDept(v) { return /分部|大队|中队|分队|机队|室$|部$/.test(v || ""); }
  function looksName(v) { return /^[\u4e00-\u9fa5]{2,5}$/.test(v || "") && !looksDept(v); }

  function parseSheets(sheets, fileName) {
    var list = (sheets && sheets.list) || (Array.isArray(sheets) ? sheets : []);
    if (!list.length) throw new Error("工作簿里没有工作表");
    // 优先找含「员工号」表头的那张表（名单工作簿通常只有一张）
    var sheet = null, headerRow = -1;
    for (var i = 0; i < list.length; i++) {
      var rows = (list[i] && list[i].rows) || [];
      var hr = findHeaderRow(rows);
      if (hr >= 0) { sheet = list[i]; headerRow = hr; break; }
    }
    if (!sheet) throw new Error("没找到「员工号」表头，确认上传的是重点人员名单工作簿");
    var rows = sheet.rows || [];
    var header = rows[headerRow] || [];
    var blocks = findBlocks(header);
    if (!blocks.length) throw new Error("列表头结构无法识别");

    var byId = Object.create(null);
    var order = [];
    var dup = 0, skipped = 0, total = 0, blockStats = [];

    blocks.forEach(function (b) {
      var iId = colOf(header, b.start, b.end, ["员工号"]);
      var iName = colOf(header, b.start, b.end, ["姓名"]);
      if (iId < 0 || iName < 0) return;
      var iDept = colOf(header, b.start, b.end, ["分部", "单位", "部门", "所属单位"]);
      var iLv = colOf(header, b.start, b.end, ["关注级别", "级别", "健康证等级", "关注程度"]);
      var title = blockTitle(rows, headerRow, b.start, b.end);

      var dataRows = [];
      for (var r = headerRow + 1; r < rows.length; r++) dataRows.push(rows[r] || []);
      var levels = [];
      dataRows.forEach(function (row) {
        var lv = iLv >= 0 ? s(row[iLv]) : "";
        if (lv) levels.push(lv);
      });
      var cat = blockCategory(title, header, b.start, b.end, levels);
      if (!cat) { if (title) skipped += 1; return; }

      var added = 0;
      dataRows.forEach(function (row) {
        var id = s(row[iId]).replace(/[^\dA-Za-z]/g, "");
        var name = s(row[iName]);
        if (/^(合计|小计|总计)$/.test(name) || /^(合计|小计|总计)$/.test(id)) return;
        if (/^(序号|员工号)$/.test(id)) return;
        if (!id && !name) return;
        total += 1;
        if (!id) { skipped += 1; return; }   // 没有员工号无法广播给审班匹配
        if (!/^\d{5,7}$/.test(id)) { skipped += 1; return; }
        var lv = iLv >= 0 ? s(row[iLv]) : "";
        var dept = iDept >= 0 ? s(row[iDept]) : "";
        var name2 = name;
        if (iName >= 0 && iDept >= 0 && name2 && dept && looksDept(name2) && looksName(dept)) {
          var tmp = name2; name2 = dept; dept = tmp;   // 三关区块 姓名/分部 列错位
        }
        if (!name2) name2 = name;
        var it = byId[id];
        if (!it) {
          it = byId[id] = { id: id, name: name2 || id, dept: dept, cats: [] };
          order.push(id);
        } else {
          dup += 1;
          if (!it.name && name2) it.name = name2;
          if (!it.dept && dept) it.dept = dept;
        }
        if (!it.name) it.name = name2;
        if (!lv) lv = "未定级";
        var exists = it.cats.some(function (c) { return c.k === cat && c.l === lv; });
        if (!exists) { it.cats.push({ k: cat, l: lv }); added += 1; }
      });
      blockStats.push({ cat: cat, title: title, rows: added });
    });

    var items = order.map(function (id) { return byId[id]; });
    items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "zh"); });
    var stats = statsOf(items);
    stats.duplicates = dup;
    stats.skipped = skipped;
    stats.blocks = blockStats;
    if (!items.length) throw new Error("没有解析到有效人员（检查表头与员工号列）");
    return {
      v: VERSION, at: new Date().toISOString(), source: String(fileName || "重点人员名单.xlsx").slice(0, 200),
      items: items, stats: stats
    };
  }

  function statsOf(items) {
    var cats = {};
    CATS.forEach(function (c) { cats[c] = 0; });
    var multi = 0;
    (items || []).forEach(function (it) {
      var ks = (it.cats || []).map(function (c) { return c.k; });
      ks.forEach(function (k) { if (cats[k] != null) cats[k] += 1; });
      if (ks.length > 1) multi += 1;
    });
    return { people: (items || []).length, cats: cats, multi: multi };
  }

  async function parseFile(file) {
    if (!root.SZXlsx) throw new Error("页面缺少 xlsx 解析脚本，请刷新后再试");
    if (!file) throw new Error("没有选择文件");
    if (file.size > 6 * 1024 * 1024) throw new Error("文件过大（超过 6MB）");
    var sheets = await root.SZXlsx.readSheets(file, { maxRows: 5000, sheetIndex: 0 });
    return parseSheets(sheets, file.name);
  }

  /* ---------- 本机缓存 ---------- */
  function load() {
    try {
      var raw = root.localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || d.v !== VERSION || !Array.isArray(d.items)) return null;
      return d;
    } catch (e) { return null; }
  }
  function save(store) {
    if (!store) return null;
    var slim = {
      v: VERSION, at: store.at || "", source: store.source || "",
      fetchedAt: store.fetchedAt || "", cloud: !!store.cloud, public: !!store.public,
      items: (store.items || []).map(function (it) {
        return { id: it.id, name: it.name, dept: it.dept || "", cats: (it.cats || []).map(function (c) { return { k: c.k, l: c.l }; }) };
      })
    };
    slim.stats = statsOf(slim.items);
    try { root.localStorage.setItem(KEY, JSON.stringify(slim)); } catch (e) { /* 空间不足时照常返回 */ }
    notify(slim);
    return slim;
  }
  function clearLocal() {
    try { root.localStorage.removeItem(KEY); } catch (e) {}
    notify(null);
  }
  function items() {
    var d = load();
    return (d && Array.isArray(d.items)) ? d.items : [];
  }
  function stats() {
    var d = load();
    return (d && d.stats) || statsOf(items());
  }
  function latestAt() { var d = load(); return (d && d.at) || ""; }

  /** 给审班匹配用：按 员工号 / 姓名 找名单条目 */
  function zk(idOrName) {
    var q = s(idOrName);
    if (!q) return null;
    var list = items();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === q) return list[i];
    for (var k = 0; k < list.length; k++) if (list[k].name === q) return list[k];
    return null;
  }

  /* ---------- 云端 ---------- */
  var lastError = "";

  function httpErr(status, j) {
    if (status === 401) return "登录已失效，请重新登录";
    if (status === 403) return "当前不是管理员会话，请用管理员密码重新登录";
    if (status === 503) return "云端 KV 未绑定，请检查 Pages 的 KV 绑定";
    if (status === 404) return "云端还没有名单";
    return (j && (j.message || j.error)) || ("云端返回 " + status);
  }

  async function pullCloud(silent) {
    lastError = "";
    if (typeof fetch !== "function" || isFile()) { lastError = "local"; return null; }
    try {
      // 加时间戳：绕开浏览器/CDN 可能存在的旧响应
      var r = await fetch(API + "?_=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      var d = null;
      try { d = await r.json(); } catch (e) { d = null; }
      if (!r.ok) {
        lastError = httpErr(r.status, d);
        if (!silent) throw new Error(lastError);
        return null;
      }
      if (!d || !Array.isArray(d.items)) { lastError = "bad_payload"; return null; }
      if (!d.items.length) {
        // 云端还没有名单（或管理员刚清空）：本机绝不能留下「空名单」缓存，
        // 否则 ensure() 会一直用这份空缓存，之后再上传也刷不出来。
        clearLocal();
        lastError = "empty";
        return null;
      }
      var store = {
        v: VERSION, at: d.at || "", source: d.source || "", fetchedAt: new Date().toISOString(),
        cloud: true, public: true,
        items: d.items.map(function (it) {
          return { id: s(it.id), name: s(it.name), dept: "", cats: (it.cats || []).map(function (c) { return { k: s(c.k), l: s(c.l) }; }) };
        })
      };
      save(store);
      return store;
    } catch (e) {
      lastError = lastError || (e && e.message ? e.message : "云端读取失败");
      if (!silent) throw e;
      return null;
    }
  }

  async function pushCloud(store) {
    if (typeof fetch !== "function") throw new Error("当前环境不支持云端同步");
    if (!store || !store.items || !store.items.length) throw new Error("名单为空");
    var body = {
      v: VERSION, source: store.source || "",
      items: store.items.map(function (it) {
        return {
          id: it.id, name: it.name, dept: it.dept || "",
          cats: (it.cats || []).map(function (c) { return { k: c.k, l: c.l }; })
        };
      })
    };
    var r = await fetch(API, {
      method: "PUT", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    var j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) {
      if (r.status === 403) throw new Error("需要管理员密码才能更新名单");
      throw new Error(j.message || j.error || ("云端返回 " + r.status));
    }
    store.at = j.at || new Date().toISOString();
    store.cloud = true;
    return save(store);
  }

  async function clearCloud() {
    if (typeof fetch !== "function") throw new Error("当前环境不支持云端同步");
    var r = await fetch(API, { method: "DELETE", credentials: "same-origin" });
    var j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) {
      if (r.status === 403) throw new Error("需要管理员密码才能清除名单");
      throw new Error(j.error || ("云端返回 " + r.status));
    }
    clearLocal();
  }

  /** 启动/进入数据页时准备名单：本机没有或为空就拉云端；force=true 强制拉 */
  async function ensure(force) {
    var cur = load();
    var usable = !!(cur && Array.isArray(cur.items) && cur.items.length);
    if (!force && usable) return cur;
    var got = await pullCloud(true);
    return got || (usable ? cur : null);
  }

  function pullError() { return lastError; }

  function onChange(fn) { if (typeof fn === "function") listeners.push(fn); }

  var api = {
    KEY: KEY, VERSION: VERSION, CATS: CATS,
    parseFile: parseFile, parseSheets: parseSheets, statsOf: statsOf,
    load: load, save: save, clearLocal: clearLocal, items: items, stats: stats, latestAt: latestAt, zk: zk,
    pullCloud: pullCloud, pushCloud: pushCloud, clearCloud: clearCloud, ensure: ensure, pullError: pullError, onChange: onChange
  };
  return api;
});
