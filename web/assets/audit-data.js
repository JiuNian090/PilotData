/* 审班提示数据层：解析本基地 320/330 飞行任务表（打印版 Sheet1 + 180 天 Sheet2），
   结合人员台账与重点人员名单（管理员上传、云端广播精简版）生成只读提示。
   本文件只做“数据 + 规则”，不做审批、不记录结论；审班表本身仍在本机解析。 */
(function (root) {
  "use strict";

  const KEY = "sz_audit_roster_v1";
  const VERSION = 1;

  const INTL = new Set(("SIN BKK KUL CGK SGN HAN ICN BNE SUB TVL MNL HKG MFM TPE NRT KIX HND " +
    "SYD MEL AKL DXB DOH LHR CDG FRA AMS LAX SFO YVR JFK RUH PQC DPS PNH RGN VTE DEL BOM CCU " +
    "MLE TAS ALA IST CAI ADD NBO JNB GRU MEX SCL LIM BOG PTY CUN HAV SDQ PUJ BGI GIG EZE MVD " +
    "ASU VVI UIO GYE CTA").split(/\s+/).filter(Boolean));
  const SPECIAL3 = { DLU: "大理", LJG: "丽江", DLC: "大连", JHG: "西双版纳" };
  const WATCH_AP = {
    GYS: { name: "广元", min: 4 }, YIW: { name: "义乌", min: 4 }, LHW: { name: "兰州", min: 4 },
    ZGC: { name: "兰州", min: 4 }, WMT: { name: "茅台", min: 5 }, ZUMT: { name: "茅台", min: 5 }
  };
  const CAP_LEVEL = { CAPA1: 1, CAPA: 2, CAPB: 3, CAPZ: 2, CAPC: 3, CAPD: 4, CAPE: 5, CAPF: 6, CAPTA: 7, CAPTB: 7, CAPTC: 7, CATE: 7 };
  const FO_LEVEL = { FOA1: 1, FOA2: 2, FOB: 3, FOC: 4, FOD: 5, FOE: 6, FOS: 6 };
  const RANK_NAME = {
    CAPZ: "Z类机长", CAPA: "A类机长", CAPA1: "A1类机长", CAPB: "B类机长", CAPTB: "B类教员",
    CAPC: "C类机长", CAPD: "D类机长", CAPE: "E类机长", CAPF: "F类机长", CATE: "C类教员",
    CAPTZ: "Z类机长", CAPTA: "A类机长", CAPTA1: "A1类机长",
    CAPTC: "C类机长", CAPTD: "D类机长", CAPTE: "E类机长", CAPTF: "F类机长",
    FOA1: "A1类副驾", FOA2: "A2类副驾", FOB: "B类副驾", FOC: "C类副驾",
    FOD: "D类副驾", FOE: "E类副驾", FOS: "S类副驾",
    CAPT: "机长（未标类）", CAP: "机长（未标类）", FOX: "副驾（未标类）"
  };
  /* 台账「晋升」阶段：副驾驶 A1→A2→B→C→D→E，机长 A→C→D→E→F，教员单独一级。
     等级数字越大越资深，「B 类以上副驾」= 数字 ≥ 3（D、E 类也满足）。
     顺序来自台账的晋升路径规则（web/assets/lifecycle.js 的 STAGES 表），这里只做刻度。 */
  const FO_STAGE = { CP_A1: 1, CP_A2: 2, CP_B: 3, CP_C: 4, CP_D: 5, CP_E: 6 };
  const CAP_STAGE = { CAP_Z: 2, CAP_A: 2, CAP_C: 3, CAP_D: 4, CAP_E: 5, CAP_F: 6, INS: 7 };
  const STAGE_NAME = {
    STU: "学员", CP_A1: "A1 类副驾驶", CP_A2: "A2 类副驾驶", CP_B: "B 类副驾驶",
    CP_C: "C 类副驾驶", CP_D: "D 类副驾驶", CP_E: "E 类副驾驶",
    CAP_Z: "Z 类机长", CAP_A: "A 类机长", CAP_C: "C 类机长",
    CAP_D: "D 类机长", CAP_E: "E 类机长", CAP_F: "F 类机长", INS: "教员"
  };
  /* 排班表括号里直接写着阶段（329:CAPD / 329:FOD / 329:FOA2 …），
     优先用这一份；表里没写阶段时，才退回台账人员的晋升阶段。 */
  function rankStage(rank) {
    const r = String(rank || "");
    if (!r) return "";
    if (/^(CAPTB|CATE|CAPTC|CAPTA)$/.test(r)) return "INS";
    let m = /^CAP([A-Z])\d?$/.exec(r);
    if (m) {
      const c = m[1];
      if (c === "Z") return "CAP_Z";
      if (c === "A" || c === "B") return "CAP_A";
      if ("CDEF".indexOf(c) >= 0) return "CAP_" + c;
      return "";
    }
    m = /^FO([A-E])(\d?)$/.exec(r);
    if (m) return "CP_" + m[1] + (m[2] || "");
    if (/^FOS/.test(r)) return "CP_E";
    return "";
  }
  const ROLE_CN = { capt: "机长", fo: "一副", so: "二副/观察员" };
  const CREW_RE = /\[(\d{5,7})\]\s*([^\(\s]+)\s*\(([^\)]*)\)/g;
  const REQ3 = /三人制|55\s*岁|C 类机长|4 段|国际|19:00/;

  function s(v) { return v === null || v === undefined ? "" : String(v).trim(); }
  /* 条款号只有一个来源：audit-kb.js（由 docs/kb/audit 的 JSON 生成）。
     以前这里每个 add() 还各带一个手写条款号（A08 写 3.1.2、A02 写 4.2.5），
     与知识库（A08=2.4.1.1、A02=4.2）分叉，页面上“条款 3.1.2”和“查看原文 2.4.1.1”对不上。 */
  function clauseOf(rule) {
    const KB = root.SZAUDIT_KB;
    const list = (KB && KB.rules) || [];
    for (let i = 0; i < list.length; i++) if (list[i].id === rule) return list[i].clause || "";
    return "";
  }

  /* 规则元数据（标题/触发/要求原文/处置动作）只从知识库取，视图不再自己拼依据。 */
  function ruleInfo(id) {
    const list = (root.SZAUDIT_KB && root.SZAUDIT_KB.rules) || [];
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function rankName(code) { return RANK_NAME[code] || code || "等级未知"; }
  function rankShort(code) {
    const r = code || "";
    if (r === "CAPTB") return "B教";
    if (r === "CATE" || r === "CAPTC") return "C教";
    if (r === "CAPTA") return "A教";
    if (r === "CAPZ") return "Z";
    if (r === "CAPA1") return "A1";
    if (r === "CAPA") return "A";
    if (r === "CAPB") return "B";
    if (/^CAP[C-F]$/.test(r)) return r.slice(-1);
    if (/^CAP/.test(r)) return "机长";
    if (r === "FOA1") return "A1";
    if (r === "FOA2") return "A2";
    if (/^FO[B-ES]$/.test(r)) return r.slice(-1);
    if (/^FO/.test(r)) return "副驾";
    if (r === "CAPT" || r === "CAP") return "机长";
    return r || "?";
  }
  /* 机组职责按排班表里的出现顺序定：第 1 人机长、第 2 人一副、第 3 人起二副/观察员。
     （打印表不写职责，但行文顺序固定是这个顺序；标签里的 CAP/FO 只作兜底。） */
  function crewRole(c) {
    if (!c) return "";
    return c.roleCn || (c.role === "capt" ? "机长" : c.role === "fo" ? "一副" : c.role === "so" ? "二副/观察员" : "");
  }
  /* 标签里的阶段就代表职责：CAPx/教员 是机长，FOx 是副驾驶；
     所以第 3、4 位不一定是观察员——国际长航线常是两套班组（两机长两副驾）换班飞。 */
  function isCapTag(c) { return /^(CAP|CAT)/.test(String((c && c.rank) || "")); }
  function isFOTag(c) { return /^FO/.test(String((c && c.rank) || "")); }
  function splitCrew(crew) {
    const caps = crew.filter(isCapTag);
    const fos = crew.filter(isFOTag);
    if (!caps.length && crew.length) caps.push(crew[0]);
    if (!fos.length) crew.forEach(function (c, i) { if (i > 0) fos.push(c); });
    return { caps: caps, fos: fos };
  }
  function gradeNames(list) { return list.map(function (c) { return c.name + "（" + gradeName(c) + "）"; }).join("、"); }
  /* 晋升等级优先取排班表括号里的阶段（CAPx/FOx），表里没写时才退回台账人员的晋升阶段。 */
  function gradeName(c) {
    if (!c) return "等级未知";
    return c.stageLabel || STAGE_NAME[c.stage] || rankName(c.rank);
  }
  function foLevelOf(c) {
    if (!c) return 0;
    if (FO_STAGE[c.stage]) return FO_STAGE[c.stage];
    return FO_LEVEL[c.rank] || 0;
  }
  function capLevelOf(c) {
    if (!c) return 0;
    if (CAP_STAGE[c.stage]) return CAP_STAGE[c.stage];
    return CAP_LEVEL[c.rank] || 0;
  }
  function weekdayCn(date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || "");
    if (!m) return "";
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return "周" + "日一二三四五六".charAt(d.getDay());
  }
  function nowStamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  /* ---------- 台账上下文：人员 + 重点人员管控 ---------- */
  function focusTable(D) {
    const raw = D && D.raw && D.raw["重点人员管控"];
    return raw && !Array.isArray(raw) && Array.isArray(raw.rows) ? raw : null;
  }

  function focusReady(D) {
    const raw = focusTable(D);
    if (!raw || !raw.rows.length) return false;
    return (raw.cols || []).indexOf("关注类别") >= 0;
  }

  function focusList(D) {
    const t = focusTable(D);
    if (!t) return [];
    const cols = t.cols || [];
    const idx = (name) => cols.indexOf(name);
    const iName = idx("姓名"), iId = idx("员工号"), iCat = idx("关注类别"), iLv = idx("关注级别");
    const iReason = idx("具体原因"), iGrade = idx("技术等级"), iOut = idx("退出时间");
    const peopleById = new Set(), peopleByName = new Set();
    ((D && D.people) || []).forEach(function (p) {
      if (!p) return;
      if (p.id) peopleById.add(String(p.id));
      if (p.name) peopleByName.add(String(p.name));
    });
    const seen = new Set(), out = [];
    (t.rows || []).forEach(function (r) {
      if (!Array.isArray(r)) return;
      const name = s(r[iName]);
      if (!name) return;
      if (iOut >= 0 && s(r[iOut])) return;
      const id = s(r[iId]);
      const key = id || name;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        id: id, name: name,
        cat: s(r[iCat]) || "未分类",
        level: s(r[iLv]) || "未定级",
        reason: s(r[iReason]),
        grade: s(r[iGrade]),
        inLedger: !!(id && peopleById.has(id)) || peopleByName.has(name)
      });
    });
    return out;
  }

  /* ---------- 重点人员名单（管理员上传，云端只广播精简版） ---------- */
  /* 名单条目形如 {id,name,dept,cats:[{k,l}]}；台账里的 zk 可能是老格式 {cat,level}。
     两种都归一到 cats 再用，「作风类/技术类」才算互斥，「健康类」才谈三人制。 */
  function zkCats(z) {
    if (!z) return [];
    if (Array.isArray(z.cats) && z.cats.length) return z.cats;
    const t = s(z.cat);
    if (!t || t === "未分类") return [];
    return t.split(/[、,，/]/).map(s).filter(Boolean).map(function (k) { return { k: k, l: s(z.level) }; });
  }
  function zkExclusive(z) {
    return zkCats(z).some(function (c) { return c.k === "作风类" || c.k === "技术类"; });
  }
  function zkCatText(z) {
    const ks = zkCats(z).map(function (c) { return c.k; });
    return ks.length ? ks.join("、") : (z && z.cat) || "未分类";
  }
  /* 知识库 4.2：一般/高度关注的作风类、高度关注的健康类 → 需三人制；预防类不触发 */
  function zkNeeds3(z) {
    return zkCats(z).some(function (c) {
      if (c.k === "作风类") return /高度关注|一般关注/.test(s(c.l));
      if (c.k === "健康类") return /高度关注/.test(s(c.l));
      return false;
    });
  }
  function rosterItems() {
    try {
      const F = root.SZFocusData;
      if (!F || typeof F.load !== "function") return [];
      const store = F.load();
      return (store && Array.isArray(store.items)) ? store.items : [];
    } catch (e) { return []; }
  }
  function rosterZk(it, base) {
    const cats = (it.cats || []).map(function (c) { return { k: s(c.k), l: s(c.l) }; });
    const first = cats[0] || { k: "未分类", l: "未定级" };
    return {
      cat: cats.length ? cats.map(function (c) { return c.k; }).join("、") : "未分类",
      level: first.l || "未定级",
      reason: (base && base.reason) || "",
      grade: (base && base.grade) || "",
      cats: cats,
      dept: s(it.dept),
      fromRoster: true
    };
  }

  function context(D) {
    const peopleById = new Map(), byName = new Map(), dupName = new Set();
    ((D && D.people) || []).forEach((p) => {
      if (!p) return;
      if (p.id) peopleById.set(String(p.id), p);
      const n = s(p.name);
      if (!n) return;
      if (byName.has(n)) dupName.add(n); else byName.set(n, p);
    });
    dupName.forEach((n) => byName.delete(n));

    const zkById = new Map(), zkByName = new Map();
    // 审班只看管理员上传的基地名单；分部台账（重点人员管控表）不并入，
    // 台账关注信息只在「重点人员关注」页展示，避免两套口径互相打架。
    rosterItems().forEach(function (it) {
      const id = s(it.id), name = s(it.name);
      if (!id && !name) return;
      const z = rosterZk(it, null);
      if (id) zkById.set(id, z);
      if (name) zkByName.set(name, z);
    });
    return { peopleById, byName, zkById, zkByName };
  }

  function matchPerson(id, name, ctx) {
    const p = (id && ctx.peopleById.get(String(id))) || (name && ctx.byName.get(name)) || null;
    const z = (id && ctx.zkById.get(String(id))) || (name && ctx.zkByName.get(name)) || null;
    return { p, z };
  }

  /* 云端/旧缓存里的 DATA 可能没带 raw 工作表；导入前按需从 /api/ledger 补齐。 */
  async function ensureRaw(D) {
    if (!D) return D;
    D.__focusTried = true;
    if (focusReady(D)) return D;
    try {
      if (typeof fetch !== "function" || !root.SZIngest || !root.SZRaw) return D;
      const res = await fetch("/api/ledger", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return D;
      const snap = await res.json();
      const parsed = root.SZIngest.run((snap && snap.sheets) || []);
      if (parsed && parsed.ok) {
        D.raw = D.raw || {};
        Object.assign(D.raw, root.SZRaw.pick(parsed.tables));
      }
    } catch (e) { /* 离线/未登录时保持原样，由调用方提示 */ }
    return D;
  }

  /* ---------- 解析 ---------- */
  function parseTags(tag) {
    const out = {
      is3: tag.indexOf("③") >= 0,
      is55: tag.indexOf("55岁") >= 0,
      star: tag.indexOf("★") >= 0,
      cat3: /Ⅲ类|III类/.test(tag),
      i4: /I4|I5/.test(tag),
      rank: ""
    };
    let m = /(329|330)\s*:\s*([A-Z0-9]+)/.exec(tag);
    if (m) out.rank = m[2];
    if (!out.rank) {
      m = /\b(CAPT[A-Z0-9]*|FO[A-Z0-9]*)\b/.exec(tag);
      if (m) out.rank = m[1];
    }
    if (!out.rank) {
      if (/F\s*\/\s*O|副驾/.test(tag)) out.rank = "FOX";
      else if (/机长|教员/.test(tag)) out.rank = "CAPT";
    }
    return out;
  }

  function parseCrew(text, ctx) {
    const crew = [];
    const re = new RegExp(CREW_RE.source, "g");
    let m;
    while ((m = re.exec(String(text || "")))) {
      const id = m[1], name = m[2], tag = m[3];
      const t = parseTags(tag);
      const { p, z } = matchPerson(id, name, ctx);
      const stKey = rankStage(t.rank) || (p && p.stage) || "";
      const stLabel = STAGE_NAME[stKey] || (p && p.stageLabel) || "";
      crew.push({
        id: id, name: name, rank: t.rank, rankCn: rankName(t.rank),
        stage: stKey, stageLabel: stLabel,
        is3: t.is3,
        /* 台账年龄 ≥55 也算“55 岁以上机长”，排班表未标 55岁 时不会漏判。 */
        is55: t.is55 || !!(p && typeof p.age === "number" && p.age >= 55),
        star: t.star, cat3: t.cat3, i4: t.i4,
        grade: (p && p.gradeRaw) || (z && z.grade) || "",
        inLedger: !!p, zk: z
      });
    }
    crew.forEach(function (c, i) {
      c.pos = i;
      c.role = i === 0 ? "capt" : i === 1 ? "fo" : "so";
      c.roleCn = ROLE_CN[c.role];
    });
    return crew;
  }

  function pad2(n) { return String(n).length < 2 ? "0" + n : String(n); }
  function isoDate(y, m, d) {
    y = +y; m = +m; d = +d;
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return "";
    return y + "-" + pad2(m) + "-" + pad2(d);
  }
  function todayDate() {
    const d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  /* 工作表里可能写 2026-12-05、2026/12/05、2026年12月5日；只有月日时按文件年份/当前日期补年。 */
  function yearForMonth(month, hint) {
    if (hint) return +hint;
    const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
    if (month === 12 && m <= 2) return y - 1;
    if (month === 1 && m === 12) return y + 1;
    return y;
  }
  function dateInText(v, yearHint) {
    const t = s(v);
    let m = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/.exec(t);
    if (m) return isoDate(m[1], m[2], m[3]);
    m = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(t);
    if (m) return isoDate(yearForMonth(+m[1], yearHint), m[1], m[2]);
    return "";
  }
  function fileYear(name) {
    const m = /(20\d{2})/.exec(s(name));
    return m ? +m[1] : 0;
  }
  function parseDate(rows, yearHint) {
    for (let r = 0; r < Math.min(6, rows.length); r++) {
      for (const c of rows[r] || []) {
        const found = dateInText(c, yearHint);
        if (found) return found;
      }
    }
    return "";
  }
  function dateFromSheetName(name, yearHint) {
    const t = s(name);
    let m = /(20\d{2})\D{0,4}(\d{1,2})\D{1,4}(\d{1,2})/.exec(t);
    if (m) return isoDate(m[1], m[2], m[3]);
    m = /^(\d{1,2})\s*[.\-/月]\s*(\d{1,2})\s*日?$/.exec(t);
    if (m) return isoDate(yearForMonth(+m[1], yearHint), m[1], m[2]);
    return "";
  }
  function workbookYear(list) {
    for (const sh of list || []) {
      const d = parseDate((sh && sh.rows) || [], 0);
      if (d) return +d.slice(0, 4);
    }
    return 0;
  }
  function hasCrewRows(sh) {
    return ((sh && sh.rows) || []).some(function (row) {
      return (row || []).some(function (c) { return /\[\d{5,7}\]/.test(s(c)); });
    });
  }
  function is180Sheet(sh) {
    /* 只有同时出现「员工号/姓名/180天」表头才算名单表；
       日表标题里偶尔会写“180天未飞人员提示”，不能因此把整张日表跳过。 */
    const rows = ((sh && sh.rows) || []).slice(0, 8);
    let has180 = false, hasId = false, hasName = false;
    rows.forEach(function (r) {
      (r || []).forEach(function (c) {
        const t = s(c);
        if (/180\s*天/.test(t)) has180 = true;
        if (/员工号/.test(t)) hasId = true;
        if (/^姓名$/.test(t)) hasName = true;
      });
    });
    return has180 && hasId && hasName;
  }
  function findSheet2(list) {
    for (const sh of list || []) if (is180Sheet(sh)) return sh;
    /* 没有“180 天”表头时，只把第二张且不含机组行的表当名单表；
       多日工作簿的第二张表就是第二天，不能误当名单。 */
    const second = (list || [])[1];
    if (second && !hasCrewRows(second)) return second;
    return null;
  }
  function defaultDayIndex(days) {
    const list = days || [];
    const today = todayDate();
    for (let i = 0; i < list.length; i++) if (list[i].date === today) return i;
    const dated = [];
    list.forEach(function (d, i) { if (d.date) dated.push({ d: d, i: i }); });
    if (!dated.length) return 0;
    dated.sort(function (a, b) { return a.d.date < b.d.date ? -1 : a.d.date > b.d.date ? 1 : 0; });
    for (let j = 0; j < dated.length; j++) if (dated[j].d.date > today) return dated[j].i;
    return dated[dated.length - 1].i;
  }
  /* 地址栏 ?day= 支持完整日期或 #序号；没写时按“今天 → 最近将来 → 最近过去”选。 */
  function pickDayIndex(store, key) {
    const days = (store && store.days) || [];
    if (!days.length) return 0;
    const k = s(key);
    if (k) {
      for (let i = 0; i < days.length; i++) if (days[i].date && days[i].date === k) return i;
      const m = /^#?(\d+)$/.exec(k);
      if (m) { const i = +m[1]; if (i >= 0 && i < days.length) return i; }
    }
    return defaultDayIndex(days);
  }

  function parseDayFlights(rows, ctx) {
    const flights = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || [];
      const a = s(row[0]).replace(/\r/g, ""), b = s(row[1]).replace(/\r/g, ""), c = s(row[2]);
      if (!c) continue;
      if (!/\[\d{5,7}\]/.test(c)) continue;
      const al = a.split(/\n+/).map(s).filter(Boolean);
      const bl = b.split(/\n+/).map(s).filter(Boolean);
      if (!al.length || !bl.length) continue;
      const fleet = al[0], tail = al[al.length - 1];
      const model = al.length >= 3 ? al[1] : "";
      const fno = bl[0] || "";
      const backup = /备份/.test(fno) || /备份/.test(a);
      let dep = "", arr = "", route = "", times = "";
      if (backup) {
        times = bl[1] || "";
        const tm = times.match(/\d{1,2}:\d{2}/g) || [];
        dep = tm[0] || ""; arr = tm[1] || "";
      } else {
        times = bl[1] || "";
        const tm = times.match(/\d{1,2}:\d{2}/g) || [];
        dep = tm[0] || ""; arr = tm[tm.length - 1] || "";
        route = (bl[bl.length - 1] || "").replace(/-{2,}/g, "-");
      }
      const aps = route.match(/[A-Z]{3}/g) || [];
      /* 驻外过夜：航段最后落点不是本基地（SZX），机组当天不返回，按外站过夜提示安全与外出纪律。 */
      const from = aps[0] || "";
      const to = aps[aps.length - 1] || "";
      const layover = !backup && aps.length > 1 && !!to && to !== "SZX";
      /* 驻外过夜回程：从外站飞回 SZX（机组在外站过了一夜）。
         发群提醒按「回程航班」提醒航前准备，别把出港过夜当成回程。 */
      const ret = !backup && !!from && from !== "SZX" && to === "SZX";
      const segs = backup ? 0 : (fno.indexOf("/") >= 0 ? fno.split("/").length : 1);
      const intl = aps.some((ap) => INTL.has(ap));
      const special = [];
      aps.forEach((ap) => { if (SPECIAL3[ap] && special.indexOf(SPECIAL3[ap]) < 0) special.push(SPECIAL3[ap]); });
      const watchAps = [];
      aps.forEach((ap) => { if (WATCH_AP[ap] && !watchAps.some((x) => x.code === ap)) watchAps.push({ code: ap, name: WATCH_AP[ap].name, min: WATCH_AP[ap].min }); });
      const crew = parseCrew(c, ctx);
      if (!crew.length) continue;
      flights.push({
        row: i + 1, backup: backup, fleet: fleet, model: model, tail: tail, fno: fno,
        dep: dep, arr: arr, route: route, segs: segs, intl: intl,
        from: from, to: to, layover: layover, ret: ret,
        special: special, watchAps: watchAps, crew: crew, risks: [], level: "ok"
      });
    }
    return flights;
  }

  /* 每天一个工作表（也可只有一天）：逐表解析，180 天名单单独取，最后按天汇总。
     顶层 date/flights/stats 仍指向默认日，旧客户端与云端校验保持兼容。 */
  function parseSheets(sheets, D, fileName) {
    const list = (sheets && sheets.list) || [];
    if (!list.length) throw new Error("工作簿里没有工作表");
    const ctx = context(D || {});
    const sh2 = findSheet2(list);
    const yearHint = fileYear(fileName) || workbookYear(list);
    const days = [];
    list.forEach(function (sh) {
      if (!sh || !hasCrewRows(sh)) return;
      const rows = sh.rows || [];
      const flights = parseDayFlights(rows, ctx);
      if (!flights.length) return;
      const date = parseDate(rows, yearHint) || dateFromSheetName(sh.name, yearHint) || "";
      days.push({ date: date, weekday: weekdayCn(date), sheet: s(sh.name), flights: flights, stats: null });
    });
    if (!days.length) throw new Error("没有识别到机组行，请确认是“飞行任务表”工作簿（每天一个工作表，或打印版 Sheet1）");

    // 180 天名单：按员工号/姓名匹配到每一天的机组
    const days180 = [];
    if (sh2) {
      const r2 = sh2.rows || [];
      const head = (r2[0] || []).map(s);
      const find = function (re) { for (let i = 0; i < head.length; i++) if (re.test(head[i])) return i; return -1; };
      const ic = find(/员工号/), iname = find(/^姓名$/), iair = find(/180\s*天/);
      (r2.slice(1)).forEach((r) => {
        const id = ic >= 0 ? s(r[ic]) : "", name = iname >= 0 ? s(r[iname]) : "", air = iair >= 0 ? s(r[iair]) : "";
        if (id || name) days180.push({ id: id, name: name, airport: air });
      });
    }
    days.forEach(function (day) {
      day.flights.forEach(function (f) {
        f.crew.forEach(function (c) {
          const hit = days180.find((d) => (d.id && d.id === c.id) || (!d.id && d.name === c.name));
          if (hit) c.days180 = hit.airport || "是";
        });
      });
    });

    days.forEach(function (day) {
      evaluate(day.flights);
      day.stats = stats(day);
    });
    const def = days[defaultDayIndex(days)];
    const data = {
      v: VERSION, date: def.date || "", weekday: def.weekday || "", source: fileName || "飞行任务表.xlsx",
      importedAt: nowStamp(), flights: def.flights,
      sheet2: days180, days: days, dayCount: days.length
    };
    data.stats = stats(data);
    return data;
  }

  /* ---------- 规则 ---------- */
  function evaluate(flights) {
    flights.forEach((f) => {
      const risks = [];
      const add = (level, text, rule, who) => risks.push({ level: level, text: text, rule: rule, clause: clauseOf(rule), who: who || [] });
      const crew = f.crew;
      /* 机长/副驾按标签里的阶段认（CAPx 机长、FOx 副驾），缺标签时才按顺序兜底。
         国际长航线可能是 4 人两套班组，第 3、4 位不一定是观察员。 */
      const split = splitCrew(crew);
      const caps = split.caps;
      const fos = split.fos;
      const zkCrew = crew.filter((c) => c.zk);
      // 互斥只数「作风类/技术类」：三关、健康类不是“最多 1 名”的管控口径。
      const zkExcl = zkCrew.filter((c) => zkExclusive(c.zk));

      if (!f.backup) {
        /* 重点人员类提示统一为「需关注」（黄），不再进「待处理」；
           待处理只保留红线/需核对/需提示，重点人员只在「重点人员」筛选里看。 */
        if (zkExcl.length >= 2) add("yellow", "同组 " + zkExcl.length + " 名关注人员，超过每套机组最多 1 名", "A01", zkExcl.map((c) => c.name));
        zkCrew.forEach((c) => {
          const need3 = zkNeeds3(c.zk);
          /* 第二名机长/教员同机，等同加强机组：三人制口径视为已满足，不再要求凑第 3 人。 */
          const met = need3 && (crew.length >= 3 || caps.length >= 2);
          const head = c.name + "·" + zkCatText(c.zk) + "·" + (c.zk.level || "未定级");
          add("yellow", head + "，关注人员搭组" + (need3 && !met ? "，需三人制" : (met ? "（三人制已满足）" : "")), "A02", [c.name]);
        });
        crew.filter((c) => c.star && !c.zk).forEach((c) => {
          add("yellow", c.name + " 排班表标★，关注类别未识别，需关注", "A03", [c.name]);
        });

        caps.filter((c) => c.is55).forEach((cap) => {
          /* 一副 = 第一位副驾；观察员/二副可以是低等级，不按 B 类以上要求。
             4 人两套班组（两名机长）时，两套的副驾都要 B 类以上。 */
          const checkFos = caps.length >= 2 ? fos : fos.slice(0, 1);
          const low = checkFos.filter((fo) => foLevelOf(fo) && foLevelOf(fo) < 3);
          const unk = checkFos.filter((fo) => !foLevelOf(fo));
          if (crew.length < 3) {
            add("red", "55 岁以上机长 " + cap.name + " 二人制，需三人制且一副 B 类以上", "A08", [cap.name]);
          } else if (!checkFos.length) {
            add("red", "55 岁以上机长 " + cap.name + " 未识别副驾，无法确认 B 类以上", "A08", [cap.name]);
          } else if (low.length) {
            add("red", "55 岁以上机长 " + cap.name + " 搭配非 B 类以上副驾 " + gradeNames(low), "A08", [cap.name].concat(low.map((c) => c.name)));
          } else if (unk.length) {
            add("amber", "55 岁以上机长 " + cap.name + "，副驾 " + gradeNames(unk) + " 未标阶段，需核对是否 B 类以上", "A08", [cap.name].concat(unk.map((c) => c.name)));
          } else {
            add("yellow", "55 岁以上机长 " + cap.name + "，三人制已满足，副驾 " + gradeNames(checkFos) + " 达 B 类以上，需关注", "A08", [cap.name].concat(checkFos.map((c) => c.name)));
          }
        });

        caps.forEach((cap) => {
          const capC = cap.stage === "CAP_C" || cap.rank === "CAPC";
          if (!capC) return;
          fos.filter((fo) => fo.stage === "CP_B" || fo.rank === "FOB").forEach((fo) => {
            if (crew.length >= 3) add("yellow", "C 类机长 " + cap.name + " + B 类副驾 " + fo.name + "，三人制已满足，需关注", "A13", [cap.name, fo.name]);
            else add("amber", "C 类机长 " + cap.name + " + B 类副驾 " + fo.name + "，需三人制", "A13", [cap.name, fo.name]);
          });
        });
        /* 三人制已是现状时不再重复提示“尽量三人制/优先三人制”，只标还没满足的航班。
           国际/地区航线另有口径：机组里已有第二名机长/教员（含重点人员机长带教），
           等于加强机组，也不再提示三人制。 */
        const three = crew.length >= 3;
        if (!three && f.intl && caps.length < 2) add("note", "国际/地区航线，尽量三人制", "A10");
        if (!three && f.segs >= 4) add("note", f.segs + " 段航班，尽量三人制", "A11");
        if (!three && f.special.length) add("note", "特殊机场航线（" + f.special.join("、") + "），尽量三人制", "A09");
        if (!three && f.dep && f.dep >= "18:00") add("note", f.dep + " 后起飞，人员富裕时优先三人制", "A15");
        if (!three && f.arr && f.arr < "06:00") add("note", f.arr + " 落地，人员富裕时优先三人制", "A15");

        (f.watchAps || []).forEach((ap) => {
          const cap = caps[0];
          const lv = cap ? capLevelOf(cap) : 0;
          if (lv < ap.min) {
            add("red", ap.name + " 需 " + (ap.min >= 5 ? "E" : "D") + " 类以上机长，当前 " + (cap ? cap.name + " 为 " + gradeName(cap) : "未识别机长"), "A16", cap ? [cap.name] : []);
          } else {
            add("yellow", ap.name + " 受关注航线，机长需 " + (ap.min >= 5 ? "E" : "D") + " 类以上", "A16", cap ? [cap.name] : []);
          }
        });

        const ids = {};
        crew.forEach((c) => {
          if (ids[c.id]) add("red", "同一航班出现重复机组 " + c.name, "A14", [c.name]);
          ids[c.id] = 1;
        });
        crew.filter((c) => c.days180).forEach((c) => {
          add("note", c.name + " 180 天未飞 " + c.days180 + "，需提示", "A17", [c.name]);
        });
        /* 驻外过夜：不属于手册搭组限制，归「需提示」并计入待处理，提示需与机组核实并提醒纪律。 */
        if (f.layover) add("note", "驻外过夜（" + f.to + "），需与机组核实并提醒注意休息和外出纪律，不得违规外出", "", []);
      }

      /* 等级口径：红=违反限制；橙=需核对（有未满足但不严重）；蓝=需提示（国际/特殊机场/四段/过夜/晚起飞/180天未飞等，只提醒）；黄=需关注（重点人员，只在「重点人员」里看）。 */
      const out = risks;
      const order = { red: 0, amber: 1, note: 2, yellow: 3, info: 4 };
      out.sort((a, b) => order[a.level] - order[b.level]);
      /* 本单位视角只认本单位机组引起的问题：提示里涉及的人全都不在台账，就标成外分部，
         由视图层隐藏（重点人员仍会在「重点人员」区单独列出）。 */
      const own = {};
      crew.forEach(function (c) { if (c.inLedger) own[c.name] = 1; });
      out.forEach(function (r) {
        r.foreign = !!(r.who && r.who.length) && !r.who.some(function (n) { return own[n]; });
      });
      f.risks = out;
      /* 只有「已满足」条目的航班不算提示航班，避免机组已达标仍落进「提示」组。 */
      const first = out.find((r) => r.level !== "info");
      f.level = first ? first.level : "ok";
      const firstUnit = out.find((r) => r.level !== "info" && !r.foreign);
      f.levelUnit = firstUnit ? firstUnit.level : "ok";
    });
  }

  /* 本单位视角：只显示由本单位机组引起的问题；全基地视角显示全部。
     外分部人员的 180 天未飞等不进提示；但「关注人员搭组」（A02）是外分部重点人员
     与本分部机组搭班，保留文字，只在「重点人员」筛选里看得到，不计入待处理等级。 */
  function visibleRisks(f, scope) {
    return (f.risks || []).filter(function (r) { return scope === "base" || !r.foreign || r.rule === "A02"; });
  }
  function levelOf(f, scope) {
    if (!f) return "ok";
    return scope === "base" ? (f.level || "ok") : (f.levelUnit || f.level || "ok");
  }

  /* 发群提醒 @ 名单（只 @ 本分部的人，按类别收窄）：
       180 天：通知到本人（哪名本分部机组 180 天未飞就 @ 谁，机长/副驾都算）；
       驻外过夜：回程航班（从外站飞回 SZX）每班只 @ 一名本分部机长（取机组里第一位机长）；
        国际：机长是本分部 → 只 @ 排在前面的本分部机长（两名机长都本分部也只 @ 一人）；
             机长不是本分部、本分部的人只在副驾驶位 → @ 本分部副驾驶。
     没有人员台账（只导了审班表）时无法判断分部，退回“全算本分部”。 */
  function reminderNames(flights, scope, opts) {
    const hasLedger = !!(opts && opts.hasLedger);
    const own = function (c) { return hasLedger ? c.inLedger === true : true; };
    const isCap = function (c) { return c.role === "capt"; };
    const isFo = function (c) { return c.role === "fo" || c.role === "so"; };
    const push = function (list, n) { if (n && list.indexOf(n) < 0) list.push(n); };
    const firstCap = function (crew) {
      return crew.filter(function (c) { return isCap(c) && own(c); })[0] || null;
    };
    const d180 = [], layover = [], intl = [];
    (flights || []).forEach(function (f) {
      const crew = f.crew || [];
      visibleRisks(f, scope).forEach(function (r) {
        if (r.rule !== "A17") return;
        const who = r.who || [];
        crew.forEach(function (c) {
          if (own(c) && who.indexOf(c.name) >= 0) push(d180, c.name);
        });
      });
      if (f.ret) {
        const cap = firstCap(crew);
        if (cap) push(layover, cap.name);
      }
      if (f.intl) {
        /* 两名机长都是本分部时只 @ 排在前面的那位（当班机长），另一名不重复 @。 */
        const capOwn = firstCap(crew);
        crew.forEach(function (c) {
          if (!own(c)) return;
          if (capOwn ? c === capOwn : isFo(c)) push(intl, c.name);
        });
      }
    });
    return { d180: d180, layover: layover, intl: intl };
  }

  function stats(data) {    const all = data.flights || [];
    const flights = all.filter((f) => !f.backup);
    const crew = flights.reduce((n, f) => n + f.crew.length, 0);
    const names = new Set();
    flights.forEach((f) => f.crew.forEach((c) => names.add(c.id || c.name)));
    const matched = new Set();
    all.forEach((f) => f.crew.forEach((c) => { if (c.inLedger) matched.add(c.id || c.name); }));
    const stars = new Set();
    all.forEach((f) => f.crew.forEach((c) => { if (c.zk || c.star) stars.add(c.id || c.name); }));
    const cnt = (lv) => flights.filter((f) => f.level === lv).length;
    return {
      flights: flights.length, backups: (data.flights || []).length - flights.length,
      crew: crew, uniqueCrew: names.size, matched: matched.size, unmatched: Math.max(0, names.size - matched.size),
      red: cnt("red"), amber: cnt("amber"), note: cnt("note"), yellow: cnt("yellow"), ok: cnt("ok"), stars: stars.size
    };
  }

  /* ---------- 两人提示 ---------- */
  function evaluatePair(a, b) {
    if (!a || !b) return { level: "unknown", tag: "数据不足", title: "请选择两名机组人员", reasons: [] };
    if (a.id && a.id === b.id) return { level: "red", tag: "不符合搭组限制", title: "同一人不能重复上组", reasons: [{ text: "员工号相同：" + a.name, clause: clauseOf("A14") }] };
    const reasons = [];
    /* 搭组核查里职责按排班顺序（a=第 1 人机长、b=第 2 人一副）优先，缺顺序信息时退回标签 CAP/FO。 */
    const cap = a.role === "capt" ? a : b.role === "capt" ? b
      : (/^(CAP|CAT)/.test(a.rank || "") ? a : (/^(CAP|CAT)/.test(b.rank || "") ? b : null));
    const fo = cap === a ? b : a;
    if (a.zk && b.zk) reasons.push({ level: "red", text: "同组 2 名关注人员，超过每套机组最多 1 名", clause: clauseOf("A01") });
    if (cap && cap.is55 && fo) {
      const fl = foLevelOf(fo);
      if (!fl) reasons.push({ level: "amber", text: "55 岁以上机长需一副 B 类以上；" + fo.name + " 未标阶段，需核对", clause: clauseOf("A08") });
      else if (fl < 3) reasons.push({ level: "red", text: "55 岁以上机长需一副 B 类以上；" + fo.name + " 为 " + gradeName(fo), clause: clauseOf("A08") });
      else reasons.push({ level: "amber", text: "55 岁以上机长需三人制；一副 " + fo.name + " 为 " + gradeName(fo) + "，B 类以上已满足", clause: clauseOf("A08") });
    }
    if (cap && (cap.stage === "CAP_C" || cap.rank === "CAPC") && fo && (fo.stage === "CP_B" || fo.rank === "FOB")) {
      reasons.push({ level: "amber", text: "C 类机长 + B 类副驾，需三人制", clause: clauseOf("A13") });
    }
    if (cap && cap.zk) reasons.push({ level: "amber", text: cap.name + "·" + cap.zk.cat + "·" + (cap.zk.level || "未定级") + "，关注人员搭组", clause: clauseOf("A02") });
    if (!cap && fo && fo.zk) reasons.push({ level: "amber", text: fo.name + " 为关注人员，需核对与机长的搭配", clause: clauseOf("A02") });
    const red = reasons.some((r) => r.level === "red");
    const amber = reasons.some((r) => r.level === "amber");
    return {
      level: red ? "red" : amber ? "amber" : "ok",
      tag: red ? "存在搭组风险" : amber ? "需人工核对" : "未触发限制",
      title: red ? "当前组合不符合搭组限制" : amber ? "可同飞，需核对" : "未触发搭组限制",
      reasons: reasons
    };
  }

  /* ---------- 二 / 三人机组核查 ---------- */
  /* 与 evaluatePair 同源，但按实际机组人数判断“三人制是否满足”。
     满足只免除“需三人制”的风险，不消除关注人员本身的提示。 */
  function evaluateCrew(list) {
    const crew = (list || []).filter(Boolean);
    const size = crew.length;
    const base = { size: size, three: size >= 3, need3: false, threeStatus: "none" };
    if (size < 2) return Object.assign({}, base, { level: "unknown", tag: "数据不足", title: "请选择至少两名机组人员", reasons: [] });
    const seen = {};
    for (let i = 0; i < crew.length; i++) {
      const c = crew[i], k = c.id || c.name;
      if (seen[k]) return Object.assign({}, base, { level: "red", tag: "存在搭组风险", title: "同一人不能重复上组", reasons: [{ level: "red", text: "员工号相同：" + c.name, clause: clauseOf("A14") }] });
      seen[k] = 1;
    }
    const reasons = [];
    /* 机长/副驾按标签阶段认：CAPx=机长、FOx=副驾；4 人机组是两套班组，副驾可能两人。 */
    const split = splitCrew(crew);
    const cap = split.caps[0] || crew[0] || null;
    const fos = split.fos;
    const three = size >= 3;
    const zks = crew.filter((c) => c.zk);
    let need3 = false;
    if (zks.length > 1) reasons.push({ level: "red", text: "同组 " + zks.length + " 名关注人员，超过每套机组最多 1 名", clause: clauseOf("A01") });
    if (cap && cap.is55) {
      need3 = true;
      /* 一副=第一位副驾；观察员/二副不按 B 类以上卡。两套班组（两名机长）时两套副驾都卡。 */
      const checkFos = split.caps.length >= 2 ? fos : fos.slice(0, 1);
      const low = checkFos.filter((fo) => foLevelOf(fo) && foLevelOf(fo) < 3);
      const unk = checkFos.filter((fo) => !foLevelOf(fo));
      if (!three) reasons.push({ level: "red", text: "55 岁以上机长，需三人制且一副 B 类以上", clause: clauseOf("A08") });
      else if (!checkFos.length) reasons.push({ level: "red", text: "55 岁以上机长，未识别副驾，无法确认 B 类以上", clause: clauseOf("A08") });
      else if (low.length) reasons.push({ level: "red", text: "三人制已满足，但副驾 " + gradeNames(low) + " 未达 B 类以上", clause: clauseOf("A08") });
      else if (unk.length) reasons.push({ level: "amber", text: "三人制已满足，但副驾 " + gradeNames(unk) + " 未标阶段，需核对是否 B 类以上", clause: clauseOf("A08") });
      else reasons.push({ level: "info", text: "三人制已满足，副驾 " + gradeNames(checkFos) + " 达 B 类以上", clause: clauseOf("A08") });
    }
    const foB = fos.filter((f) => f.stage === "CP_B" || f.rank === "FOB");
    if (cap && (cap.stage === "CAP_C" || cap.rank === "CAPC") && foB.length) {
      need3 = true;
      if (!three) reasons.push({ level: "amber", text: "C 类机长 + B 类副驾，需三人制", clause: clauseOf("A13") });
    }
    const zk = zks[0] || null;
    if (zk) {
      const zk3 = zkNeeds3(zk.zk);
      if (zk3) need3 = true;
      const head = zk.name + "·" + zkCatText(zk.zk) + "·" + ((zk.zk && zk.zk.level) || "未定级");
      if (zk3 && !three) reasons.push({ level: "amber", text: head + "，关注人员搭组，需三人制", clause: clauseOf("A02") });
      else if (zk3 && three) reasons.push({ level: "amber", text: head + "，关注人员搭组，三人制已满足", clause: clauseOf("A02") });
      else reasons.push({ level: "amber", text: head + "，关注人员搭组", clause: clauseOf("A02") });
    }
    const red = reasons.some((r) => r.level === "red");
    const amber = reasons.some((r) => r.level === "amber");
    return Object.assign({}, base, {
      level: red ? "red" : amber ? "amber" : "ok",
      tag: red ? "存在搭组风险" : amber ? "需人工核对" : "未触发限制",
      title: red ? "当前组合不符合搭组限制" : amber ? "可同飞，需核对" : "未触发搭组限制",
      reasons: reasons,
      need3: need3,
      threeStatus: need3 ? (three ? "met" : "missing") : (three ? "extra" : "none")
    });
  }

  function uniqueCrew(data) {
    const map = new Map();
    (data.flights || []).forEach((f) => f.crew.forEach((c) => {
      const k = c.id || c.name;
      if (!map.has(k)) map.set(k, Object.assign({ flight: f }, c));
    }));
    return Array.from(map.values()).sort((a, b) => String(a.name).localeCompare(String(b.name), "zh"));
  }

  /* ---------- 存储 ---------- */
  /* 旧存档只有一天；新存档带 days。读入时统一补成 days，并按当前名单/台账逐日重算。 */
  function normalizeDays(d) {
    if (!d || typeof d !== "object") return null;
    if (!Array.isArray(d.days) || !d.days.length) {
      d.days = [{ date: d.date || "", weekday: d.weekday || weekdayCn(d.date || ""), sheet: d.sheet || "", flights: d.flights || [], stats: d.stats || null }];
    }
    d.days = d.days.filter(function (day) { return day && Array.isArray(day.flights); });
    if (!d.days.length) return null;
    const ctx = context(root.DATA || {});
    // 名单/台账都可能更新：以当前上下文为准重建每个人的 zk，再重算提示。
    d.days.forEach(function (day) {
      day.date = day.date || "";
      day.weekday = day.weekday || weekdayCn(day.date);
      day.flights.forEach(function (f) {
        /* 旧快照没有 ret（回程标记是后加的）：按同样规则从 from/to 补，避免老数据发群提醒漏「驻外过夜回程」组 */
        if (f.ret === undefined) f.ret = !!(f.from && f.from !== "SZX" && f.to === "SZX");
        (f.crew || []).forEach(function (c, i) {
          const z = (c.id && ctx.zkById.get(String(c.id))) || (c.name && ctx.zkByName.get(c.name)) || null;
          c.zk = z;
          /* 台账更新后晋升阶段可能变化：按顺序刷新职责，并从当前台账取等级。 */
          c.pos = i;
          c.role = i === 0 ? "capt" : i === 1 ? "fo" : "so";
          c.roleCn = ROLE_CN[c.role];
          const p = (c.id && ctx.peopleById.get(String(c.id))) || (c.name && ctx.byName.get(c.name)) || null;
          if (p) {
            /* 阶段以排班表标签为准；表里没写才用台账补，避免台账阶段覆盖当天的实际写法。 */
            if (!c.stage) { c.stage = p.stage || ""; c.stageLabel = p.stageLabel || ""; }
            if (typeof p.age === "number" && p.age >= 55) c.is55 = true;
          }
        });
      });
      evaluate(day.flights);
      day.stats = stats(day);
    });
    const def = d.days[defaultDayIndex(d.days)];
    d.date = def.date || "";
    d.weekday = def.weekday || "";
    d.flights = def.flights;
    d.stats = def.stats;
    d.dayCount = d.days.length;
    return d;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== VERSION) return null;
      if (!Array.isArray(d.flights) && !Array.isArray(d.days)) return null;
      return normalizeDays(d);
    } catch (e) { return null; }
  }
  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }
  function clear() {
    localStorage.removeItem(KEY);
  }

  /* ---------- 云端共享（密码门之后） ---------- */
  const CLOUD_API = "/api/audit";
  async function pullCloud() {
    if (typeof fetch !== "function") return null;
    try {
      const r = await fetch(CLOUD_API, { cache: "no-store", credentials: "same-origin" });
      if (!r.ok) return null;
      const d = await r.json();
      if (!d || d.v !== VERSION) return null;
      if (!Array.isArray(d.flights) && !Array.isArray(d.days)) return null;
      const nd = normalizeDays(d);
      if (!nd) return null;
      nd.cloud = true;
      save(nd);
      return nd;
    } catch (e) { return null; }
  }
  async function pushCloud(data) {
    if (typeof fetch !== "function") throw new Error("当前环境不支持云端同步");
    const r = await fetch(CLOUD_API, {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    let j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ("云端返回 " + r.status));
    data.sharedAt = j.sharedAt || new Date().toISOString();
    data.cloud = true;
    save(data);
    return j;
  }
  async function clearCloud() {
    if (typeof fetch !== "function") throw new Error("当前环境不支持云端同步");
    const r = await fetch(CLOUD_API, { method: "DELETE", credentials: "same-origin" });
    let j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ("云端返回 " + r.status));
    const local = load();
    if (local) { delete local.sharedAt; delete local.cloud; save(local); }
  }

  /* ---------- 已阅共享（密码门之后） ---------- */
  const ACKS_API = "/api/audit/acks";
  async function pullAcks(date) {
    if (typeof fetch !== "function") return null;
    try {
      const url = ACKS_API + (date ? "?date=" + encodeURIComponent(date) : "");
      const r = await fetch(url, { cache: "no-store", credentials: "same-origin" });
      if (!r.ok) return null;
      const d = await r.json();
      if (!d || typeof d !== "object" || !d.items || typeof d.items !== "object") return {};
      return d;
    } catch (e) { return null; }
  }
  async function pushAck(date, id, on) {
    if (typeof fetch !== "function") throw new Error("当前环境不支持云端同步");
    const r = await fetch(ACKS_API, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: date, id: id, on: !!on })
    });
    let j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ("云端返回 " + r.status));
    return j.items || {};
  }

  async function parseFile(file, D) {
    if (!root.SZXlsx) throw new Error("页面缺少 xlsx 解析脚本，请刷新后再试");
    await ensureRaw(D);
    const sheets = await root.SZXlsx.readSheets(file, { maxRows: 300 });
    return parseSheets(sheets, D, file.name);
  }

  const api = {
    KEY: KEY, VERSION: VERSION,
    parseSheets: parseSheets, parseFile: parseFile, evaluatePair: evaluatePair, evaluateCrew: evaluateCrew,
    uniqueCrew: uniqueCrew, stats: stats, ensureRaw: ensureRaw, focusReady: focusReady, focusList: focusList,
    load: load, save: save, clear: clear,
    pullCloud: pullCloud, pushCloud: pushCloud, clearCloud: clearCloud,
    pullAcks: pullAcks, pushAck: pushAck,
    rankName: rankName, rankShort: rankShort, clauseOf: clauseOf, evaluate: evaluate, weekdayCn: weekdayCn, nowStamp: nowStamp,
    crewRole: crewRole, gradeName: gradeName, foLevelOf: foLevelOf, capLevelOf: capLevelOf,
    pickDayIndex: pickDayIndex, defaultDayIndex: defaultDayIndex, todayDate: todayDate,
    ruleInfo: ruleInfo, zkExclusive: zkExclusive, zkNeeds3: zkNeeds3 /* 供详情抽屉按人员/规则展示“谁有什么问题” */,
    levelOf: levelOf, visibleRisks: visibleRisks, reminderNames: reminderNames /* 视角相关的等级/提示过滤；发群提醒 @ 名单按类别收窄 */
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SZAuditData = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
