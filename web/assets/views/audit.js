/* 审班提示页：只读信息提示。不执行审批、不记录结论、不跟踪审班状态。
   数据来自本机导入的飞行任务表（SZAuditData），与人员台账分开存储。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const S = root.SZAuditData;

  const TIME_ROWS = [
    ["16:10", "GOC 转发次日天气要求", "一级值班干部"],
    ["16:30", "发布实力要求（无特殊则发“无要求”）", "一级"],
    ["18:00", "运行室交预排任务表", "运行室"],
    ["18:10", "完成审班、发布风险提示", "一级"],
    ["18:40", "按分工调整机组", "二级"],
    ["19:00", "完成审班（南航智飞提交，制度要求）", "三级"]
  ];

  /* 关注类别色：只标识“哪一类关注”，不表示风险高低；风险仍由红/橙/黄承担。
     依据 4.1 与上传名单口径：三新（新机长/新高阶/新改装）、技术、作风、三关（关注/关爱/关心）、健康。
     综治、安全两类名单里已不存在，不再保留标签，避免图例出现永远为 0 的死类别。 */
  const CATS = {
    sanxin: { key: "sanxin", label: "三新类", color: "#7F56D9", bg: "#F4F3FF", bd: "#D9D6FE" },
    jishu: { key: "jishu", label: "技术类", color: "#EAAA08", bg: "#FEFBE8", bd: "#FDE272" },
    zuofeng: { key: "zuofeng", label: "作风类", color: "#D92D20", bg: "#FEF3F2", bd: "#FECDCA" },
    sanguan: { key: "sanguan", label: "三关类", color: "#DD2590", bg: "#FDF2FA", bd: "#FCCEEE" },
    jiankang: { key: "jiankang", label: "健康类", color: "#0E9384", bg: "#EFFBF8", bd: "#C3EBE3" },
    other: { key: "other", label: "未分类", color: "#667085", bg: "#F2F4F7", bd: "#E4E7EC" }
  };
  const CAT_ORDER = ["sanxin", "jishu", "zuofeng", "sanguan", "jiankang", "other"];
  const FILTER_KEY = "sz_audit_filter_v1";
  function readFilter() {
    try { return JSON.parse(localStorage.getItem(FILTER_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveFilter(page) {
    try { localStorage.setItem(FILTER_KEY, JSON.stringify({ f: page.__filter || "note", cat: page.__cat || "" })); } catch (e) {}
  }
  function catSub(kind, s) {
    if (kind === "sanxin") {
      if (s.indexOf("新高阶") >= 0) return "新高阶";
      if (s.indexOf("新改装") >= 0) return "新改装";
      if (s.indexOf("新机长") >= 0 || s.indexOf("首聘") >= 0) return "新机长";
    }
    if (kind === "sanguan") {
      if (s.indexOf("关爱") >= 0) return "关爱";
      if (s.indexOf("关心") >= 0) return "关心";
      if (s.indexOf("关注") >= 0) return "关注";
    }
    return "";
  }
  function catOf(c) {
    const raw = String((c && c.zk && c.zk.cat) || "");
    const reason = String((c && c.zk && c.zk.reason) || "");
    const all = raw + " " + reason;
    let key = "other";
    /* 4.1 的更具体类别优先：新机长/新高阶/新改装 → 三新；关爱/关心/三关 → 三关。 */
    if (raw.indexOf("三新") >= 0 || /新机长|新高阶|新改装/.test(all)) key = "sanxin";
    else if (raw.indexOf("三关") >= 0 || /关爱|关心|关注人员/.test(all)) key = "sanguan";
    else if (raw.indexOf("作风") >= 0) key = "zuofeng";
    else if (raw.indexOf("技术") >= 0) key = "jishu";
    else if (raw.indexOf("健康") >= 0) key = "jiankang";
    const d = CATS[key], sub = catSub(key, all);
    return { key: key, label: sub ? d.label.replace(/类$/, "") + "·" + sub : d.label, color: d.color, bg: d.bg, bd: d.bd, raw: raw, reason: reason };
  }
  function catChip(c) {
    const d = catOf(c);
    return '<span class="au-cat c-' + d.key + '" title="关注类别：' + U.esc(d.raw || "未填写") + (d.reason ? "；具体原因：" + U.esc(d.reason) : "") + '"><i></i>' + d.label + "</span>";
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function toMin(t) { const p = String(t).split(":"); return (+p[0]) * 60 + (+p[1]); }

  /* 只按本机当前时间推定“是否过点”，不读取、不记录任何实际完成状态。 */
  function timeBody(A) {
    A = A || {};
    const now = new Date();
    const nowM = now.getHours() * 60 + now.getMinutes();
    const nowText = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
    const today = dateKey(now);
    const tomorrow = dateKey(new Date(now.getTime() + 86400000));
    const live = !A.date || A.date === today || A.date === tomorrow;
    let nextIdx = -1;
    if (live) {
      for (let i = 0; i < TIME_ROWS.length; i++) {
        if (toMin(TIME_ROWS[i][0]) > nowM) { nextIdx = i; break; }
      }
    }
    let html = live ? "" : '<div class="au-stale">任务表日期 ' + U.esc(A.date) + "，非当前审班日；仅展示制度时限，不推定完成状态。</div>";
    TIME_ROWS.forEach(function (r, i) {
      if (live && i === nextIdx) {
        html += '<div class="au-now"><b>现在 ' + nowText + '</b><span>下一步 ' + r[0] + " · " + U.esc(r[1]) + "</span></div>";
      }
      const done = live && nowM >= toMin(r[0]);
      const next = live && i === nextIdx;
      html += '<div class="tr' + (done ? " done" : "") + (next ? " next" : "") + '">' +
        '<i class="dot">' + (done ? "✓" : "") + "</i>" +
        '<div class="k">' + r[0] + "</div>" +
        '<div class="m"><b>' + U.esc(r[1]) + "</b><small>" + U.esc(r[2]) + "</small></div>" +
        (done ? '<span class="st">推定完成</span>' : next ? '<span class="st next">下一步</span>' : "") +
        "</div>";
    });
    if (live && nextIdx === -1) {
      html += '<div class="au-now end"><b>现在 ' + nowText + '</b><span>今日时限已过；如有调整按当日流程处理。</span></div>';
    }
    html += '<div class="foot">' + (live
      ? "按当前时间推定，不代表实际完成。"
      : "任务表日期与当前审班日不一致，仅展示制度时限。") + "</div>";
    return html;
  }

  function load() { return S ? S.load() : null; }
  /* 多日任务表：store 保存所有天；视图只拿选中那一天，避免每个函数都改参数。
     dayAt 返回的对象带全部 days（上传/切日仍完整），但 date/flights/stats 是当天的。 */
  function dayAt(store, idx) {
    if (!store) return null;
    const days = store.days || [{ date: store.date || "", weekday: store.weekday || "", sheet: store.sheet || "", flights: store.flights || [], stats: store.stats }];
    const i = Math.max(0, Math.min(idx || 0, days.length - 1));
    const d = days[i] || days[0];
    const v = Object.assign({}, store, {
      date: d.date || "", weekday: d.weekday || "", flights: d.flights || [],
      stats: d.stats || (S ? S.stats(d) : {}), sheet: d.sheet || "", dayIndex: i
    });
    v.days = days;
    return v;
  }
  function currentDayIndex(store) {
    const q = U.qs ? U.qs() : {};
    return S ? S.pickDayIndex(store, q.day) : 0;
  }
  function monthDay(date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
    return m ? (+m[2]) + "月" + (+m[3]) + "日" : "";
  }
  function dayLabel(d, i) {
    return monthDay(d && d.date) || (d && d.sheet) || ("第 " + (i + 1) + " 天");
  }
  function daysHtml(A, tab) {
    const days = (A && A.days) || [];
    if (days.length < 2) return "";
    return '<div class="au-days" role="tablist" aria-label="选择任务表日期，共 ' + days.length + ' 天">' + days.map(function (d, i) {
      const st = d.stats || {};
      const wd = d.weekday || (d.date && S ? S.weekdayCn(d.date) : "");
      const on = i === (A.dayIndex || 0);
      return '<button type="button" role="tab" aria-selected="' + (on ? "true" : "false") + '" class="au-day' + (on ? " on" : "") + '" data-day="' + U.esc(d.date || ("#" + i)) + '">' +
        "<b>" + U.esc(dayLabel(d, i)) + "</b><small>" + U.esc((wd ? wd + " · " : "") + (st.flights || 0) + " 班") + "</small></button>";
    }).join("") + "</div>";
  }
  /* 多天时日期条横向滚动，把选中日带到可视区中间，避免一打开停在月初。 */
  function centerDayStrip(page) {
    const strip = page.querySelector(".au-days");
    const on = strip && strip.querySelector(".au-day.on");
    if (!strip || !on || strip.scrollWidth <= strip.clientWidth) return;
    const sr = strip.getBoundingClientRect(), br = on.getBoundingClientRect();
    if (br.left >= sr.left && br.right <= sr.right) return;
    strip.scrollLeft += br.left - sr.left - (strip.clientWidth - br.width) / 2;
  }
  function dateRange(d) {
    const days = (d && d.days) || [];
    if (days.length < 2) return d && d.date ? monthDay(d.date) : "";
    const dates = days.map(function (x) { return x.date; }).filter(Boolean).sort();
    if (!dates.length) return "共 " + days.length + " 天";
    return monthDay(dates[0]) + "–" + monthDay(dates[dates.length - 1]);
  }
  function daysTotal(d) {
    const days = (d && d.days) || [d];
    return days.reduce(function (n, x) { return n + ((x.stats || {}).flights || 0); }, 0);
  }

  /* 没有人员台账时无法判断“机组属于哪个分部”，本单位视角会永远是 0：
     直接按全基地显示，并在页头写清楚原因。 */
  function hasLedger() { return !!(root.DATA && root.DATA.people && root.DATA.people.length); }
  function scopeNow() {
    if (!hasLedger()) return "base";
    const q = U.qs ? U.qs() : {};
    if (q.scope === "unit" || q.scope === "base") return q.scope;
    try { const s = localStorage.getItem("sz_audit_scope_v1"); if (s === "unit" || s === "base") return s; } catch (e) {}
    return "unit";
  }
  function inScope(f) { return (f.crew || []).some((c) => c.inLedger); }
  function unitFlights(A) { return (A.flights || []).filter((f) => !f.backup && inScope(f)); }
  function baseFlights(A) { return (A.flights || []).filter((f) => !f.backup); }
  function viewFlights(A, scope) { return scope === "unit" ? unitFlights(A) : baseFlights(A); }
  /* 本 / 全基地两套口径：本单位视角只算本单位机组引起的问题（外分部人员的问题由全基地视角看）。 */
  function levelOf(f, scope) { return S && S.levelOf ? S.levelOf(f, scope) : ((f && f.level) || "ok"); }
  function viewRisks(f, scope) { return S && S.visibleRisks ? S.visibleRisks(f, scope) : ((f && f.risks) || []); }
  /* 机组里有重点人员（名单命中或排班表标★）的航班：按「需关注」处理，只走「重点人员」入口。 */
  function focusMark(f) { return (f.crew || []).some((c) => c.zk || c.star); }
  function count(A, scope, lv) { return viewFlights(A, scope).filter((f) => levelOf(f, scope) === lv).length; }
  function stars(A, scope) {
    const seen = new Set(), out = [];
    const all = scope === "unit" ? (A.flights || []).filter(inScope) : (A.flights || []);
    all.forEach((f) => (f.crew || []).forEach((c) => {
      if (!(c.zk || c.star)) return;
      const k = c.id || c.name;
      if (seen.has(k)) return;
      seen.add(k);
      out.push(Object.assign({}, c, {
        flight: f,
        foreign: scope === "unit" && !c.inLedger,
        cat: (c.zk && c.zk.cat) || "★未分类",
        lv: (c.zk && c.zk.level) || ""
      }));
    }));
    return out;
  }
  function unitCrewCount(A) {
    const set = new Set();
    unitFlights(A).forEach((f) => f.crew.forEach((c) => { if (c.inLedger) set.add(c.id || c.name); }));
    return set.size;
  }
  function crewCount(A, scope) {
    const set = new Set();
    viewFlights(A, scope).forEach((f) => f.crew.forEach((c) => set.add(c.id || c.name)));
    return set.size;
  }
  function lvName(lv) { return lv === "red" ? "红线" : lv === "amber" ? "需核对" : lv === "note" ? "需提示" : lv === "yellow" ? "需关注" : "无提示"; }

  /* 已阅：会同步给所有登录者；仍不代表审批或放行。 */
  const ACK_KEY = "sz_audit_acks_v1";
  let ACK_MEM = null;
  function ackAll() {
    if (ACK_MEM) return ACK_MEM;
    try { ACK_MEM = JSON.parse(localStorage.getItem(ACK_KEY) || "{}") || {}; }
    catch (e) { ACK_MEM = {}; }
    return ACK_MEM;
  }
  function ackId(A, f) {
    return [A.date || "", f.row, f.fno || "", f.dep || "", (f.crew || []).map((c) => c.id || c.name).sort().join(",")].join("|");
  }
  function isAck(A, f, scope) { return f && (levelOf(f, scope) === "amber" || levelOf(f, scope) === "note") && !!ackAll()[ackId(A, f)]; }
  function setAck(A, f, scope, on) {
    if (!f || (levelOf(f, scope) !== "amber" && levelOf(f, scope) !== "note")) return false;
    const m = ackAll(), k = ackId(A, f);
    if (on) m[k] = { at: Date.now() }; else delete m[k];
    try { localStorage.setItem(ACK_KEY, JSON.stringify(m)); } catch (e) {}
    return true;
  }
  function clearAcks() {
    ACK_MEM = {};
    try { localStorage.removeItem(ACK_KEY); } catch (e) {}
  }
  function saveAckMap(m) {
    ACK_MEM = m;
    try { localStorage.setItem(ACK_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function applyCloudAcks(date, items) {
    const m = ackAll();
    Object.keys(m).forEach(function (k) { if (k.indexOf(String(date || "") + "|") === 0) delete m[k]; });
    Object.keys(items || {}).forEach(function (k) { m[k] = items[k]; });
    saveAckMap(m);
  }
  function toggleAckCloud(A, f, scope, on, after) {
    if (!setAck(A, f, scope, on)) return;
    if (after) after();
    if (S && S.pushAck) {
      S.pushAck(A.date, ackId(A, f), on).then(function (items) {
        applyCloudAcks(A.date, items);
        if (after) after();
      }).catch(function (e) { try { console.warn("[audit] 已阅云端同步失败", e); } catch (_) {} });
    }
  }
  function ackCount(A, scope) {
    return viewFlights(A, scope).filter((f) => isAck(A, f, scope)).length;
  }
  function effCount(A, scope, lv) {
    return viewFlights(A, scope).filter((f) => levelOf(f, scope) === lv && !isAck(A, f, scope)).length;
  }
  function rankName(c) { return S ? S.rankName(c.rank) : (c.rankCn || c.rank); }
  function rankShort(c) { return S ? S.rankShort(c.rank) : (c.rank || "?"); }
  /* 职责（机长/一副/二副）按排班表顺序；等级优先用台账晋升阶段（A1…E）。 */
  function gradeLabel(c) { return (c && c.stageLabel) || rankName(c); }
  /* 搭组显示阶段原文（CAPD、FOB…），不再标机长/一副/观察员：
     国际长航线 4 人机组是两套班组，第 3、4 位不一定是观察员。 */
  function stageRaw(c) { return (c && c.rank) || ""; }
  function crewLabel(c) { return c ? (stageRaw(c) || gradeLabel(c)) : ""; }
  function shortRole(c) { return crewLabel(c); }
  function fnoShort(f) {
    const nums = String(f.fno || "").split("/").filter(Boolean);
    let head = nums[0] || "";
    if (head && !/^[A-Z]{2}\d/.test(head)) head = "CZ" + head;
    const rest = nums.length - 1;
    return rest > 0 ? head + " +" + rest : head;
  }
  function uniqRisks(f, scope) {
    const seen = {}, out = [];
    viewRisks(f, scope).forEach((r) => {
      /* 规则相同但涉及人员不同的提示要分开保留（例如同班两名作风类各有一条 A02）。 */
      const k = (r.rule || "") + "|" + (r.text || "");
      if (seen[k]) return;
      seen[k] = 1; out.push(r);
    });
    return out;
  }

  function crewCap(c) {
    const isStar = !!(c.zk || c.star);
    const tech = (c.zk && c.zk.cat === "技术类") || (!c.zk && c.star);
    const ck = isStar ? catOf(c).key : "";
    const mk = [];
    if (c.is3) mk.push('<span class="mk amber">③</span>');
    if (c.is55) mk.push('<span class="mk red">55</span>');
    if (isStar) mk.push('<span class="mk star c-' + ck + '">★</span>');
    if (c.cat3) mk.push('<span class="mk gray">Ⅲ</span>');
    let cls = "";
    if (c.is55 || (c.zk && c.zk.cat !== "技术类")) cls = "hot";
    else if (tech) cls = "tech";
    if (ck) cls += " cat-" + ck + " c-" + ck;
    return '<span class="au-cap ' + cls + '" title="' + U.esc(rankName(c)) + (c.zk ? " · " + U.esc(c.zk.cat) : "") + '"><span class="r">' + U.esc(rankShort(c)) + "</span>" + U.esc(c.name) + mk.join("") + "</span>";
  }

  function riskHtml(f, scope) {
    const rs = uniqRisks(f, scope).slice(0, 2);
    if (!rs.length) return "";
    return '<div class="risk">' + rs.map((r) => '<div class="txt ' + (r.satisfied ? "sat" : "") + '"><i>' +
      (r.satisfied ? "✓" : levelOf(f, scope) === "red" ? "✕" : "!") + "</i><span>" + U.esc(r.text) + "</span></div>").join("") + "</div>";
  }

  function stripHtml(f, scope, A) {
    const acked = isAck(A, f, scope);
    const lv = levelOf(f, scope);
    const tags = [];
    if (f.intl) tags.push('<span class="au-tag intl">国际</span>');
    (f.special || []).forEach((s) => tags.push('<span class="au-tag sp">' + U.esc(s) + "</span>"));
    if ((f.segs || 1) >= 4) tags.push('<span class="au-tag hi">四段</span>');
    if (f.layover) tags.push('<span class="au-tag over">驻外过夜</span>');
    if (scope === "unit") {
      const n = (f.crew || []).filter((c) => c.inLedger).length;
      tags.push('<span class="au-tag unit">本分部 ' + n + "</span>");
    }
    const badge = acked ? "已阅" : lv === "amber" && f.crew.length >= 3 ? "需核对" : lvName(lv);
    return '<div class="au-strip ' + lv + (acked ? " ack" : "") + (uniqRisks(f, scope).length ? " has-risk" : "") + '" data-row="' + f.row + '" data-search="' +
      U.esc([f.fno, f.route, f.dep, (f.crew || []).map((c) => c.name).join(" ")].join(" ")) + '">' +
      '<div class="t">' + U.esc(f.dep || "--:--") + "<small>" + U.esc((f.arr || "").slice(0, 5)) + "</small></div>" +
      '<div class="fn" title="' + U.esc(f.fno + (f.route ? " · " + f.route : "")) + '">' + U.esc(fnoShort(f)) + "<small>" + U.esc((f.model || f.fleet || "") + " · " + (f.tail || "")) + "</small></div>" +
      '<div class="rt"><span>' + U.esc(f.route || (f.backup ? "备份组" : "")) + "</span>" +
      (tags.length ? '<span class="rt-tags">' + tags.join("") + "</span>" : "") + "</div>" +
      '<div class="crew">' + (f.crew || []).map(crewCap).join("") + "</div>" +
      riskHtml(f, scope) +
      '<div class="bd"><span class="au-badge ' + (acked ? "ack" : lv) + '">' + badge + "</span>" +
      ((lv === "amber" || lv === "note") ? '<button type="button" class="au-ack' + (acked ? " undo" : "") + '" data-ack="' + f.row + '">' + (acked ? "撤销" : "已阅") + "</button>" : "") +
      (uniqRisks(f, scope).length > 2 ? '<span class="au-sat">+' + (uniqRisks(f, scope).length - 2) + " 条</span>" : "") + "</div>" +
      "</div>";
  }

  function topbar() {
    const store = load();
    if (!store) return null;
    const A = dayAt(store, currentDayIndex(store));
    const cur = scopeNow();
    const u = unitFlights(A).length, b = baseFlights(A).length;
    const box = U.el("div", "au-topscope");
    box.innerHTML = '<span class="lb">视角</span>' +
      (hasLedger() ? '<button type="button" data-top-scope="unit" class="' + (cur === "unit" ? "on" : "") + '">本单位 <b>' + u + "</b></button>" : "") +
      '<button type="button" data-top-scope="base" class="' + (cur === "base" ? "on" : "") + '">全基地 <b>' + b + "</b></button>";
    box.querySelectorAll("button").forEach((btn) => {
      btn.onclick = function () {
        const s = btn.getAttribute("data-top-scope");
        try { localStorage.setItem("sz_audit_scope_v1", s); } catch (e) {}
        location.hash = U.hashFor("audit", { scope: s, day: A.date });
      };
    });
    return box;
  }

  function band(A, scope, stats) {
    const n = stats.flights, ppl = stats.stars;
    const dayNote = (A.days && A.days.length > 1) ? "第 " + ((A.dayIndex || 0) + 1) + "/" + A.days.length + " 天" : "";
    return '<div class="au-band"><div>' +
      '<div class="d">' + U.esc(monthDay(A.date) || "日期未识别") + "<small>" + U.esc([A.weekday, dayNote].filter(Boolean).join(" · ")) + "</small></div>" +
      '<div class="sub"><b>本基地 320/330</b><span>·</span><b>' + (scope === "unit" ? "本单位视角" : "全基地视角") + "</b>" +
      (hasLedger() ? "" : "<span>·</span>未导入人员台账，按全基地显示") +
      "<span>·</span>" + n + " 班 / " + stats.crew + " 人<span>·</span>任务表 " + U.esc(A.importedAt || "已导入") +
      '<span class="ro">只读 · 仅提示</span></div>' +
      "</div>" +
      '<div class="right"><div class="t">制度时限 19:00（参考）</div><div class="v">' + (scope === "unit" ? "本单位" : "全基地") +
      '</div><div class="n">' + U.esc(A.source || "") + "</div></div>" +
      "</div>";
  }

  /* 单行筛选条：数字与筛选合并，不再另摆一排 KPI 卡片。
     需提示放最前并默认选中；待处理=红线+需核对（需要人工处置的），不再重复统计需提示。 */
  function filterChips(A, scope) {
    const red = effCount(A, scope, "red"), amb = effCount(A, scope, "amber"), nte = effCount(A, scope, "note");
    /* 待处理=要人工处置的：红线 + 需核对 + 未识别重点的需关注；只提示的（需提示）单独放最前。 */
    const todo = viewFlights(A, scope).filter(function (x) {
      const lv = levelOf(x, scope);
      return lv === "red" || lv === "amber" || (lv === "yellow" && !focusMark(x)) ? !isAck(A, x, scope) : false;
    }).length;
    const backup = viewFlights(A, scope).filter(function (x) { return x.backup; }).length;
    return '<div class="au-chips">' +
      '<button class="au-chip note on" data-f="note">需提示 <b>' + nte + "</b></button>" +
      '<button class="au-chip" data-f="all">全部 <b>' + viewFlights(A, scope).length + "</b></button>" +
      '<button class="au-chip" data-f="todo">待处理 <b>' + todo + "</b></button>" +
      '<button class="au-chip red" data-f="red">红线 <b>' + red + "</b></button>" +
      '<button class="au-chip" data-f="star">重点人员 <b>' + stars(A, scope).length + "</b></button>" +
      (backup ? '<button class="au-chip" data-f="backup">备份 <b>' + backup + "</b></button>" : "") +
      '<button class="au-chip" data-f="ack">已阅 <b>' + ackCount(A, scope) + "</b></button>" +
      "</div>";
  }

  function pendingFlights(A, scope) {
    return viewFlights(A, scope).filter(function (x) {
      if (isAck(A, x, scope)) return false;
      return levelOf(x, scope) === "red" || levelOf(x, scope) === "amber" || levelOf(x, scope) === "note" || (levelOf(x, scope) === "yellow" && !focusMark(x));
    });
  }

  /* 发群提醒：一屏能看完的卡片数据（文字/图片共用） */
  /* 群消息分组：180 天未运行机场 / 驻外过夜回程 / 国际航班录音。
     名字按人 @，同一分组内去重；不同分组之间允许重复（一个人可能既飞国际又过夜）。 */
  function shareReminders(A, scope) {
    const fl = viewFlights(A, scope);
    const uniq = function (list) {
      const seen = {};
      return list.filter(function (n) { return n && !seen[n] && (seen[n] = 1); });
    };
    const day = monthDay(A.date) || "今日";
    const groups = [];
    /* 只 @ 本分部的人：有人员台账时按 inLedger 过滤，外分部（其他部门来飞本基地航班的人）不 @；
       只有审班表、没有人员台账时无法判断分部，退回全 @。 */
    const hasLedger = !!((window.DATA && (window.DATA.people || []).length));
    const own = function (c) { return hasLedger ? c.inLedger === true : true; };
    const names180 = [];
    fl.forEach(function (f) {
      uniqRisks(f, scope).forEach(function (r) {
        if (r.rule !== "A17") return;
        const who = r.who || [];
        (f.crew || []).forEach(function (c) {
          if (who.indexOf(c.name) >= 0 && own(c)) names180.push(c.name);
        });
      });
    });
    if (uniq(names180).length) {
      groups.push({
        title: "180天未运行机场提醒",
        names: uniq(names180),
        body: ["各位机长教员，" + day + "涉及180天未运行的机场，请将准备截图发到本群，部里要求线上准备时间至少10分钟。"]
      });
    }
    const lay = fl.filter(function (f) { return f.layover; });
    const layNames = [];
    lay.forEach(function (f) { (f.crew || []).forEach(function (c) { if (own(c)) layNames.push(c.name); }); });
    /* 一个本分部的人都不涉及，这一组就不出现（不 @ 外分部，也不放没有对象的提醒）。 */
    if (uniq(layNames).length) {
      groups.push({
        title: "驻外过夜回程航班提示",
        names: uniq(layNames),
        body: [
          "为强化航前准备工作要求（后台记录完成度），针对驻外过夜回程航班，所有机组必须规范完成EFB航前准备检查单，具体操作要求如下：",
          "操作路径：在执行过夜回程航班前大概2小时内，进入EFB左侧选项“工作日程”，点开对应航班日期，点击打开蓝色字体的航前检查单。"
        ]
      });
    }
    const intl = fl.filter(function (f) { return f.intl; });
    const intlNames = [];
    intl.forEach(function (f) { (f.crew || []).forEach(function (c) { if (own(c)) intlNames.push(c.name); }); });
    if (uniq(intlNames).length) {
      groups.push({
        title: "国际航班录音提示",
        names: uniq(intlNames),
        body: ["辛苦执飞国际航班的机组，请保证一名机组人员有ipad录音，航班结束后发一下录音截图，对管制指令无异议即可删除"]
      });
    }
    return groups;
  }

  function shareData(A, scope) {
    const rank = { red: 0, amber: 1, note: 2, yellow: 3 };
    const pend = pendingFlights(A, scope).slice();
    const focusFl = viewFlights(A, scope).filter(function (f) { return levelOf(f, scope) === "yellow"; });
    const seen = {};
    const all = [];
    pend.concat(focusFl).forEach(function (f) {
      const k = (f.fno || "") + "|" + (f.dep || "") + "|" + (f.date || "");
      if (seen[k]) return;
      seen[k] = 1;
      all.push(f);
    });
    all.sort(function (a, b) {
      const d = (rank[a.level] || 9) - (rank[b.level] || 9);
      return d || String(a.dep || "").localeCompare(String(b.dep || ""));
    });
    const CAP = (window.SZShareCard && window.SZShareCard.CAP) || 80;
    const names = stars(A, scope).map(function (p) { return p.name; });
    /* 长图尽量给全：不截断到 12 班，机组与每条原因都完整写出。 */
    const rows = all.slice(0, CAP).map(function (f) {
      const rs = uniqRisks(f, scope);
      return {
        dep: f.dep || "--:--",
        fno: fnoShort(f),
        route: f.route || "",
        level: levelOf(f, scope),
        crew: (f.crew || []).map(function (c) { return c.name + (c.zk ? "★" : ""); }).join(" "),
        reasons: rs.map(function (r) { return r.text; }).filter(Boolean),
        reason: rs.length ? rs[0].text : ""
      };
    });
    return {
      date: monthDay(A.date) || "日期未识别",
      weekday: A.weekday || "",
      scope: scope === "unit" ? "本单位" : "全基地",
      flights: viewFlights(A, scope).length,
      pending: pend.length,
      focus: names.length,
      focusNames: names,
      rows: rows,
      groups: shareReminders(A, scope),
      more: Math.max(0, all.length - rows.length),
      footer: "数据截至 " + (A.importedAt || "—") + " · 仅提示，不替代放行决定"
    };
  }

  function openShare(A, scope) {
    if (!window.SZShareCard) { try { console.warn("share-card.js 未加载"); } catch (e) {} return; }
    window.SZShareCard.open(shareData(A, scope));
  }

  function tabsHtml(cur) {
    const list = [["today", "今日提示"], ["pair", "搭组核查"], ["kb", "规则与依据"]];
    return '<div class="au-tabs">' + list.map(function (x) {
      return '<button' + (x[0] === cur ? ' class="on"' : "") + ' data-tab="' + x[0] + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  }

  function peopleHtml(A, scope) {
    /* 侧栏只列本单位重点人员；其他分部的重点人员只在「重点人员」筛选的航班里显示。 */
    const all = stars(A, scope).filter((p) => !p.foreign);
    const card = (p) => {
      const cls = p.zk && p.zk.level === "重点关注" ? "p1" : "p2";
      const d = catOf(p), f = p.flight || {};
      return '<div class="au-pcard ' + cls + ' c-' + d.key + '" data-prow="' + f.row + '" title="查看航班详情" role="button" tabindex="0">' +
        '<div class="au-pav">' + U.esc(String(p.name || "").slice(-2)) + "</div>" +
        '<div class="who"><b>' + U.esc(p.name) + '</b>' + catChip(p) +
        '<div class="meta">' + U.esc(gradeLabel(p)) + " · " + U.esc(fnoShort(f)) + " " + U.esc(f.dep || "") + " · " + (f.crew || []).length + " 人 · " + U.esc(p.zk ? (p.zk.level || "未定级") : "排班表标★ 级别待核") + (p.foreign ? " · 外分部" : "") + "</div>" +
        "</div></div>";
    };
    if (!all.length) return '<div class="au-empty" style="padding:18px">当前视角无重点人员</div>';
    return '<div class="au-people">' + all.map(card).join("") + "</div>";
  }

  function catLegend(A, scope, cat) {
    const list = stars(A, scope), cnt = {};
    list.forEach((p) => { const k = catOf(p).key; cnt[k] = (cnt[k] || 0) + 1; });
    return '<div class="au-catlegend"><span class="ttl">' + (scope === "unit" ? "本分部关注类别" : "基地关注类别") + '</span>' + CAT_ORDER.map((k) => {
      const d = CATS[k], n = cnt[k] || 0;
      return '<span class="ci c-' + k + (n ? "" : " zero") + (cat === k ? " on" : "") + '" data-cat="' + k + '" title="筛选：' + d.label + (k === "sanxin" ? "（新机长 / 新高阶机长 / 新改装）" : k === "sanguan" ? "（关注 / 关爱 / 关心）" : "") + '"><i></i>' + d.label + "<b>" + n + "</b></span>";
    }).join("") + "</div>";
  }

  function railHtml(A, scope) {
    const st = A.stats || {};
    const unitN = unitFlights(A).length, unitCrew = unitCrewCount(A);
    const matched = st.matched || 0, allCrew = st.uniqueCrew || 0;
    return '<aside class="au-rail">' +
      '<section class="au-card"><header><h4>' + (scope === "unit" ? "本单位重点人员" : "今日重点人员") + "（" + stars(A, scope).filter(function (p) { return !p.foreign; }).length + ' 人）</h4></header><div class="body">' + peopleHtml(A, scope) + "</div></section>" +
      '<section class="au-card"><header><h4>审班时限参考</h4></header><div class="body"><div class="au-time" id="auTimeBody">' +
      timeBody(A) + "</div></div></section>" +
      '<section class="au-card"><header><h4>数据校验</h4></header><div class="body"><details class="au-fold"><summary>校验明细</summary><div class="au-health">' +
      '<div class="row"><span>任务表日期</span><b>' + U.esc(A.date || "—") + "</b></div>" +
      '<div class="row"><span>全基地 / 本单位</span><b>' + (st.flights || 0) + " 班 / " + unitN + " 班</b></div>" +
      '<div class="row"><span>全基地 / 本单位机组</span><b>' + allCrew + " / " + unitCrew + " 人</b></div>" +
      '<div class="row"><span>台账命中</span><b>' + matched + " / " + allCrew + "</b></div>" +
      '<div class="row"><span>未建档</span><b>' + (st.unmatched || 0) + "</b></div>" +
      '<div class="row"><span>180 天名单</span><b>' + ((A.sheet2 || []).length) + " 人</b></div>" +
      '<div class="note">按姓名与员工号匹配台账；未建档人员仅适用排班表通用规则。审班数据独立存储，不参与台账预警。</div>' +
      "</div></details></div></section></aside>";
  }

  function todayHtml(A, scope) {
    return tabsHtml("today") + daysHtml(A, "today") +
      band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      '<div class="au-toolbar">' + filterChips(A, scope) +
      '<label class="au-search"><input type="search" id="auQ" placeholder="航班号 / 姓名 / 航段"></label>' +
      '<button type="button" class="btn primary" id="auShare" title="生成一屏卡片，截图或保存图片发到群里">发群提醒</button></div>' +
      '<div id="auCatLegend"></div>' +
      '<div class="au-body"><div class="au-list" id="auList"></div>' + railHtml(A, scope) + "</div>";
  }

  function pairHtml(A, scope) {
    return tabsHtml("pair") + daysHtml(A, "pair") +
      band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      '<div class="au-pair"><section class="au-pairbox">' +
      '<header class="au-pairhead"><div><h4>选择机组</h4><p>2 人制选前两位；三人制补第三位；4 人机组（两套班组）补第三、第四位。</p></div><span class="au-mode" id="auMode">2 人制</span></header>' +
      '<div class="au-fields">' +
      '<label class="au-field"><span>第一人</span><select id="auA"></select></label>' +
      '<label class="au-field"><span>第二人</span><select id="auB"></select></label>' +
      '<label class="au-field"><span>第三位<em>可选</em></span><select id="auC"></select></label>' +
      '<label class="au-field"><span>第四位<em>可选</em></span><select id="auD"></select></label>' +
      '</div></section>' +
      '<div class="au-pairside"><div class="au-verdict" id="auVerdict" role="status" aria-live="polite"></div></div></div>' +
      '<div class="au-pairnote au-pairlegend"><b>判定分档：</b>未触发提示、可同飞（建议三人制）、可同飞（建议核对）、存在搭组风险、数据不足。实际搭组按当天气象、运行要求与值班领导决定执行。</div>';
  }

  function kbHtml(A, scope) {
    return tabsHtml("kb") + daysHtml(A, "kb") +
      band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      '<div class="au-kb"><div class="au-kbsearch"><input type="search" id="auKbQ" placeholder="规则号、条款或关键词"><span class="cnt" id="auKbCnt"></span></div>' +
      '<div id="auKbTable"></div><div class="au-sections" id="auSections"></div></div>';
  }

  function render(host) {
    stopClock();
    clearDrawers();
    const A = load();
    host.innerHTML = "";
    if (!A) {
      const box = U.el("div", "au-blank");
      const waitText = "正在读取云端审班表";
      const emptyText = "本基地 320/330 飞行任务表尚未导入。任务表在「数据源」页的「审班数据源」导入（.xlsx）；文件仅在本机解析，可同步至云端，不影响人员台账、预警与晋升数据。";
      const hasPeople = !!(root.DATA && root.DATA.people && root.DATA.people.length);
      box.innerHTML = '<h3>尚未导入审班任务表</h3>' +
        '<p>' + waitText + '</p>' +
        '<div class="acts"><button class="btn primary" id="auGoData">导入审班数据</button>' +
        (hasPeople ? '<button class="btn" id="auGoHome">返回运行总览</button>' : "") + '</div>';
      host.appendChild(box);
      const gd = box.querySelector("#auGoData"); if (gd) gd.onclick = () => { location.hash = "#/data"; };
      const gh = box.querySelector("#auGoHome"); if (gh) gh.onclick = () => { location.hash = "#/overview"; };
      if (S && S.pullCloud) S.pullCloud().then(function (d) {
        if (d) { renderTab(host); return; }
        const p = box.querySelector("p"); if (p) p.textContent = emptyText;
      });
      return;
    }
  }

  function bindList(A, scope, page) {
    const q = page.querySelector("#auQ");
    if (q) q.oninput = function () { paintList(A, scope, page); };
    const sb = page.querySelector("#auShare");
    if (sb) sb.onclick = function () { openShare(A, scope); };
    const saved = readFilter();
    /* 冷启动（刚过门禁/直接打开链接）首屏固定「需提示」，忽略上次停在别的筛选 */
    const cold = !!(root.__coldEntry);
    root.__coldEntry = false;
    page.__filter = cold ? "note" : (saved.f || "note");
    if (page.__filter === "focus") page.__filter = "note";
    page.__cat = cold ? "" : (saved.cat || "");
    if (page.__cat) page.__filter = "star";
    if (page.__filter === "ack" && ackCount(A, scope) === 0) {
      page.__filter = "note";
      page.__cat = "";
      saveFilter(page);
    }
    page.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("on", x.getAttribute("data-f") === page.__filter));
    page.querySelectorAll("[data-f]").forEach((b) => {
      b.onclick = function () {
        page.querySelectorAll("[data-f]").forEach((x) => x.classList.remove("on"));
        b.classList.add("on");
        page.__filter = b.getAttribute("data-f");
        page.__cat = "";
        saveFilter(page);
        paintList(A, scope, page);
      };
    });
    paintList(A, scope, page);
    page.querySelectorAll("[data-tab]").forEach((b) => {
      b.onclick = function () {
        const t = b.getAttribute("data-tab");
        if (t === "today") location.hash = U.hashFor("audit", { scope: scope, day: A.date });
        else location.hash = U.hashFor("audit", { scope: scope, tab: t, day: A.date });
      };
    });
    page.querySelectorAll("[data-goto-scope]").forEach((b) => {
      b.onclick = function () {
        const s = b.getAttribute("data-goto-scope");
        try { localStorage.setItem("sz_audit_scope_v1", s); } catch (e) {}
        location.hash = U.hashFor("audit", { scope: s, day: A.date });
      };
    });
  }

  function refreshAudit(A, scope, page) {
    if (page.__filter === "ack" && ackCount(A, scope) === 0) {
      page.__filter = "note";
      page.querySelectorAll("[data-f]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-f") === "note"); });
      saveFilter(page);
    }
    const pairs = {
      todo: viewFlights(A, scope).filter(function (x) {
        const lv = levelOf(x, scope);
        return lv === "red" || lv === "amber" || (lv === "yellow" && !focusMark(x)) ? !isAck(A, x, scope) : false;
      }).length,
      red: effCount(A, scope, "red"),
      note: effCount(A, scope, "note"),
      yellow: effCount(A, scope, "yellow"),
      all: viewFlights(A, scope).length,
      star: stars(A, scope).length,
      backup: viewFlights(A, scope).filter(function (x) { return x.backup; }).length,
      ack: ackCount(A, scope)
    };
    Object.keys(pairs).forEach(function (k) {
      const b = page.querySelector('[data-f="' + k + '"] b'); if (b) b.textContent = pairs[k];
    });
    paintList(A, scope, page);
  }

  function paintList(A, scope, page) {    const host = page.querySelector("#auList");
    if (!host) return;
    let f = page.__filter || "note";
    if (f === "focus") f = "note"; /* 兼容旧的本地筛选记忆 */
    const q = String((page.querySelector("#auQ") || {}).value || "").trim().toLowerCase();
    let arr = viewFlights(A, scope);
    /* 需提示=只提示、不需处置；待处理=红线/需核对（要人工处置的）；
       重点人员类（黄）只进「重点人员」筛选，避免和需提示混在一起。 */
    if (f === "note") arr = arr.filter((x) => levelOf(x, scope) === "note" && !isAck(A, x, scope));
    else if (f === "todo") arr = arr.filter((x) => {
      const lv = levelOf(x, scope);
      return lv === "red" || lv === "amber" || (lv === "yellow" && !focusMark(x)) ? !isAck(A, x, scope) : false;
    });
    else if (f === "red") arr = arr.filter((x) => levelOf(x, scope) === "red");
    else if (f === "yellow") arr = arr.filter((x) => levelOf(x, scope) === "yellow");
    else if (f === "ack") arr = arr.filter((x) => isAck(A, x, scope));
    else if (f === "star") arr = arr.filter((x) => (x.crew || []).some((c) => c.zk || c.star));
    else if (f === "backup") arr = arr.filter((x) => x.backup);
    if (f === "star" && page.__cat) {
      arr = arr.filter((x) => (x.crew || []).some((c) =>
        (c.zk || c.star) && (scope === "base" || c.inLedger) && catOf(c).key === page.__cat));
    }
    if (q) arr = arr.filter((x) => (String(x.fno) + " " + String(x.route) + " " + (x.crew || []).map((c) => c.name).join(" ") + " " + String(x.dep)).toLowerCase().indexOf(q) >= 0);
    const lg = page.querySelector("#auCatLegend");
    if (lg) {
      lg.innerHTML = f === "star" ? catLegend(A, scope, page.__cat) : "";
      lg.querySelectorAll("[data-cat]").forEach(function (el) {
        el.onclick = function () {
          if (el.classList.contains("zero")) return;
          const k = el.getAttribute("data-cat");
          page.__cat = page.__cat === k ? "" : k;
          page.__filter = "star";
          page.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("on", x.getAttribute("data-f") === "star"));
          saveFilter(page);
          paintList(A, scope, page);
        };
      });
    }
    arr.sort((a, b) => {
      const w = { red: 0, amber: 1, note: 2, yellow: 3, ok: 4 };
      return (w[levelOf(a, scope)] - w[levelOf(b, scope)]) || String(a.dep).localeCompare(String(b.dep));
    });
    if (f === "star" && scope === "unit") {
      const own = arr.filter((x) => (x.crew || []).some((c) => (c.zk || c.star) && c.inLedger));
      const ownRows = new Set(own.map((x) => x.row));
      const other = arr.filter((x) => !ownRows.has(x.row) && (x.crew || []).some((c) => (c.zk || c.star) && !c.inLedger));
      const block = (cls, title, hint, rows) => rows.length
        ? '<div class="au-group ' + cls + '"><span class="gt">' + title + '</span><span class="gc">' + rows.length + ' 班</span><span class="gh">' + hint + '</span></div>' + rows.map((x) => stripHtml(x, scope, A)).join("")
        : "";
      host.innerHTML = block("own", "本分部重点人员执飞", "本分部重点人员在机组中", own) +
        block("other", "其他分部重点人员搭组", "与本分部机组同飞", other) ||
        '<div class="au-empty">无匹配航班</div>';
      return;
    }
    if (f === "note" || f === "todo" || f === "all" || f === "yellow") {
      const groups = f === "note"
        ? [["note", "需提示", "note"]]
        : f === "todo"
          ? [["red", "红线", "red"], ["amber", "需核对", "amber"], ["yellow", "需关注", "yellow"]]
          : f === "yellow"
            ? [["yellow", "需关注", "yellow"]]
            : [["red", "红线", "red"], ["amber", "需核对", "amber"], ["note", "需提示", "note"], ["yellow", "需关注", "yellow"], ["ok", "未触发", "ok"]];
      host.innerHTML = groups.map(function (g) {
        const rows = arr.filter(function (x) { return levelOf(x, scope) === g[0]; });
        return rows.length
          ? '<div class="au-group ' + g[2] + '"><span class="gt">' + g[1] + '</span><span class="gc">' + rows.length + ' 班</span></div>' + rows.map((x) => stripHtml(x, scope, A)).join("")
          : "";
      }).join("") || '<div class="au-empty">无匹配航班</div>';
      return;
    }
    host.innerHTML = arr.map((x) => stripHtml(x, scope, A)).join("") || '<div class="au-empty">无匹配航班</div>';
  }

  function copyFlight(f, scope) {
    const lines = ["【审班提示 · 仅参考】", (f.fno || "") + " " + (f.route || "") + " " + (f.dep || "") + "–" + (f.arr || ""),
      "机组：" + f.crew.map((c) => c.name + "(" + crewLabel(c) + ")").join("、")];
    uniqRisks(f, scope).forEach((r) => lines.push((r.level === "red" ? "红线：" : r.level === "amber" ? "需核对：" : r.level === "note" ? "需提示：" : "需关注：") + r.text));
    lines.push("信息提示，不作为运行依据；不执行审批、不放行。");
    copy(lines.join("\n"));
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {}, () => fallback(text));
    } else fallback(text);
  }
  function fallback(text) {
    const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove();
  }

  function paintPair(A, scope, page) {
    const crew = (S ? S.uniqueCrew(A) : []);
    const q = U.qs();
    const a0 = q.a || "", b0 = q.b || "", c0 = q.c || "", d0 = q.d || "";
    const flights = viewFlights(A, scope);
    const first = flights.find((f) => levelOf(f, scope) === "red")
      || flights.find((f) => levelOf(f, scope) === "amber" && f.crew.length < 3)
      || flights.find((f) => f.crew.length >= 2)
      || flights[0];
    const pid = (c) => c ? (c.id || c.name) : "";
    const da = a0 || pid(first && first.crew[0]) || pid(crew[0]);
    const db = b0 || pid(first && first.crew[1]) || pid(crew[1]);
    const dc = c0 || pid(first && first.crew[2]);
    const dd = d0 || pid(first && first.crew[3]);
    const sa = page.querySelector("#auA"), sb = page.querySelector("#auB"), sc = page.querySelector("#auC"), sd = page.querySelector("#auD");
    if (!sa || !sb || !sc || !sd) return;
    const opt = (c) => '<option value="' + U.esc(c.id || c.name) + '">' + U.esc(c.name) + "（" + U.esc(crewLabel(c)) + "）" + (c.zk ? " · " + U.esc(catOf(c).label) : "") + "</option>";
    sa.innerHTML = '<option value="">选择第一人</option>' + crew.map(opt).join("");
    sb.innerHTML = '<option value="">选择第二人</option>' + crew.map(opt).join("");
    sc.innerHTML = '<option value="">不补第三位（两人制）</option>' + crew.map(opt).join("");
    sd.innerHTML = '<option value="">不补第四位（4 人机组用）</option>' + crew.map(opt).join("");
    if (da) sa.value = da; if (db) sb.value = db; if (dc) sc.value = dc; if (dd) sd.value = dd;
    const map = {};
    crew.forEach((c) => { map[c.id || c.name] = c; });
    const evalCrew = function (list) {
      if (S && S.evaluateCrew) return S.evaluateCrew(list);
      return S ? S.evaluatePair(list[0], list[1]) : { level: "unknown", tag: "数据不足", title: "", reasons: [] };
    };
    function draw() {
      const picked = [map[sa.value], map[sb.value], map[sc.value], map[sd.value]].filter(Boolean);
      const v = evalCrew(picked);
      const mode = page.querySelector("#auMode");
      if (mode) {
        mode.textContent = picked.length >= 4 ? "4 人制（两套班组）" : picked.length >= 3 ? "3 人制" : picked.length === 2 ? "2 人制" : "待选";
        mode.className = "au-mode" + (picked.length >= 3 ? " three" : "");
      }
      const box = page.querySelector("#auVerdict");
      box.className = "au-verdict " + (v.level || "unknown");
      const threeStatus = v.threeStatus || (picked.length >= 3 ? "extra" : "none");
      const threeText = { met: "已满足", missing: "需补第三位", extra: "3 人及以上", none: "不涉及" }[threeStatus] || "不涉及";
      box.innerHTML =
        '<div class="au-vtop"><span class="au-vtag ' + (v.level || "unknown") + '">' + U.esc(v.tag) + '</span><span class="au-vsize">' + picked.length + ' 人</span></div>' +
        '<div class="au-vwho">' + (picked.length
          ? picked.map((c) => '<span class="au-vp"><b>' + U.esc(c.name) + '</b><small>' + U.esc(shortRole(c)) + '</small></span>').join('<i>·</i>')
          : '<span class="mini gray">请选择机组人员</span>') + '</div>' +
        '<div class="au-vthree ' + threeStatus + '"><span>三人制</span><b>' + threeText + '</b></div>' +
        (v.reasons.length ? "<ul>" + v.reasons.map((r) => "<li>" + U.esc(r.text) + '<span class="cl">条款 ' + U.esc(r.clause) + "</span></li>").join("") + "</ul>" : "") +
        '<div class="cl">不构成审批或放行；实际搭组按当天气象、运行要求与值班领导决定。</div>';
    }
    sa.onchange = draw; sb.onchange = draw; sc.onchange = draw; sd.onchange = draw;
    /* 今日搭组：按航班列出全部机组（含第三位）与判定，点行载入上方核查 */
    let listBox = page.querySelector("#auPairList");
    if (!listBox) {
      const wrap = U.el("div", "au-card au-pairlist");
      wrap.innerHTML = '<header><h4>今日搭组</h4><span class="au-hint">点击行载入上方核查</span></header><div class="body"><div id="auPairList"></div></div>';
      const pair = page.querySelector(".au-pair");
      const legend = page.querySelector(".au-pairlegend");
      if (pair) pair.parentNode.insertBefore(wrap, legend ? legend.nextSibling : pair.nextSibling);
      listBox = wrap.querySelector("#auPairList");
    }
    if (listBox) {
      const rowsP = flights.map(function (f) {
        const c = (f.crew || []).slice();
        return { f: f, crew: c, v: evalCrew(c) };
      }).filter(function (r) { return r.crew.length; });
      const lv = function (x) { return x === "red" ? "red" : x === "amber" ? "amber" : x === "yellow" ? "yellow" : x === "unknown" ? "ack" : "ok"; };
      listBox.innerHTML = '<table class="au-rules au-pairs"><thead><tr><th>时间</th><th>航班</th><th>机组</th><th>判定</th></tr></thead><tbody>' +
        rowsP.map(function (r) {
          const members = r.crew.map(function (c) {
            return '<span class="au-pm" title="' + U.esc(crewLabel(c)) + (c.zk ? " · " + U.esc(c.zk.cat) : "") + '"><b>' + U.esc(c.name) + '</b><small>' + U.esc(shortRole(c)) + "</small></span>";
          }).join("");
          const qa = pid(r.crew[0]), qb = pid(r.crew[1]), qc = pid(r.crew[2]), qd = pid(r.crew[3]);
          const threeTag = r.v.threeStatus === "met"
            ? '<span class="au-count met">三人制已满足</span>'
            : r.v.threeStatus === "missing" ? '<span class="au-count missing">需补第三位</span>' : "";
          return '<tr tabindex="0" data-qa="' + U.esc(qa) + '" data-qb="' + U.esc(qb) + '" data-qc="' + U.esc(qc) + '" data-qd="' + U.esc(qd) + '" aria-label="载入 ' + U.esc(fnoShort(r.f) + " " + r.crew.map((c) => c.name).join("、")) + ' 核查">' +
            '<td class="c">' + U.esc(r.f.dep || "") + "</td>" +
            "<td>" + U.esc(fnoShort(r.f)) + "</td>" +
            '<td><div class="au-crewcell">' + members + '<span class="au-count">' + r.crew.length + ' 人</span>' + threeTag + "</div></td>" +
            '<td><span class="au-badge ' + lv(r.v.level) + '">' + U.esc(r.v.tag || "") + "</span></td></tr>";
        }).join("") + "</tbody></table>";
      const loadRow = function (tr) {
        sa.value = tr.getAttribute("data-qa") || "";
        sb.value = tr.getAttribute("data-qb") || "";
        sc.value = tr.getAttribute("data-qc") || "";
        sd.value = tr.getAttribute("data-qd") || "";
        draw();
        const top = page.querySelector(".au-pair");
        if (top) top.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      listBox.querySelectorAll("tr[data-qa]").forEach(function (tr) {
        tr.onclick = function () { loadRow(tr); };
        tr.onkeydown = function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); loadRow(tr); }
        };
      });
    }
    if (!sa.value && crew[0]) sa.value = crew[0].id || crew[0].name;
    if (!sb.value && crew[1]) sb.value = crew[1].id || crew[1].name;
    draw();
  }

  function paintKB(A, page) {
    const K = root.SZAUDIT_KB;
    const box = page.querySelector("#auKbTable");
    if (!K) { box.innerHTML = '<div class="au-empty">审班知识库未加载。</div>'; return; }
    const input = page.querySelector("#auKbQ");
    const cnt = page.querySelector("#auKbCnt");
    function draw() {
      const q = (input.value || "").trim().toLowerCase();
      const rows = (K.rules || []).filter((r) => !q || [r.id, r.title, r.trigger, r.action, r.clause, r.quote].join(" ").toLowerCase().indexOf(q) >= 0);
      cnt.textContent = "共 " + (K.rules || []).length + " 条 · 当前 " + rows.length + " 条";
      box.innerHTML = '<table class="au-rules"><thead><tr><th>规则</th><th>级别</th><th>主题</th><th>触发条件 / 处理</th><th>条款</th></tr></thead><tbody>' +
        rows.map((r) => "<tr><td class=\"c\">" + U.esc(r.id) + "</td><td><span class=\"lv " + U.esc(r.level) + "\">" + U.esc(r.level === "red" ? "红线" : r.level === "amber" ? "需核对" : r.level === "yellow" ? "需关注" : "参考") + "</span></td><td>" + U.esc(r.title) + "</td><td>" + U.esc(r.trigger || "") + (r.action ? '<div class="kb-act">处理：' + U.esc(r.action) + "</div>" : "") + '</td><td class="c">' + U.esc(r.clause || "") + "</td></tr>").join("") +
        "</tbody></table>";
    }
    input.oninput = draw;
    draw();
    const sec = page.querySelector("#auSections");
    sec.innerHTML = (K.sections || []).map((s) => "<details><summary>" + U.esc(s.id) + " · " + U.esc(s.title) + "</summary><div class=\"p\">" + U.esc(s.text) + "</div></details>").join("");
  }

  function clearDrawers() {
    document.querySelectorAll(".au-drawer,.au-mask").forEach((n) => n.remove());
    document.body.classList.remove("au-open");
  }

  function renderTab(host) {
    stopClock();
    clearDrawers();
    const store = load();
    if (!store) return render(host);
    const scope = scopeNow();
    const q = U.qs();
    const tab = q.tab === "pair" || q.tab === "kb" ? q.tab : "today";
    const A = dayAt(store, currentDayIndex(store));
    host.innerHTML = "";
    const page = U.el("div", "audit-page");
    page.innerHTML = tab === "pair" ? pairHtml(A, scope) : tab === "kb" ? kbHtml(A, scope) : todayHtml(A, scope);
    host.appendChild(page);
    /* 等页面真正可见后再横向定位；否则刚插入时尺寸还是 0。 */
    requestAnimationFrame(function () {
      if (!document.body.contains(page)) return;
      centerDayStrip(page);
      setTimeout(function () { if (document.body.contains(page)) centerDayStrip(page); }, 60);
    });
    /* 日期条只切查看范围：每天各自算各自的，不合并成一份。 */
    page.querySelectorAll("[data-day]").forEach(function (b) {
      b.onclick = function () {
        go(U.hashFor("audit", { scope: scope, tab: tab === "today" ? "" : tab, day: b.getAttribute("data-day") }));
      };
    });
    if (tab === "today") {
      bindList(A, scope, page); bindDrawer(A, scope, page); startClock(page, A);
      if (S && S.pullAcks) S.pullAcks(A.date).then(function (d) {
        if (!d || !d.items) return;
        if (String(d.date || "") !== String(A.date || "")) return;
        applyCloudAcks(A.date, d.items);
        if (document.body.contains(page)) refreshAudit(A, scope, page);
      });
    }    else if (tab === "pair") { paintPair(A, scope, page); page.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => go(tabToHash(b.getAttribute("data-tab"), scope, A.date)); }); }
    else { paintKB(A, page); page.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => go(tabToHash(b.getAttribute("data-tab"), scope, A.date)); }); }

    const before = A.sharedAt || "";
    if (S && S.pullCloud && before) S.pullCloud().then(function (d) {
      if (!d || (d.sharedAt || "") === before) return;
      if (location.hash.indexOf("#/audit") !== 0) return;
      if (!document.body.contains(host)) return;
      renderTab(host);
    });
  }

  let clockTimer = null;
  function stopClock() {
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  }
  function startClock(page, A) {
    const el = page.querySelector("#auTimeBody");
    if (!el) return;
    const tick = function () {
      if (!document.body.contains(el)) { stopClock(); return; }
      el.innerHTML = timeBody(A);
    };
    clockTimer = setInterval(tick, 30000);
  }

  function tabToHash(tab, scope, day) {
    return U.hashFor("audit", { scope: scope, tab: tab === "today" ? "" : tab, day: day || "" });
  }
  function go(h) { location.hash = h; }

  /* 详情抽屉：把每一条提示拆成「谁 · 问题 · 要求 · 怎么做」，依据直接取知识库字段，
     不再把整段话一次性堆在抽屉里。 */
  const LV_TXT = { red: "红线", amber: "需核对", yellow: "需关注", info: "已满足" };
  const GRP_TXT = { "组": "搭组限制", "班": "航班条件", "人": "人员类别", "数据": "名单数据", "流程": "流程要求", "流程参考": "流程要求" };
  /* 关注人员的处置要求：三人制按本班实际人数区分“要求”与“已满足”，
     避免机组已经是 3 人时还显示“名单要求三人制”，看起来像在重复提建议。 */
  function needText(c, crewLen) {
    if (!c.zk) return "排班表标注★，名单无记录，类别未识别";
    if (S && S.zkExclusive && S.zkExclusive(c.zk)) return "作风类/技术类互斥，每班最多 1 人";
    if (S && S.zkNeeds3 && S.zkNeeds3(c.zk)) return (crewLen || 0) >= 3 ? "名单要求三人制，本班已满足" : "名单要求三人制";
    return "关注人员搭组，需留意";
  }
  function focusWhoHtml(f) {
    const crew = (f.crew || []).filter((c) => c.zk || c.star);
    if (!crew.length) return "";
    const crewLen = (f.crew || []).length;
    return '<div class="sec">关注人员</div>' + crew.map(function (c) {
      const kind = needText(c, crewLen);
      return '<div class="prow"><b>' + U.esc(c.name) + "</b>" + (stageRaw(c) ? '<span class="rk">' + U.esc(stageRaw(c)) + "</span>" : "") + catChip(c) +
        '<span class="lv">' + U.esc(c.zk ? "级别 " + (c.zk.level || "未定级") : "未识别") + "</span>" +
        '<span class="need">' + kind + "</span></div>";
    }).join("");
  }
  function riskCardsHtml(f, scope) {
    const rs = uniqRisks(f, scope);
    if (!rs.length) return "";
    const crewLen = (f.crew || []).length;
    const order = [], groups = {};
    rs.forEach(function (r) {
      const info = S && S.ruleInfo ? S.ruleInfo(r.rule) : null;
      const g = (info && GRP_TXT[info.category]) || "其它提示";
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push({ r: r, info: info });
    });
    return order.map(function (g) {
      return '<div class="sec">' + g + "</div>" + groups[g].map(function (x) {
        const r = x.r, info = x.info;
        const head = (r.rule ? "规则 " + r.rule : "提示") + (r.clause ? " · 条款 " + r.clause : "") + (info && info.title ? " · " + info.title : "");
        /* 机组已满 3 人时，不再给“增派第三名”这类与现状矛盾的处置；此时也不展示
           该规则里“安排三人制”的原文，避免和已满足的现状打架。 */
        let act = info ? info.action : "";
        let actReplaced = false;
        if (act && crewLen >= 3 && /三人制|第三名/.test(act) && !/非 B 类|不满足/.test(r.text)) {
          act = "本班机组已 3 人，三人制要求已满足；核对该人员的搭组条件即可。";
          actReplaced = true;
        }
        return '<div class="hitcard ' + r.level + '">' +
          '<div class="hh"><em>' + (LV_TXT[r.level] || "提示") + "</em><b>" + U.esc(head) + "</b></div>" +
          '<div class="hl"><i>问题</i><span>' + U.esc(r.text) + "</span></div>" +
          (info && info.quote && !actReplaced ? '<div class="hl"><i>依据</i><span>' + U.esc(info.quote) + "</span></div>" : "") +
          (act ? '<div class="hl"><i>处理</i><span>' + U.esc(act) + "</span></div>" : "") +
          "</div>";
      }).join("");
    }).join("");
  }
  function verdictOf(f, scope) {
    const lv = levelOf(f, scope);
    if (lv === "red") return ["red", "红线：不得按当前机组搭配执行，须调整机组后重新审班。"];
    if (lv === "amber") return ["amber", (f.crew || []).length >= 3 ? "需核对：核对下列搭组条件后执行。" : "需核对：搭组条件未满足，先调整后执行。"];
    if (lv === "note") return ["note", "需提示：与机组核实，并提醒休息与外出纪律。"];
    if (lv === "yellow") return ["yellow", "需关注：无不符合项，留意下列提示。"];
    return ["ok", "未触发：无提示项。"];
  }

  function bindDrawer(A, scope, page) {
    const mask = U.el("div", "au-mask");
    const drawer = U.el("aside", "au-drawer");
    drawer.innerHTML = '<div class="dh"><div><h3 id="auDwT">—</h3><div class="meta" id="auDwM"></div></div><button class="x" id="auDwX" aria-label="关闭">×</button></div>' +
      '<div class="db" id="auDwB"></div><div class="df"><button class="btn" id="auDwAck" style="display:none">标记已阅</button><button class="btn ghost" id="auDwPair">核对本班搭组</button><button class="btn" id="auDwCopy">复制提示</button><button class="btn primary" id="auDwClose">关闭</button></div>';
    document.body.appendChild(mask);
    document.body.appendChild(drawer);
    const closeDw = function () { mask.classList.remove("on"); drawer.classList.remove("on"); };
    mask.onclick = closeDw;
    drawer.querySelector("#auDwX").onclick = closeDw;
    drawer.querySelector("#auDwClose").onclick = closeDw;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDw(); });

    function openRow(row) {
      const f = (A.flights || []).find((x) => x.row === row);
      if (!f) return;
      const v = verdictOf(f, scope);
      drawer.querySelector("#auDwT").textContent = f.fno || "备份组";
      drawer.querySelector("#auDwM").textContent = (f.route || "") + " · " + (f.dep || "") + "–" + (f.arr || "") + " · " + (f.fleet || "") + "/" + (f.tail || "") + " · " + f.crew.length + " 人";
      drawer.querySelector("#auDwB").innerHTML =
        '<div class="verdict ' + v[0] + '"><b>' + U.esc(v[1]) + "</b></div>" +
        focusWhoHtml(f) +
        '<div class="sec">机组（' + f.crew.length + " 人）</div>" +
        f.crew.map((c) => '<div class="pc"><div class="av">' + U.esc(c.name.slice(-2)) + '</div><div class="who"><b>' + U.esc(c.name) + '</b><span class="r">' + U.esc(crewLabel(c)) + "</span>" +
          '<div class="tg">' + (c.is55 ? "<i>55岁</i>" : "") + (c.is3 ? "<i>③ C类三人制</i>" : "") + ((c.zk || c.star) ? catChip(c) : "") +
          (c.cat3 ? "<i>Ⅲ类</i>" : "") + (c.zk ? "<i>" + U.esc(c.zk.level || "未定级") + "</i>" : (c.inLedger ? "<i>已建档</i>" : "<i>未建档</i>")) + "</div></div></div>").join("") +
        riskCardsHtml(f, scope);
      drawer.classList.add("on"); mask.classList.add("on");
      const ackBtn = drawer.querySelector("#auDwAck");
      if (ackBtn) {
        const acked = isAck(A, f, scope);
        const lvDw = levelOf(f, scope);
        ackBtn.style.display = lvDw === "amber" ? "" : "none";
        ackBtn.textContent = acked ? "撤销已阅" : "标记已阅";
        ackBtn.onclick = function () {
          toggleAckCloud(A, f, scope, !isAck(A, f, scope), function () { refreshAudit(A, scope, page); });
          closeDw();
        };
      }
      drawer.querySelector("#auDwPair").onclick = function () { closeDw(); go(U.hashFor("audit", { scope: scope, tab: "pair", day: A.date || "", a: f.crew[0] ? (f.crew[0].id || f.crew[0].name) : "", b: f.crew[1] ? (f.crew[1].id || f.crew[1].name) : "", c: f.crew[2] ? (f.crew[2].id || f.crew[2].name) : "" })); };
      drawer.querySelector("#auDwCopy").onclick = function () { copyFlight(f, scope); };
    }
    page.addEventListener("click", function (e) {
      const ak = e.target.closest("[data-ack]");
      if (ak) {
        e.preventDefault(); e.stopPropagation();
        const f = (A.flights || []).find((x) => x.row === +ak.getAttribute("data-ack"));
        if (f) toggleAckCloud(A, f, scope, !isAck(A, f, scope), function () { refreshAudit(A, scope, page); });
        return;
      }
      const st = e.target.closest("[data-row]"); if (st) { openRow(+st.getAttribute("data-row")); return; }
      const pr = e.target.closest("[data-prow]"); if (pr) { openRow(+pr.getAttribute("data-prow")); return; }
    });
  }

  /* 数据页的“审班数据源”卡片。
     登录用户（普通密码或管理员）：都能更换任务表、同步、推送、清除本机；
     只有管理员能清除云端，并多出“重点人员名单”的上传、替换、清除。 */
  function dataSourceCard(opts) {
    opts = opts || {};
    const box = U.el("div", "au-src");
    let A = load();
    let skipPull = false;

    function session() { return root.SZSession || null; }
    function isAdmin() {
      const SS = session();
      return !SS || !SS.isAdmin ? true : SS.isAdmin();
    }
    function toast(msg, bad) { if (opts.toast) opts.toast(msg, bad); }
    function unitStats() {
      const n = A ? unitFlights(A).length : 0;
      const c = A ? unitCrewCount(A) : 0;
      return n + " / " + c;
    }
    function storeDays() { return (A && A.days) || []; }
    function isMulti() { return storeDays().length > 1; }
    function totalFlights() {
      const ds = storeDays();
      if (!ds.length) return A && A.stats ? A.stats.flights || 0 : 0;
      return ds.reduce(function (n, d) { return n + ((d.stats || {}).flights || 0); }, 0);
    }
    function totalUnit() {
      return storeDays().reduce(function (n, d) { return n + unitFlights(d).length; }, 0);
    }
    function totalUnmatched() {
      const ds = storeDays();
      if (!ds.length) return A && A.stats ? A.stats.unmatched || 0 : 0;
      return ds.reduce(function (n, d) { return n + ((d.stats || {}).unmatched || 0); }, 0);
    }
    function totalStars() {
      const seen = {}, ds = storeDays();
      if (!ds.length) return A && A.stats ? A.stats.stars || 0 : 0;
      ds.forEach(function (d) {
        stars(d, "base").forEach(function (p) { seen[p.id || p.name] = 1; });
      });
      return Object.keys(seen).length;
    }
    function allCrew() {
      return storeDays().reduce(function (arr, d) {
        return arr.concat((d.flights || []).reduce(function (a, f) { return a.concat(f.crew || []); }, []));
      }, []);
    }
    function clockOf(iso) {
      try { return new Date(iso).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }); } catch (e) { return ""; }
    }
    function fullTime(iso) {
      if (!iso) return "—";
      try { return new Date(iso).toLocaleString("zh-CN", { hour12: false }); } catch (e) { return String(iso); }
    }

    /* 管理员专属：名单状态区（普通用户不渲染这一段，页面上不出现名单入口/人数/更新时间） */
    function focusHtml() {
      const F = root.SZFocusData;
      const store = F && F.load();
      const st = (store && store.stats) || null;
      const c = (st && st.cats) || {};
      const tag = !store ? "无名单" : (store.cloud ? "已发布云端" : "仅本机");
      const meta = store
        ? "更新 " + U.esc(fullTime(store.at || store.fetchedAt)) + " · " + U.esc(store.source || "重点人员名单") + " · 普通用户只能看到审班提示里的类别"
        : "尚未上传名单；上传后本机审班提示立即按新名单重算，并同步云端。";
      return '<div class="focus-admin"><div class="top"><div><div class="nm">重点人员名单（机密）<span class="tag' + (store ? " on" : "") + '">' + tag + "</span></div>" +
        '<div class="meta">' + meta + "</div></div>" +
        '<div class="acts"><button class="btn ghost" data-a="focusPull">同步</button>' +
        '<button class="btn" data-a="focusImport">' + (store ? "更换名单" : "上传名单") + "</button>" +
        (store && store.cloud ? '<button class="btn danger" data-a="focusClear">清除云端</button>' : "") + "</div></div>" +
        (st ? '<div class="stats"><div class="st"><span>在控人数</span><b>' + (st.people || 0) + " 人</b></div>" +
          '<div class="st"><span>作风类</span><b>' + (c["作风类"] || 0) + " 人</b></div>" +
          '<div class="st"><span>技术类</span><b>' + (c["技术类"] || 0) + " 人</b></div>" +
          '<div class="st"><span>三关 / 健康</span><b>' + (c["三关"] || 0) + " / " + (c["健康类"] || 0) + "</b></div></div>" : "") +
        '<div class="note">互斥统计只算作风类/技术类；三关只标注不加限制。名单不进入审班表本身，普通用户无法从这里导出名单。</div></div>';
    }

    function paint() {
      A = load();
      const admin = isAdmin();
      const st = A && A.stats ? A.stats : null;
      const shared = !!(A && A.sharedAt);
      const tag = A ? (shared ? "云端共享" : "本机 · 未同步") : "未导入";
      const meta = A
        ? "任务表日期 " + U.esc(dateRange(A) || "—") + (isMulti() ? " · 共 " + storeDays().length + " 天，导入后按天切换" : "") +
          " · " + (shared ? "全员更新 " + U.esc(clockOf(A.sharedAt)) + " · 所有登录者刷新可见" : "导入于 " + U.esc(A.importedAt || "—") + " · 仅本机，尚未推送")
        : "独立于人员台账：只影响审班提示，不改台账、预警和晋升数据。";
      const acts = '<button class="btn primary" data-a="import">' + (A ? "更换任务表" : "选择任务表") + "</button>" +
        '<button class="btn ghost" data-a="sync">同步</button>' +
        (A ? '<button class="btn" data-a="upload">推送</button>' +
          '<button class="btn ghost" data-a="view">查看提示</button>' +
          '<button class="btn ghost" data-a="clearLocal">清除本机</button>' +
          (admin ? '<button class="btn danger" data-a="clearCloud">清除云端</button>' : "")
          : "");
      const name = A ? U.esc(A.source || "飞行任务表.xlsx") : "未导入";
      const statsHtml = A ? '<div class="stats">' +
        '<div class="st"><span>' + (isMulti() ? "全基地（" + storeDays().length + " 天合计）" : "全基地") + '</span><b>' + totalFlights() + " 班</b></div>" +
        (hasLedger() ? '<div class="st"><span>本单位</span><b>' + (isMulti() ? totalUnit() + " 班" : unitStats()) + "</b></div>" : "") +
        '<div class="st"><span>重点人员（全基地）</span><b>' + totalStars() + " 人</b></div>" +
        '<div class="st"><span>未建档</span><b>' + totalUnmatched() + " 人</b></div></div>" : "";
      const note = "本机导入只保存在这台电脑；推送后所有登录者刷新可见。清除本机只影响这台电脑；清除云端不影响本机数据。" + (admin ? "重点人员名单由管理员维护。" : "");

      box.innerHTML = '<input type="file" data-file="audit" accept=".xlsx" style="display:none">' +
        '<input type="file" data-file="focus" accept=".xlsx" style="display:none">' +
        '<div class="top"><div><div class="nm">' + name + (A ? '<span class="tag on">' + tag + "</span>" : "") + "</div>" +
        '<div class="meta">' + meta + "</div></div>" +
        '<div class="acts">' + acts + "</div></div>" +
        statsHtml + '<div class="note">' + note + "</div>" +
        (admin ? focusHtml() : "");

      const file = box.querySelector('[data-file="audit"]');
      file.onchange = function () { if (file.files && file.files[0]) doImport(file.files[0]); };
      const ffile = box.querySelector('[data-file="focus"]');
      if (ffile) ffile.onchange = function () { if (ffile.files && ffile.files[0]) doFocusImport(ffile.files[0]); };
      const imp = box.querySelector('[data-a="import"]');
      if (imp) imp.onclick = function () { file.click(); };
      const finp = box.querySelector('[data-a="focusImport"]');
      if (finp) finp.onclick = function () { ffile.click(); };
      const fpull = box.querySelector('[data-a="focusPull"]');
      if (fpull) fpull.onclick = function () { doFocusPull(fpull); };
      const view = box.querySelector('[data-a="view"]');
      if (view) view.onclick = function () { location.hash = "#/audit"; };
      const sync = box.querySelector('[data-a="sync"]');
      if (sync) sync.onclick = function () { doSync(sync); };
      const upload = box.querySelector('[data-a="upload"]');
      if (upload) upload.onclick = function () {
        if (!A) return;
        const crew = allCrew();
        const hasStar = crew.some(function (c) { return c.star; });
        const hasZk = crew.some(function (c) { return c.zk; });
        if (hasStar && !hasZk) {
          toast("本机数据缺少关注类别，不能推送。请先点「同步」拉取云端版本，或重新导入最新任务表。", true);
          return;
        }
        const isShared = !!A.sharedAt;
        U.ask({
          title: isShared ? "重新推送到云端？" : "推送到云端？",
          desc: isShared
            ? "将用本机审班表覆盖云端当前版本，所有登录者刷新后看到新表。"
            : "推送后所有登录者刷新可见；本机导入不会自动推送。",
          options: [{ label: isShared ? "覆盖云端" : "推送", value: "ok" }]
        }).then(function (v) {
          if (v !== "ok") return;
          upload.disabled = true; upload.textContent = "推送中…";
          S.pushCloud(A).then(function () {
            A = load(); paint();
            toast("已推送云端：" + (dateRange(A) || "") + " · 共 " + totalFlights() + " 班");
            if (opts.onChange) opts.onChange(A);
          }).catch(function (e) {
            paint();
            toast("推送失败：" + (e && e.message ? e.message : e), true);
          });
        });
      };
      const clearLocal = box.querySelector('[data-a="clearLocal"]');
      if (clearLocal) clearLocal.onclick = function () {
        U.ask({
          title: "清除本机审班数据？",
          desc: "仅清除本机保存的审班表，云端共享不受影响；刷新页面后会重新从云端读取。人员台账、预警与晋升数据不受影响。",
          options: [{ label: "清除本机", value: "ok", kind: "danger" }]
        }).then(function (v) {
          if (v !== "ok") return;
          skipPull = true;
          S.clear(); clearAcks(); A = null; paint(); skipPull = false;
          toast(shared ? "本机已清除；云端仍保留" : "已清除本机审班数据");
          if (opts.onChange) opts.onChange();
        });
      };
      const clearCloud = box.querySelector('[data-a="clearCloud"]');
      if (clearCloud) clearCloud.onclick = function () {
        U.ask({
          title: "清除云端审班表？",
          desc: "清除后所有登录者刷新均无法看到云端审班表；本机数据保留，标记为“未同步”，可再次推送。人员台账、预警与晋升数据不受影响。",
          options: [{ label: "清除云端", value: "ok", kind: "danger" }]
        }).then(function (v) {
          if (v !== "ok") return;
          clearCloud.disabled = true; clearCloud.textContent = "清除中…";
          S.clearCloud().then(function () {
            clearAcks();
            A = load(); paint();
            toast("云端已清除；本机审班表仍保留");
            if (opts.onChange) opts.onChange(A);
          }).catch(function (e) {
            paint();
            toast("清除云端失败：" + (e && e.message ? e.message : e), true);
          });
        });
      };
      const focusClear = box.querySelector('[data-a="focusClear"]');
      if (focusClear) focusClear.onclick = function () {
        U.ask({
          title: "清除云端重点人员名单？",
          desc: "清除后所有登录者的审班提示不再带名单类别（台账已有的关注人员仍会提示）。本机名单与审班表保留。",
          options: [{ label: "清除云端名单", value: "ok", kind: "danger" }]
        }).then(function (v) {
          if (v !== "ok") return;
          doFocusClear(focusClear);
        });
      };
    }

    /* 管理员：手动从云端刷新名单（看拉到几人；出错时给出具体原因） */
    async function doFocusPull(btn) {
      const F = root.SZFocusData;
      if (!F || !F.pullCloud) return;
      if (btn) { btn.disabled = true; btn.textContent = "同步中…"; }
      try {
        const got = await F.pullCloud(false);
        if (!got) {
          paint();
          toast("云端还没有名单（" + (F.pullError ? F.pullError() : "空") + "）", true);
          return;
        }
        const fresh = S.load();
        if (fresh) A = fresh;
        paint();
        toast("已同步名单：" + (got.items ? got.items.length : 0) + " 人" + (fresh ? "，本机审班提示已按新名单重算" : ""));
      } catch (e) {
        paint();
        toast("同步名单失败：" + (e && e.message ? e.message : e), true);
      }
    }

    /* 管理员：上传/替换名单 → 发布到云端 → 本机审班提示按新名单重算并同步 */
    async function doFocusImport(file) {
      const F = root.SZFocusData;
      const btn = box.querySelector('[data-a="focusImport"]');
      if (btn) { btn.disabled = true; btn.textContent = "解析中…"; }
      try {
        const store = await F.parseFile(file);
        const st = store.stats || {};
        const c = st.cats || {};
        const v = await U.ask({
          title: "发布重点人员名单？",
          desc: "解析到 " + (st.people || 0) + " 人（作风 " + (c["作风类"] || 0) + " · 技术 " + (c["技术类"] || 0) +
            " · 三关 " + (c["三关"] || 0) + " · 健康 " + (c["健康类"] || 0) + (st.skipped ? "；跳过无员工号 " + st.skipped + " 行" : "") +
            "）。发布后普通用户只在审班提示里看到类别，看不到名单内容；本机审班提示会立即重算并同步云端。",
          options: [{ label: "发布到云端", value: "ok" }]
        });
        if (v !== "ok") { paint(); return; }
        await F.pushCloud(store);
        let resynced = false;
        try {
          const fresh = S.load();
          if (fresh) { await S.pushCloud(fresh); resynced = true; }
        } catch (e2) { resynced = false; }
        paint();
        toast("名单已发布：" + (st.people || 0) + " 人" + (resynced ? "，审班提示已按新名单重算并同步" : "；本机暂无需同步的审班表"));
      } catch (e) {
        paint();
        toast("名单处理失败：" + (e && e.message ? e.message : e), true);
      }
    }

    /* 管理员：清除云端名单 → 用台账兜底重算本机审班提示并同步 */
    async function doFocusClear(btn) {
      const F = root.SZFocusData;
      if (btn) { btn.disabled = true; btn.textContent = "清除中…"; }
      try {
        await F.clearCloud();
        let resynced = false;
        try {
          const fresh = S.load();
          if (fresh) { await S.pushCloud(fresh); resynced = true; }
        } catch (e2) { resynced = false; }
        paint();
        toast("云端名单已清除" + (resynced ? "，审班提示已按台账重算并同步" : ""));
      } catch (e) {
        paint();
        toast("清除名单失败：" + (e && e.message ? e.message : e), true);
      }
    }

    /* 普通用户：同步 = 云端精简名单 + 云端审班表 → 本机重算提示 */
    async function doSync(btn) {
      if (btn) { btn.disabled = true; btn.textContent = "同步中…"; }
      const SS = session();
      if (SS && SS.role && SS.role() === "local") {
        if (btn) { btn.disabled = false; btn.textContent = "同步"; }
        toast("本机 Excel 模式不能同步云端；请用密码登录后同步。", true);
        return;
      }
      try {
        const F = root.SZFocusData;
        if (F && F.pullCloud) await F.pullCloud(true);
        const d = await S.pullCloud();
        A = load();
        paint();
        if (d) toast("已同步最新审班提示" + (dateRange(d) ? "：" + dateRange(d) + (((d.days || []).length > 1) ? "，共 " + d.days.length + " 天" : "") : ""));
        else if (A) toast("云端暂无可同步的审班表，已显示本机版本");
        else toast("云端暂无审班表；请等管理员上传，或导入本机任务表。");
        if (opts.onChange) opts.onChange(A);
      } catch (e) {
        paint();
        toast("同步失败：" + (e && e.message ? e.message : e), true);
      }
    }

    async function doImport(file) {
      const btn = box.querySelector('[data-a="import"]');
      if (btn) { btn.disabled = true; btn.textContent = "解析中…"; }
      try {
        const d = await S.parseFile(file, root.DATA);
        clearAcks();
        S.save(d);
        paint();
        toast("已导入本机：" + (dateRange(d) || file.name) + " · 共 " + daysTotal(d) + " 班" + (((d.days || []).length > 1) ? "（" + d.days.length + " 天，可在顶部按天切换）" : "") + "；如需全员可见，点「推送」");
        if (opts.onChange) opts.onChange(d);
      } catch (e) {
        toast("审班表处理失败：" + (e && e.message ? e.message : e), true);
        paint();
      }
    }
    paint();
    // 身份是异步问服务端的：先按“普通”画（不闪管理员按钮），拿到角色再补画一次。
    if (session() && session().ensure) session().ensure().then(function () { paint(); });
    if (!skipPull && (!A || (A && A.sharedAt))) {
      if (S && S.pullCloud) S.pullCloud().then(function (d) { if (d) { A = d; paint(); } });
    }
    return box;
  }

  if (typeof window !== "undefined") window.addEventListener("hashchange", clearDrawers);

  root.SZAuditView = {
    render: renderTab,
    topbar: topbar,
    dataSourceCard: dataSourceCard,
    scope: scopeNow,
    catOf: catOf /* 纯函数，供回归测试校验类别识别；视图内部仍只用 catChip。 */,
    needText: needText, /* 纯函数，供回归测试校验“三人制要求/已满足”措辞 */
    /* 打印 / PDF：审班页改为发群卡片（打印时只输出这张图），不再打印整页长表 */
    printCard: function () {
      const st = load();
      if (!st) return false;
      try { openShare(dayAt(st, currentDayIndex(st)), scopeNow()); return true; } catch (e) { return false; }
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
