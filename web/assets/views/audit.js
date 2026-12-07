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
     依据 4.1：三新（新机长/新高阶/新改装）、技术、作风、综治、安全、三关（关注/关爱/关心）。 */
  const CATS = {
    sanxin: { key: "sanxin", label: "三新类", color: "#7F56D9", bg: "#F4F3FF", bd: "#D9D6FE" },
    jishu: { key: "jishu", label: "技术类", color: "#EAAA08", bg: "#FEFBE8", bd: "#FDE272" },
    zuofeng: { key: "zuofeng", label: "作风类", color: "#D92D20", bg: "#FEF3F2", bd: "#FECDCA" },
    zongzhi: { key: "zongzhi", label: "综治类", color: "#4D7C0F", bg: "#F7FEE7", bd: "#D9F99D" },
    anquan: { key: "anquan", label: "安全类", color: "#3538CD", bg: "#EEF4FF", bd: "#C7D7FE" },
    sanguan: { key: "sanguan", label: "三关类", color: "#DD2590", bg: "#FDF2FA", bd: "#FCCEEE" },
    other: { key: "other", label: "未分类", color: "#667085", bg: "#F2F4F7", bd: "#E4E7EC" }
  };
  const CAT_ORDER = ["sanxin", "jishu", "zuofeng", "zongzhi", "anquan", "sanguan", "other"];
  const FILTER_KEY = "sz_audit_filter_v1";
  function readFilter() {
    try { return JSON.parse(localStorage.getItem(FILTER_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveFilter(page) {
    try { localStorage.setItem(FILTER_KEY, JSON.stringify({ f: page.__filter || "focus", cat: page.__cat || "" })); } catch (e) {}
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
    else if (raw.indexOf("综治") >= 0) key = "zongzhi";
    else if (raw.indexOf("安全") >= 0) key = "anquan";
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
      ? "绿点为按当前时间推定，不代表实际完成；系统不记录、不跟踪实际状态。"
      : "任务表日期与当前审班日不一致，仅展示制度时限。") + "</div>";
    return html;
  }

  function load() { return S ? S.load() : null; }
  function scopeNow() {
    const q = U.qs ? U.qs() : {};
    if (q.scope === "unit" || q.scope === "base") return q.scope;
    try { const s = localStorage.getItem("sz_audit_scope_v1"); if (s === "unit" || s === "base") return s; } catch (e) {}
    return "unit";
  }
  function inScope(f) { return (f.crew || []).some((c) => c.inLedger); }
  function unitFlights(A) { return (A.flights || []).filter((f) => !f.backup && inScope(f)); }
  function baseFlights(A) { return (A.flights || []).filter((f) => !f.backup); }
  function viewFlights(A, scope) { return scope === "unit" ? unitFlights(A) : baseFlights(A); }
  function count(A, scope, lv) { return viewFlights(A, scope).filter((f) => f.level === lv).length; }
  function stars(A, scope) {
    const seen = new Set(), out = [];
    const all = scope === "unit" ? (A.flights || []).filter(inScope) : (A.flights || []);
    all.forEach((f) => (f.crew || []).forEach((c) => {
      if (!(c.zk || c.star)) return;
      if (scope === "unit" && !c.inLedger) return;
      const k = c.id || c.name;
      if (seen.has(k)) return;
      seen.add(k);
      out.push(Object.assign({}, c, { flight: f, cat: (c.zk && c.zk.cat) || "★未分类", lv: (c.zk && c.zk.level) || "" }));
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
  function gapCount(A, scope) { return viewFlights(A, scope).filter((f) => f.level === "amber" && f.crew.length < 3 && !isAck(A, f)).length; }
  function lvName(lv) { return lv === "red" ? "红线" : lv === "amber" ? "需三人制" : lv === "yellow" ? "提示" : "无提示"; }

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
  function isAck(A, f) { return f && f.level === "amber" && !!ackAll()[ackId(A, f)]; }
  function setAck(A, f, on) {
    if (!f || f.level !== "amber") return false;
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
  function toggleAckCloud(A, f, on, after) {
    if (!setAck(A, f, on)) return;
    if (after) after();
    if (S && S.pushAck) {
      S.pushAck(A.date, ackId(A, f), on).then(function (items) {
        applyCloudAcks(A.date, items);
        if (after) after();
      }).catch(function (e) { try { console.warn("[audit] 已阅云端同步失败", e); } catch (_) {} });
    }
  }
  function ackCount(A, scope) {
    return viewFlights(A, scope).filter((f) => isAck(A, f)).length;
  }
  function effCount(A, scope, lv) {
    return viewFlights(A, scope).filter((f) => f.level === lv && !isAck(A, f)).length;
  }
  function rankName(c) { return S ? S.rankName(c.rank) : (c.rankCn || c.rank); }
  function rankShort(c) { return S ? S.rankShort(c.rank) : (c.rank || "?"); }
  function fnoShort(f) {
    const nums = String(f.fno || "").split("/").filter(Boolean);
    let head = nums[0] || "";
    if (head && !/^[A-Z]{2}\d/.test(head)) head = "CZ" + head;
    const rest = nums.length - 1;
    return rest > 0 ? head + " +" + rest : head;
  }
  function uniqRisks(f) {
    const seen = {}, out = [];
    (f.risks || []).forEach((r) => {
      const k = r.rule || r.text;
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

  function riskHtml(f) {
    const rs = uniqRisks(f).slice(0, 2);
    if (!rs.length) return "";
    return '<div class="risk">' + rs.map((r) => '<div class="txt ' + (r.satisfied ? "sat" : "") + '"><i>' +
      (r.satisfied ? "✓" : f.level === "red" ? "✕" : "!") + "</i><span>" + U.esc(r.text) + "</span></div>").join("") + "</div>";
  }

  function stripHtml(f, scope, A) {
    const acked = isAck(A, f);
    const tags = [];
    if (f.intl) tags.push('<span class="au-tag intl">国际</span>');
    (f.special || []).forEach((s) => tags.push('<span class="au-tag sp">' + U.esc(s) + "</span>"));
    if ((f.segs || 1) >= 4) tags.push('<span class="au-tag hi">四段</span>');
    if (scope === "unit") {
      const n = (f.crew || []).filter((c) => c.inLedger).length;
      tags.push('<span class="au-tag unit">本分部 ' + n + "</span>");
    }
    const badge = acked ? "已阅" : f.level === "amber" && f.crew.length >= 3 ? "需核对" : lvName(f.level);
    return '<div class="au-strip ' + f.level + (acked ? " ack" : "") + (uniqRisks(f).length ? " has-risk" : "") + '" data-row="' + f.row + '" data-search="' +
      U.esc([f.fno, f.route, f.dep, (f.crew || []).map((c) => c.name).join(" ")].join(" ")) + '">' +
      '<div class="t">' + U.esc(f.dep || "--:--") + "<small>" + U.esc((f.arr || "").slice(0, 5)) + "</small></div>" +
      '<div class="fn" title="' + U.esc(f.fno + (f.route ? " · " + f.route : "")) + '">' + U.esc(fnoShort(f)) + "<small>" + U.esc((f.model || f.fleet || "") + " · " + (f.tail || "")) + "</small></div>" +
      '<div class="rt"><span>' + U.esc(f.route || (f.backup ? "备份组" : "")) + "</span>" + tags.join("") + "</div>" +
      '<div class="crew">' + (f.crew || []).map(crewCap).join("") + "</div>" +
      riskHtml(f) +
      '<div class="bd"><span class="au-badge ' + (acked ? "ack" : f.level) + '">' + badge + "</span>" +
      (f.level === "amber" ? '<button type="button" class="au-ack' + (acked ? " undo" : "") + '" data-ack="' + f.row + '">' + (acked ? "撤销" : "已阅") + "</button>" : "") +
      (uniqRisks(f).length > 2 ? '<span class="au-sat">+' + (uniqRisks(f).length - 2) + " 条</span>" : "") + "</div>" +
      "</div>";
  }

  function topbar() {
    const A = load();
    if (!A) return null;
    const cur = scopeNow();
    const u = unitFlights(A).length, b = baseFlights(A).length;
    const box = U.el("div", "au-topscope");
    box.innerHTML = '<span class="lb">视角</span>' +
      '<button type="button" data-top-scope="unit" class="' + (cur === "unit" ? "on" : "") + '">本单位 <b>' + u + "</b></button>" +
      '<button type="button" data-top-scope="base" class="' + (cur === "base" ? "on" : "") + '">全基地 <b>' + b + "</b></button>";
    box.querySelectorAll("button").forEach((btn) => {
      btn.onclick = function () {
        const s = btn.getAttribute("data-top-scope");
        try { localStorage.setItem("sz_audit_scope_v1", s); } catch (e) {}
        location.hash = U.hashFor("audit", { scope: s });
      };
    });
    return box;
  }

  function band(A, scope, stats) {
    const n = stats.flights, ppl = stats.stars;
    return '<div class="au-band"><div>' +
      '<div class="d">' + U.esc(A.date || "日期未识别") + "<small>" + U.esc(A.weekday || "") + "</small></div>" +
      '<div class="sub"><b>本基地 320/330</b><span>·</span><b>' + (scope === "unit" ? "本单位视角" : "全基地视角") + "</b>" +
      "<span>·</span>" + n + " 班 / " + stats.crew + " 人<span>·</span>任务表 " + U.esc(A.importedAt || "已导入") +
      '<span class="ro">只读 · 仅提示</span></div>' +
      "</div>" +
      '<div class="right"><div class="t">制度时限 19:00（参考）</div><div class="v">' + (scope === "unit" ? "本单位" : "全基地") +
      '</div><div class="n">' + U.esc(A.source || "") + "</div></div>" +
      "</div>";
  }

  function kpis(A, scope) {
    const red = effCount(A, scope, "red"), amb = effCount(A, scope, "amber"), yel = effCount(A, scope, "yellow");
    const ppl = stars(A, scope).length, gap = gapCount(A, scope), ack = ackCount(A, scope);
    return '<div class="au-kpis">' +
      '<div class="au-kpi red" data-kpi="red"><div class="lb">红线提示</div><div class="vv">' + red + '</div><div class="sb">需调整机组或增派人员</div></div>' +
      '<div class="au-kpi amber" data-kpi="amber"><div class="lb">需核对 / 需补人</div><div class="vv">' + amb + '</div><div class="sb">' + gap + " 班仅 2 人" + (ack ? " · 已阅 " + ack + " 班" : "") + "</div></div>" +
      '<div class="au-kpi info" data-kpi="star"><div class="lb">在班重点人员</div><div class="vv">' + ppl + '</div><div class="sb">' + (scope === "unit" ? "本分部" : "全基地") + "命中人员</div></div>" +
      "</div>" +
      '<div class="au-note"><b>信息提示，不作为运行依据。</b>本页不执行审批或放行，不替代天健/南航智飞；运行决策以公司手册与值班领导决定为准。<br><span class="acknote">联网登录时，“已阅”状态对所有登录者可见；本地模式仅在本机。</span></div>';
  }

  function banner(A, scope) {
    const n = viewFlights(A, scope).length, red = effCount(A, scope, "red"), amb = effCount(A, scope, "amber"), ppl = stars(A, scope).length, ack = ackCount(A, scope);
    const base = scope === "base";
    const tone = red ? "alert" : "clear";
    let sub;
    if (base) {
      sub = red
        ? "55 岁以上机长未搭配 B 类以上副驾驶。建议在 18:40 前调整，或增派 B 类以上副驾驶转三人制。"
        : (amb + " 班需核对，" + ppl + " 名重点人员。" + (ack ? "已阅 " + ack + " 班。" : ""));
    } else {
      const br = effCount(A, "base", "red");
      sub = (red ? "请优先处理红线；" : "") + amb + " 班需核对，" + ppl + " 名重点人员。" + (ack ? "已阅 " + ack + " 班。" : "") +
        (br ? "全基地另有 <b>" + br + "</b> 条红线，均未匹配到本单位机组；" : "全基地红线均未匹配到本单位机组；") +
        '<button type="button" class="link" data-goto-scope="base">查看全基地</button>';
    }
    return '<div class="au-banner ' + tone + '">' +
      '<span class="seal">' + (red ? "!" : "✓") + '</span>' +
      '<div class="bmain"><div class="hd"><span class="scope">' + (base ? "全基地" : "本单位视角") + '</span>' +
      '<span class="num">' + red + '</span><span class="u">条红线</span><span class="flights">' + n + ' 班</span></div>' +
      '<div class="sub">' + sub + '</div></div>' +
      '<button type="button" class="x" aria-label="收起">×</button></div>';
  }

  function baseFocus(A, scope) {
    const S = root.SZAuditData;
    const list = (S && S.focusList) ? S.focusList(root.DATA) : [];
    if (scope === "unit") return list.filter(function (x) { return x.inLedger; });
    return list;
  }

  function peopleHtml(A, scope) {
    const list = stars(A, scope);
    const base = baseFocus(A, scope);
    const onIds = new Set();
    list.forEach(function (p) { if (p.id) onIds.add(String(p.id)); if (p.name) onIds.add(String(p.name)); });
    const duty = function (x) { return onIds.has(String(x.id || x.name)); };
    const head = list.length
      ? '<div class="au-people">' + list.map((p) => {
        const cls = p.zk && p.zk.level === "重点关注" ? "p1" : "p2";
        const d = catOf(p), f = p.flight || {};
        return '<div class="au-pcard ' + cls + ' c-' + d.key + '" data-prow="' + f.row + '">' +
          '<div class="au-pav">' + U.esc(String(p.name || "").slice(-2)) + "</div>" +
          '<div class="who"><b>' + U.esc(p.name) + '</b>' + catChip(p) +
          '<div class="meta">' + U.esc(rankName(p)) + " · " + U.esc(fnoShort(f)) + " " + U.esc(f.dep || "") + " · " + (f.crew || []).length + " 人</div>" +
          '<div class="sug">' + U.esc(p.zk ? (p.zk.level || "未定级") : "排班表标★，级别待核") + "</div>" +
          "</div></div>";
      }).join("") + "</div>"
      : '<div class="au-empty" style="padding:18px">当前视角无重点人员</div>';
    const rows = base.map(function (x) {
      return '<div class="au-frow">' +
        '<b>' + U.esc(x.name) + "</b>" +
        '<span class="fc">' + U.esc(x.cat) + " · " + U.esc(x.level) + "</span>" +
        '<span class="fs ' + (duty(x) ? "on" : "") + '">' + (duty(x) ? "今日在班" : "未排班") + "</span>" +
        "</div>";
    }).join("");
    const detail = base.length
      ? '<details class="au-allfocus"><summary>基础表全部 ' + base.length + ' 人（含今日未排班）</summary>' +
        '<div class="au-flist">' + rows + "</div>" +
        '<div class="note">来源：数据源「重点人员管控」；与审班任务表按员工号、姓名匹配。</div></details>'
      : '<div class="note">未加载「重点人员管控」基础表。</div>';
    return head + detail;
  }

  function catLegend(A, scope, cat) {
    const list = stars(A, scope), cnt = {};
    list.forEach((p) => { const k = catOf(p).key; cnt[k] = (cnt[k] || 0) + 1; });
    return '<div class="au-catlegend"><span class="ttl">' + (scope === "unit" ? "本分部关注类别" : "基地关注类别") + '</span>' + CAT_ORDER.map((k) => {
      const d = CATS[k], n = cnt[k] || 0;
      return '<span class="ci c-' + k + (n ? "" : " zero") + (cat === k ? " on" : "") + '" data-cat="' + k + '" title="筛选：' + d.label + (k === "sanxin" ? "（新机长 / 新高阶机长 / 新改装）" : k === "sanguan" ? "（关注 / 关爱 / 关心）" : "") + '"><i></i>' + d.label + "<b>" + n + "</b></span>";
    }).join("") +
      '<span class="note">三新：新机长、新高阶机长、新改装；三关：关注、关爱、关心。多重身份按更具体类别着色。</span></div>';
  }

  function railHtml(A, scope) {
    const st = A.stats || {};
    const unitN = unitFlights(A).length, unitCrew = unitCrewCount(A);
    const matched = st.matched || 0, allCrew = st.uniqueCrew || 0;
    return '<aside class="au-rail">' +
      '<section class="au-card"><header><h4>审班时限参考</h4><span class="hint">参考</span></header><div class="body"><div class="au-time" id="auTimeBody">' +
      timeBody(A) + "</div></div></section>" +
      '<section class="au-card"><header><h4>' + (scope === "unit" ? "本单位重点人员" : "今日重点人员") + '</h4><span class="hint">' + stars(A, scope).length + " 人</span></header><div class=\"body\">" + peopleHtml(A, scope) + "</div></section>" +
      '<section class="au-card"><header><h4>数据体检</h4><span class="hint">任务表校验</span></header><div class="body"><div class="au-health">' +
      '<div class="row"><span>任务表日期</span><b>' + U.esc(A.date || "—") + "</b></div>" +
      '<div class="row"><span>全基地 / 本单位</span><b>' + (st.flights || 0) + " 班 / " + unitN + " 班</b></div>" +
      '<div class="row"><span>全基地 / 本单位机组</span><b>' + allCrew + " / " + unitCrew + " 人</b></div>" +
      '<div class="row"><span>台账命中</span><b>' + matched + " / " + allCrew + "</b></div>" +
      '<div class="row"><span>未建档</span><b>' + (st.unmatched || 0) + "</b></div>" +
      '<div class="row"><span>180 天名单</span><b>' + ((A.sheet2 || []).length) + " 人</b></div>" +
      '<div class="note">本单位按姓名与员工号匹配台账；未建档人员仅适用排班表通用规则，不判断关注级别与三新。审班数据独立存储，不参与台账预警。</div>' +
      "</div></div></section></aside>";
  }

  function todayHtml(A, scope) {
    return band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      kpis(A, scope) +
      '<div class="au-tabs"><button class="on" data-tab="today">今日提示</button><button data-tab="pair">搭组核查</button><button data-tab="kb">规则与依据</button></div>' +
      '<div class="au-toolbar"><div class="au-chips">' +
      '<button class="au-chip on" data-f="focus">待处理 <b>' + (effCount(A, scope, "red") + effCount(A, scope, "amber")) + "</b></button>" +
      '<button class="au-chip" data-f="all">全部 <b>' + viewFlights(A, scope).length + "</b></button>" +
      '<button class="au-chip red" data-f="red"><i class="dt r"></i>红线 <b>' + effCount(A, scope, "red") + "</b></button>" +
      '<button class="au-chip" data-f="star"><i class="dt"></i>重点人员 <b>' + stars(A, scope).length + "</b></button>" +
      (viewFlights(A, scope).filter(function (x) { return x.backup; }).length ? '<button class="au-chip" data-f="backup">备份 <b>' + viewFlights(A, scope).filter(function (x) { return x.backup; }).length + "</b></button>" : "") +
      '<button class="au-chip" data-f="ack">已阅 <b>' + ackCount(A, scope) + "</b></button>" +
      '</div><label class="au-search"><input type="search" id="auQ" placeholder="航班号 / 姓名 / 航段"></label><span class="au-sort">排序 风险优先 · 同级按起飞时间</span></div>' +
      '<div id="auBanner">' + banner(A, scope) + "</div>" +
      '<div id="auCatLegend"></div>' +
      '<div class="au-body"><div class="au-list" id="auList"></div>' + railHtml(A, scope) + "</div>";
  }

  function pairHtml(A, scope) {
    return band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      '<div class="au-tabs"><button data-tab="today">今日提示</button><button class="on" data-tab="pair">搭组核查</button><button data-tab="kb">规则与依据</button></div>' +
      '<div class="au-pair"><div class="au-pairbox"><div class="au-pick">' +
      '<select id="auA"></select><button class="sw" id="auSwap" title="交换">⇄</button><select id="auB"></select></div>' +
      '<div id="auVerdict"></div>' +
      '<div class="au-pairnote"><b>提示分档：</b>未触发提示、可以同飞（建议三人制）、可以同飞（建议核对）、存在搭组风险、数据不足。每条结论均可追溯至规则与条款原文。</div>' +
      '</div><div class="au-pairside"><div class="au-card"><header><h4>快速选择</h4><span class="hint">今日航班</span></header><div class="body"><div class="au-quick" id="auQuick"></div></div></div>' +
      '<div class="au-card"><header><h4>查看说明</h4></header><div class="body"><div class="au-pairnote">此处仅提示两人组合，不作批准或不批准结论。实际搭组按当天气象、运行要求与值班领导决定执行。</div></div></div></div></div>';
  }

  function kbHtml(A, scope) {
    return band(A, scope, { flights: viewFlights(A, scope).length, crew: scope === "unit" ? unitCrewCount(A) : crewCount(A, "base"), stars: stars(A, scope).length }) +
      '<div class="au-tabs"><button data-tab="today">今日提示</button><button data-tab="pair">搭组核查</button><button class="on" data-tab="kb">规则与依据</button></div>' +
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
      const waitText = "正在检查云端审班表…";
      const emptyText = "请先在「数据源」页的「审班数据源」导入本基地 320/330 飞行任务表（.xlsx）。文件仅在本机解析，可同步至云端；不影响人员台账、预警与晋升数据。";
      box.innerHTML = '<h3>尚未导入审班任务表</h3>' +
        '<p>' + waitText + '</p>' +
        '<div class="acts"><button class="btn primary" id="auGoData">导入审班数据</button><button class="btn" id="auGoHome">返回运行总览</button></div>';
      host.appendChild(box);
      const gd = box.querySelector("#auGoData"); if (gd) gd.onclick = () => { location.hash = "#/data"; };
      const gh = box.querySelector("#auGoHome"); if (gh) gh.onclick = () => { location.hash = "#/overview"; };
      if (S && S.pullCloud) S.pullCloud().then(function (d) {
        if (d) { render(host); return; }
        const p = box.querySelector("p"); if (p) p.textContent = emptyText;
      });
      return;
    }
    const scope = scopeNow();
    // 云端旧快照可能没带「重点人员管控」工作表：按需从台账接口补一次，再重绘。
    if (S && S.focusReady && S.ensureRaw && root.DATA && !S.focusReady(root.DATA) && !root.DATA.__focusTried) {
      S.ensureRaw(root.DATA).then(function () { if (host.isConnected) render(host); });
    }
    const page = U.el("div", "audit-page");
    page.innerHTML = todayHtml(A, scope);
    if (root.DATA && root.DATA.__focusTried && S && S.focusReady && !S.focusReady(root.DATA)) {
      const warn = U.el("div", "au-note");
      warn.innerHTML = "<b>当前台账未包含「重点人员管控」表。</b>重点人员分类与其他分部人员搭组提示无法显示；请重新推送整份 WPS 快照，或导入整份工作簿。";
      page.insertBefore(warn, page.firstChild);
    }
    host.appendChild(page);
    bind(A, scope, page);

    // 抽屉容器
    const mask = U.el("div", "au-mask");
    const drawer = U.el("aside", "au-drawer");
    drawer.innerHTML = '<div class="dh"><div><h3 id="auDwT">—</h3><div class="meta" id="auDwM"></div></div><button class="x" id="auDwX" aria-label="关闭">×</button></div>' +
      '<div class="db" id="auDwB"></div><div class="df"><button class="btn" id="auDwAck" style="display:none">标记已阅</button><button class="btn ghost" id="auDwPair">核对本班搭组</button><button class="btn" id="auDwCopy">复制提示</button><button class="btn primary" id="auDwClose">关闭</button></div>';
    document.body.appendChild(mask);
    document.body.appendChild(drawer);
    function closeDw() { mask.classList.remove("on"); drawer.classList.remove("on"); }
    mask.onclick = closeDw;
    drawer.querySelector("#auDwX").onclick = closeDw;
    drawer.querySelector("#auDwClose").onclick = closeDw;
    document.addEventListener("keydown", function escDw(e) { if (e.key === "Escape") closeDw(); });

    let cur = null;
    function refresh() {
      const rv = page.querySelector('[data-kpi="red"] .vv'); if (rv) rv.textContent = effCount(A, scope, "red");
      const av = page.querySelector('[data-kpi="amber"] .vv'); if (av) av.textContent = effCount(A, scope, "amber");
      const asb = page.querySelector('[data-kpi="amber"] .sb');
      if (asb) asb.textContent = gapCount(A, scope) + " 班当前仅 2 人" + (ackCount(A, scope) ? " · 已阅 " + ackCount(A, scope) + " 班" : "");
      const bn = page.querySelector("#auBanner"); if (bn) bn.innerHTML = banner(A, scope);
      const pairs = {
        focus: effCount(A, scope, "red") + effCount(A, scope, "amber"),
        all: viewFlights(A, scope).length,
        red: effCount(A, scope, "red"),
        star: stars(A, scope).length,
        ack: ackCount(A, scope)
      };
      Object.keys(pairs).forEach(function (k) {
        const b = page.querySelector('[data-f="' + k + '"] b'); if (b) b.textContent = pairs[k];
      });
      paintList(A, scope, page);
    }
    function toggleAck(f, on) {
      toggleAckCloud(A, f, on, refresh);
      if (cur && cur.row === f.row) closeDw();
    }
    function openRow(row) {
      const f = (A.flights || []).find((x) => x.row === row);
      if (!f) return;
      cur = f;
      const v = f.level === "red" ? ["red", "✕ 存在搭组风险", (uniqRisks(f)[0] || {}).text || "触发红线规则，建议调整机组或增派人员。"]
        : f.level === "amber" ? ["amber", "△ 需人工核对", (uniqRisks(f)[0] || {}).text || "触发橙线规则，建议补足人数或增派人员后复核。"]
          : f.level === "yellow" ? ["yellow", "○ 未触发限制，附提示", (uniqRisks(f)[0] || {}).text || "有提示项，建议在班前提示中注明。"]
            : ["ok", "✓ 未触发提示", "未触发红线/橙线规则，仍需按当天气象与运行要求复核。"];
      drawer.querySelector("#auDwT").textContent = f.fno || "备份组";
      drawer.querySelector("#auDwM").textContent = (f.route || "") + " · " + (f.dep || "") + "–" + (f.arr || "") + " · " + (f.fleet || "") + "/" + (f.tail || "") + " · " + f.crew.length + " 人";
      drawer.querySelector("#auDwB").innerHTML =
        '<div class="verdict ' + v[0] + '"><b>' + v[1] + "</b><span>" + U.esc(v[2]) + "</span></div>" +
        '<div class="sec">机组 · ' + f.crew.length + " 人</div>" +
        f.crew.map((c) => '<div class="pc"><div class="av">' + U.esc(c.name.slice(-2)) + '</div><div class="who"><b>' + U.esc(c.name) + '</b><span class="r">' + U.esc(rankName(c)) + "</span>" +
          '<div class="tg">' + (c.is55 ? "<i>55岁</i>" : "") + (c.is3 ? "<i>③ C类三人制</i>" : "") + ((c.zk || c.star) ? catChip(c) : "") +
          (c.cat3 ? "<i>Ⅲ类</i>" : "") + (c.zk ? "<i>" + U.esc(c.zk.level || "未定级") + "</i>" : (c.inLedger ? "<i>已建档</i>" : "<i>未建档</i>")) + "</div></div></div>").join("") +
        (uniqRisks(f).length ? '<div class="sec">提示依据</div>' + uniqRisks(f).map((r) => '<div class="hit"><b>' + U.esc(r.text) + "</b>" +
          (r.rule ? '<span class="cl">规则 ' + U.esc(r.rule) + (r.clause ? " · 条款 " + U.esc(r.clause) : "") + "</span>" : "") + "</div>").join("") : "") +
        '<div class="sec">条款原文</div><div class="quote">' + U.esc(clauseFor(f)) + "</div>";
      drawer.classList.add("on"); mask.classList.add("on");
      const ackBtn = drawer.querySelector("#auDwAck");
      if (ackBtn) {
        const acked = isAck(A, f);
        ackBtn.style.display = f.level === "amber" ? "" : "none";
        ackBtn.textContent = acked ? "撤销已阅" : "标记已阅";
        ackBtn.onclick = function () { toggleAck(f, !acked); };
      }
      drawer.querySelector("#auDwPair").onclick = function () { closeDw(); goPair(f); };
      drawer.querySelector("#auDwCopy").onclick = function () { copyFlight(f); };
    }
    page.addEventListener("click", function (e) {
      const ak = e.target.closest("[data-ack]");
      if (ak) {
        e.preventDefault(); e.stopPropagation();
        const f = (A.flights || []).find((x) => x.row === +ak.getAttribute("data-ack"));
        if (f) toggleAck(f, !isAck(A, f));
        return;
      }
      const st = e.target.closest("[data-row]"); if (st) { openRow(+st.getAttribute("data-row")); return; }
      const pr = e.target.closest("[data-prow]"); if (pr) { openRow(+pr.getAttribute("data-prow")); return; }
      const kp = e.target.closest("[data-kpi]"); if (kp) { setFilter(page, kp.getAttribute("data-kpi")); return; }
      const gs = e.target.closest("[data-goto-scope]"); if (gs) { setScope(gs.getAttribute("data-goto-scope")); return; }
      const tb = e.target.closest("[data-tab]"); if (tb) { goTab(tb.getAttribute("data-tab")); return; }
      const x = e.target.closest(".au-banner .x"); if (x) { const b = x.closest(".au-banner"); if (b) b.remove(); }
    });
    bindList(A, scope, page);
  }

  function bind(A, scope, page) {
    const tb = page.querySelector(".au-tabs");
    function goTab(tab) {
      if (tab === "today") { location.hash = U.hashFor("audit", { scope: scope }); return; }
      location.hash = U.hashFor("audit", { scope: scope, tab: tab });
    }
    function setScope(s) {
      try { localStorage.setItem("sz_audit_scope_v1", s); } catch (e) {}
      location.hash = U.hashFor("audit", { scope: s, tab: tabNow() });
    }
    if (tb) tb.addEventListener("click", function () {});
    page.__goTab = goTab;
    page.__setScope = setScope;
  }

  function bindList(A, scope, page) {
    const q = page.querySelector("#auQ");
    if (q) q.oninput = function () { paintList(A, scope, page); };
    const saved = readFilter();
    page.__filter = saved.f || "focus";
    page.__cat = saved.cat || "";
    if (page.__cat) page.__filter = "star";
    if (page.__filter === "ack" && ackCount(A, scope) === 0) {
      page.__filter = "focus";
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
        if (t === "today") location.hash = U.hashFor("audit", { scope: scope });
        else location.hash = U.hashFor("audit", { scope: scope, tab: t });
      };
    });
    page.querySelectorAll("[data-goto-scope]").forEach((b) => {
      b.onclick = function () {
        const s = b.getAttribute("data-goto-scope");
        try { localStorage.setItem("sz_audit_scope_v1", s); } catch (e) {}
        location.hash = U.hashFor("audit", { scope: s });
      };
    });
  }

  function refreshAudit(A, scope, page) {
    if (page.__filter === "ack" && ackCount(A, scope) === 0) {
      page.__filter = "focus";
      page.querySelectorAll("[data-f]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-f") === "focus"); });
      saveFilter(page);
    }
    const rv = page.querySelector('[data-kpi="red"] .vv'); if (rv) rv.textContent = effCount(A, scope, "red");
    const av = page.querySelector('[data-kpi="amber"] .vv'); if (av) av.textContent = effCount(A, scope, "amber");
    const asb = page.querySelector('[data-kpi="amber"] .sb');
    if (asb) asb.textContent = gapCount(A, scope) + " 班当前仅 2 人" + (ackCount(A, scope) ? " · 已阅 " + ackCount(A, scope) + " 班" : "");
    const bn = page.querySelector("#auBanner"); if (bn) bn.innerHTML = banner(A, scope);
    const pairs = {
      focus: effCount(A, scope, "red") + effCount(A, scope, "amber"),
      all: viewFlights(A, scope).length,
      red: effCount(A, scope, "red"),
      star: stars(A, scope).length,
      ack: ackCount(A, scope)
    };
    Object.keys(pairs).forEach(function (k) {
      const b = page.querySelector('[data-f="' + k + '"] b'); if (b) b.textContent = pairs[k];
    });
    paintList(A, scope, page);
  }

  function paintList(A, scope, page) {    const host = page.querySelector("#auList");
    if (!host) return;
    const f = page.__filter || "focus";
    const q = String((page.querySelector("#auQ") || {}).value || "").trim().toLowerCase();
    let arr = viewFlights(A, scope);
    if (f === "focus") arr = arr.filter((x) => x.level === "red" || (x.level === "amber" && !isAck(A, x)));
    else if (f === "red") arr = arr.filter((x) => x.level === "red");
    else if (f === "ack") arr = arr.filter((x) => isAck(A, x));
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
      const w = { red: 0, amber: 1, yellow: 2, ok: 3 };
      return (w[a.level] - w[b.level]) || String(a.dep).localeCompare(String(b.dep));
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
    host.innerHTML = arr.map((x) => stripHtml(x, scope, A)).join("") || '<div class="au-empty">无匹配航班</div>';
  }

  function clauseFor(f) {
    const K = root.SZAUDIT_KB;
    const r = uniqRisks(f)[0];
    if (r && K && K.sections) {
      const parts = String(r.clause || "").split(".");
      for (let n = parts.length; n > 0; n--) {
        const key = parts.slice(0, n).join(".");
        const sec = K.sections.find((s) => String(s.id) === key);
        if (sec && (sec.text || (sec.paras && sec.paras.length))) return sec.text || sec.paras.join("\n");
      }
      const sec = K.sections.find((s) => s.id === r.clause);
      if (sec) return sec.text || (sec.paras || []).join("\n");
    }
    return "规则来自《飞行部三级审班管理规定》（2026-11-16 修订）。";
  }

  function copyFlight(f) {
    const lines = ["【审班提示 · 仅参考】", (f.fno || "") + " " + (f.route || "") + " " + (f.dep || "") + "–" + (f.arr || ""),
      "机组：" + f.crew.map((c) => c.name + "(" + rankName(c) + ")").join("、")];
    uniqRisks(f).forEach((r) => lines.push((r.level === "red" ? "红线：" : "提示：") + r.text));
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

  function goPair(f) {
    const a = f.crew[0], b = f.crew[1];
    const cur = scopeNow();
    location.hash = U.hashFor("audit", { scope: cur, tab: "pair", a: a ? (a.id || a.name) : "", b: b ? (b.id || b.name) : "" });
  }

  function paintPair(A, scope, page) {
    const crew = (S ? S.uniqueCrew(A) : []);
    const q = U.qs();
    const a0 = q.a || "", b0 = q.b || "";
    const first = viewFlights(A, scope).find((f) => f.level === "red")
      || viewFlights(A, scope).find((f) => f.level === "amber" && f.crew.length < 3)
      || viewFlights(A, scope).find((f) => f.crew.length >= 2)
      || viewFlights(A, scope)[0];
    const da = a0 || (first && first.crew[0] && (first.crew[0].id || first.crew[0].name)) || (crew[0] && (crew[0].id || crew[0].name));
    const db = b0 || (first && first.crew[1] && (first.crew[1].id || first.crew[1].name)) || (crew[1] && (crew[1].id || crew[1].name));
    const sa = page.querySelector("#auA"), sb = page.querySelector("#auB");
    if (!sa || !sb) return;
    const opt = (c) => '<option value="' + U.esc(c.id || c.name) + '">' + U.esc(c.name) + "（" + U.esc(rankName(c)) + "）" + (c.zk ? " · " + U.esc(catOf(c).label) : "") + "</option>";
    sa.innerHTML = '<option value="">选择第一人</option>' + crew.map(opt).join("");
    sb.innerHTML = '<option value="">选择第二人</option>' + crew.map(opt).join("");
    if (da) sa.value = da; if (db) sb.value = db;
    const map = {};
    crew.forEach((c) => { map[c.id || c.name] = c; });
    function draw() {
      const a = map[sa.value], b = map[sb.value];
      const v = S.evaluatePair(a, b);
      const box = page.querySelector("#auVerdict");
      box.className = "au-verdict " + (v.level || "unknown");
      box.innerHTML = "<h4>" + U.esc(v.tag) + "</h4><div class=\"who\">" + (a ? U.esc(a.name) + "（" + U.esc(rankName(a)) + "）" : "—") + " 与 " +
        (b ? U.esc(b.name) + "（" + U.esc(rankName(b)) + "）" : "—") + "</div>" +
        (v.reasons.length ? "<ul>" + v.reasons.map((r) => "<li>" + U.esc(r.text) + "<span style=\"display:block;font-size:10px;color:#98A2B3\">条款 " + U.esc(r.clause) + "</span></li>").join("") + "</ul>" : "") +
        '<div class="cl">不构成审批或放行；实际搭组按当天气象、运行要求与值班领导决定。</div>';
    }
    sa.onchange = draw; sb.onchange = draw;
    const sw = page.querySelector("#auSwap");
    if (sw) sw.onclick = function () { const t = sa.value; sa.value = sb.value; sb.value = t; draw(); };
    const quick = page.querySelector("#auQuick");
    if (quick) {
      const gaps = viewFlights(A, scope).filter((f) => f.level === "red" || (f.level === "amber" && f.crew.length < 3)).slice(0, 4);
      quick.innerHTML = gaps.map((f) => '<button type="button" data-qa="' + U.esc(f.crew[0].id || f.crew[0].name) + '" data-qb="' + U.esc((f.crew[1] || f.crew[0]).id || (f.crew[1] || f.crew[0]).name) + '">' + U.esc(f.fno) + " · " + f.crew.map((c) => c.name).join(" / ") + "</button>").join("") || '<div class="au-pairnote">今日无缺员航班。</div>';
      quick.querySelectorAll("[data-qa]").forEach((btn) => {
        btn.onclick = function () { sa.value = btn.getAttribute("data-qa"); sb.value = btn.getAttribute("data-qb"); draw(); };
      });
    }
    /* 今日搭组：按航班列出机长/副驾组合与判定，点行载入上方核查 */
    let listBox = page.querySelector("#auPairList");
    if (!listBox) {
      const wrap = U.el("div", "au-card au-pairlist");
      wrap.innerHTML = '<header><h4>今日搭组</h4><span class="hint">点击一行载入上方核查</span></header><div class="body"><div id="auPairList"></div></div>';
      const pair = page.querySelector(".au-pair");
      if (pair) pair.parentNode.insertBefore(wrap, pair.nextSibling);
      listBox = wrap.querySelector("#auPairList");
    }
    if (listBox && root.SZAuditData) {
      const rowsP = viewFlights(A, scope).map(function (f) {
        const capt = (f.crew || []).filter(function (c) { return /^(CAP|CAT)/.test(c.rank || ""); })[0];
        const fo = (f.crew || []).filter(function (c) { return /^FO/.test(c.rank || ""); })[0];
        const v = capt && fo ? S.evaluatePair(capt, fo) : { level: "unknown", tag: "数据不足" };
        return { f: f, capt: capt, fo: fo, v: v };
      }).filter(function (r) { return r.capt || r.fo; });
      const lv = function (x) { return x === "red" ? "red" : x === "amber" ? "amber" : x === "yellow" ? "yellow" : x === "unknown" ? "ack" : "ok"; };
      listBox.innerHTML = '<table class="au-rules au-pairs"><thead><tr><th>时间</th><th>航班</th><th>机长</th><th>副驾</th><th>判定</th></tr></thead><tbody>' +
        rowsP.map(function (r) {
          return '<tr data-qa="' + U.esc((r.capt || r.fo).id || (r.capt || r.fo).name) + '" data-qb="' + U.esc((r.fo || r.capt).id || (r.fo || r.capt).name) + '">' +
            '<td class="c">' + U.esc(r.f.dep || "") + "</td>" +
            "<td>" + U.esc(fnoShort(r.f)) + "</td>" +
            "<td>" + (r.capt ? U.esc(r.capt.name) : '<span class="mini gray">—</span>') + "</td>" +
            "<td>" + (r.fo ? U.esc(r.fo.name) : '<span class="mini gray">—</span>') + "</td>" +
            '<td><span class="au-badge ' + lv(r.v.level) + '">' + U.esc(r.v.tag || "") + "</span></td></tr>";
        }).join("") + "</tbody></table>";
      listBox.querySelectorAll("tr[data-qa]").forEach(function (tr) {
        tr.onclick = function () {
          sa.value = tr.getAttribute("data-qa"); sb.value = tr.getAttribute("data-qb");
          draw();
          const top = page.querySelector(".au-pair");
          if (top) top.scrollIntoView({ behavior: "smooth", block: "start" });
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
      box.innerHTML = '<table class="au-rules"><thead><tr><th>规则</th><th>级别</th><th>主题</th><th>触发条件 / 建议</th><th>条款</th></tr></thead><tbody>' +
        rows.map((r) => "<tr><td class=\"c\">" + U.esc(r.id) + "</td><td><span class=\"lv " + U.esc(r.level) + "\">" + U.esc(r.level === "red" ? "红线" : r.level === "amber" ? "需核对" : r.level === "yellow" ? "提示" : "参考") + "</span></td><td>" + U.esc(r.title) + "</td><td>" + U.esc(r.trigger || "") + (r.action ? '<div style="color:#667085;margin-top:2px">建议：' + U.esc(r.action) + "</div>" : "") + '</td><td class="c">' + U.esc(r.clause || "") + "</td></tr>").join("") +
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
    const A = load();
    if (!A) return render(host);
    const scope = scopeNow();
    const q = U.qs();
    const tab = q.tab === "pair" || q.tab === "kb" ? q.tab : "today";
    host.innerHTML = "";
    const page = U.el("div", "audit-page");
    page.innerHTML = tab === "pair" ? pairHtml(A, scope) : tab === "kb" ? kbHtml(A, scope) : todayHtml(A, scope);
    host.appendChild(page);
    if (tab === "today") {
      bindList(A, scope, page); bindDrawer(A, scope, page); startClock(page, A);
      if (S && S.pullAcks) S.pullAcks().then(function (d) {
        if (!d || !d.items) return;
        if (String(d.date || "") !== String(A.date || "")) return;
        applyCloudAcks(A.date, d.items);
        if (document.body.contains(page)) refreshAudit(A, scope, page);
      });
    }    else if (tab === "pair") { paintPair(A, scope, page); page.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => go(tabToHash(b.getAttribute("data-tab"), scope)); }); }
    else { paintKB(A, page); page.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => go(tabToHash(b.getAttribute("data-tab"), scope)); }); }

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

  function tabToHash(tab, scope) {
    return tab === "today" ? U.hashFor("audit", { scope: scope }) : U.hashFor("audit", { scope: scope, tab: tab });
  }
  function go(h) { location.hash = h; }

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
      const v = f.level === "red" ? ["red", "✕ 存在搭组风险", (uniqRisks(f)[0] || {}).text || "触发红线规则，建议调整机组或增派人员。"]
        : f.level === "amber" ? ["amber", "△ 需人工核对", (uniqRisks(f)[0] || {}).text || "触发橙线规则，建议补足人数或增派人员后复核。"]
          : f.level === "yellow" ? ["yellow", "○ 未触发限制，附提示", (uniqRisks(f)[0] || {}).text || "有提示项，建议在班前提示中注明。"]
            : ["ok", "✓ 未触发提示", "未触发红线/橙线规则，仍需按当天气象与运行要求复核。"];
      drawer.querySelector("#auDwT").textContent = f.fno || "备份组";
      drawer.querySelector("#auDwM").textContent = (f.route || "") + " · " + (f.dep || "") + "–" + (f.arr || "") + " · " + (f.fleet || "") + "/" + (f.tail || "") + " · " + f.crew.length + " 人";
      drawer.querySelector("#auDwB").innerHTML =
        '<div class="verdict ' + v[0] + '"><b>' + v[1] + "</b><span>" + U.esc(v[2]) + "</span></div>" +
        '<div class="sec">机组 · ' + f.crew.length + " 人</div>" +
        f.crew.map((c) => '<div class="pc"><div class="av">' + U.esc(c.name.slice(-2)) + '</div><div class="who"><b>' + U.esc(c.name) + '</b><span class="r">' + U.esc(rankName(c)) + "</span>" +
          '<div class="tg">' + (c.is55 ? "<i>55岁</i>" : "") + (c.is3 ? "<i>③ C类三人制</i>" : "") + ((c.zk || c.star) ? catChip(c) : "") +
          (c.cat3 ? "<i>Ⅲ类</i>" : "") + (c.zk ? "<i>" + U.esc(c.zk.level || "未定级") + "</i>" : (c.inLedger ? "<i>已建档</i>" : "<i>未建档</i>")) + "</div></div></div>").join("") +
        (uniqRisks(f).length ? '<div class="sec">提示依据</div>' + uniqRisks(f).map((r) => '<div class="hit"><b>' + U.esc(r.text) + "</b>" +
          (r.rule ? '<span class="cl">规则 ' + U.esc(r.rule) + (r.clause ? " · 条款 " + U.esc(r.clause) : "") + "</span>" : "") + "</div>").join("") : "") +
        '<div class="sec">条款原文</div><div class="quote">' + U.esc(clauseFor(f)) + "</div>";
      drawer.classList.add("on"); mask.classList.add("on");
      const ackBtn = drawer.querySelector("#auDwAck");
      if (ackBtn) {
        const acked = isAck(A, f);
        ackBtn.style.display = f.level === "amber" ? "" : "none";
        ackBtn.textContent = acked ? "撤销已阅" : "标记已阅";
        ackBtn.onclick = function () {
          toggleAckCloud(A, f, !isAck(A, f), function () { refreshAudit(A, scope, page); });
          closeDw();
        };
      }
      drawer.querySelector("#auDwPair").onclick = function () { closeDw(); go(U.hashFor("audit", { scope: scope, tab: "pair", a: f.crew[0] ? (f.crew[0].id || f.crew[0].name) : "", b: f.crew[1] ? (f.crew[1].id || f.crew[1].name) : "" })); };
      drawer.querySelector("#auDwCopy").onclick = function () { copyFlight(f); };
    }
    page.addEventListener("click", function (e) {
      const ak = e.target.closest("[data-ack]");
      if (ak) {
        e.preventDefault(); e.stopPropagation();
        const f = (A.flights || []).find((x) => x.row === +ak.getAttribute("data-ack"));
        if (f) toggleAckCloud(A, f, !isAck(A, f), function () { refreshAudit(A, scope, page); });
        return;
      }
      const st = e.target.closest("[data-row]"); if (st) { openRow(+st.getAttribute("data-row")); return; }
      const pr = e.target.closest("[data-prow]"); if (pr) { openRow(+pr.getAttribute("data-prow")); return; }
      const kp = e.target.closest("[data-kpi]");
      if (kp) {
        const k = kp.getAttribute("data-kpi");
        const f = k === "star" ? "star" : k === "red" ? "red" : "focus";
        page.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("on", x.getAttribute("data-f") === f));
        page.__filter = f; paintList(A, scope, page); return;
      }
      const x = e.target.closest(".au-banner .x"); if (x) { const b = x.closest(".au-banner"); if (b) b.remove(); }
    });
  }

  /* 数据页的“审班数据源”卡片。
     普通用户：只有「同步」「清除」两个按钮（名单与云端发布都由管理员做，普通连人数/更新时间都看不到）。
     管理员：保留导入/上传云端/清除云端，另加“重点人员名单”的上传、替换、清除。 */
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
        '<div class="acts"><button class="btn ghost" data-a="focusPull">从云端刷新</button>' +
        '<button class="btn" data-a="focusImport">' + (store ? "替换名单" : "上传名单") + "</button>" +
        (store && store.cloud ? '<button class="btn danger" data-a="focusClear">清除云端名单</button>' : "") + "</div></div>" +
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
      const meta = admin
        ? (A
          ? "任务表日期 " + U.esc(A.date || "—") + " · " + (shared ? "全员更新 " + U.esc(clockOf(A.sharedAt)) + " · 所有登录者刷新可见" : "导入于 " + U.esc(A.importedAt || "—") + " · 仅本机，尚未同步")
          : "独立于人员台账：只影响审班提示，不改台账、预警和晋升数据。")
        : (A
          ? "任务表日期 " + U.esc(A.date || "—") + " · " + (shared ? "已同步全员版本" : "本机导入")
          : "尚未同步。点「同步」获取管理员发布的最新审班提示。");
      const acts = admin
        ? (A ? '<button class="btn ghost" data-a="view">查看审班提示</button>' +
            '<button class="btn" data-a="upload">' + (shared ? "重新上传云端" : "上传云端") + '</button>' +
            '<button class="btn ghost" data-a="clearLocal">清除本地</button>' +
            '<button class="btn danger" data-a="clearCloud">清除云端</button>' : "") +
          '<button class="btn primary" data-a="import">' + (A ? "重新导入" : "导入审班表") + "</button>"
        : '<button class="btn primary" data-a="sync">同步</button>' +
          '<button class="btn ghost" data-a="clearLocal">清除</button>';
      const name = admin
        ? (A ? U.esc(A.source || "飞行任务表.xlsx") : "未导入")
        : "审班提示";
      const statsHtml = A ? '<div class="stats">' +
        '<div class="st"><span>全基地</span><b>' + (st.flights || 0) + " 班</b></div>" +
        '<div class="st"><span>本单位</span><b>' + unitStats() + "</b></div>" +
        (admin ? '<div class="st"><span>重点人员（全基地）</span><b>' + (st.stars || 0) + " 人</b></div>" : "") +
        '<div class="st"><span>未建档</span><b>' + (st.unmatched || 0) + " 人</b></div></div>" : "";
      const note = admin
        ? "本机导入仅保存在本机；上传云端后所有登录者可查看。清除本地仅影响本机；清除云端不影响本机数据。"
        : "审班提示是只读的：同步获取全员最新版本，清除只影响本机。名单由管理员维护。";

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
        const crew = (A.flights || []).reduce(function (n, f) { return n.concat(f.crew || []); }, []);
        const hasStar = crew.some(function (c) { return c.star; });
        const hasZk = crew.some(function (c) { return c.zk; });
        if (hasStar && !hasZk) {
          toast("本机数据缺少关注类别，无法覆盖云端。请刷新页面从云端同步，或重新导入最新任务表。", true);
          return;
        }
        const isShared = !!A.sharedAt;
        U.ask({
          title: isShared ? "重新上传云端？" : "上传到云端？",
          desc: isShared
            ? "将用本机审班表覆盖云端当前版本，所有登录者刷新后看到新表。"
            : "上传后所有登录者刷新可见；本机导入不会自动上传。",
          options: [{ label: isShared ? "覆盖云端" : "上传云端", value: "ok" }]
        }).then(function (v) {
          if (v !== "ok") return;
          upload.disabled = true; upload.textContent = "上传中…";
          S.pushCloud(A).then(function () {
            A = load(); paint();
            toast("已上传云端：" + (A.date || "") + " · " + (A.stats ? A.stats.flights : 0) + " 班");
            if (opts.onChange) opts.onChange(A);
          }).catch(function (e) {
            paint();
            toast("上传云端失败：" + (e && e.message ? e.message : e), true);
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
          desc: "清除后所有登录者刷新均无法看到云端审班表；本机数据保留，标记为“未同步”，可再次上传。人员台账、预警与晋升数据不受影响。",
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
      if (btn) { btn.disabled = true; btn.textContent = "刷新中…"; }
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
        toast("已从云端刷新名单：" + (got.items ? got.items.length : 0) + " 人" + (fresh ? "，本机审班提示已按新名单重算" : ""));
      } catch (e) {
        paint();
        toast("刷新名单失败：" + (e && e.message ? e.message : e), true);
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
        if (d) toast("已同步最新审班提示" + (d.date ? "：" + d.date : ""));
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
        toast("已导入本机：" + (d.date || file.name) + " · " + d.stats.flights + " 班" + (isAdmin() ? "；如需全员可见，请上传云端" : ""));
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
    scope: scopeNow
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
