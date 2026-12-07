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

  function zkOfPerson(p) {
    if (!p) return null;
    const r = p.risk || {};
    const cat = s(r.focusCategory || p.focusCategory), level = s(r.focusLevel || p.focusLevel);
    if (!cat && !level && !r.focusText && !p.focusText) return null;
    return { cat: cat || "未分类", level: level || "未定级", reason: s(r.focusText || p.focusText), grade: s(p.gradeRaw) };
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
    let raw = focusTable(D);
    if (raw) {
      const cols = raw.cols || [];
      const idx = (name) => cols.indexOf(name);
      const iName = idx("姓名"), iId = idx("员工号"), iCat = idx("关注类别"), iLv = idx("关注级别");
      const iReason = idx("具体原因"), iGrade = idx("技术等级"), iOut = idx("退出时间");
      (raw.rows || []).forEach((r) => {
        if (!Array.isArray(r)) return;
        const name = s(r[iName]);
        if (!name) return;
        if (iOut >= 0 && s(r[iOut])) return; // 已退出，不再作为在控
        const z = {
          cat: s(r[iCat]) || "未分类",
          level: s(r[iLv]) || "未定级",
          reason: s(r[iReason]),
          grade: s(r[iGrade])
        };
        const id = s(r[iId]);
        if (id && !zkById.has(id)) zkById.set(id, z);
        if (!zkByName.has(name)) zkByName.set(name, z);
      });
    }
    // 云端旧快照可能没带工作表；人员模型里的关注字段可兜底分类。
    peopleById.forEach((p, id) => {
      const z = zkOfPerson(p);
      if (!z) return;
      if (!zkById.has(id)) zkById.set(id, z);
      const n = s(p.name);
      if (n && !zkByName.has(n)) zkByName.set(n, z);
    });
    // 名单优先：管理员上传的名单比台账新，命中就覆盖分类/级别；台账里有原因/措施时保留。
    rosterItems().forEach(function (it) {
      const id = s(it.id), name = s(it.name);
      if (!id && !name) return;
      const base = (id && zkById.get(id)) || (name && zkByName.get(name)) || null;
      const z = rosterZk(it, base);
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
      crew.push({
        id: id, name: name, rank: t.rank, rankCn: rankName(t.rank),
        is3: t.is3, is55: t.is55, star: t.star, cat3: t.cat3, i4: t.i4,
        grade: (p && p.gradeRaw) || (z && z.grade) || "",
        inLedger: !!p, zk: z
      });
    }
    return crew;
  }

  function parseDate(rows) {
    for (let r = 0; r < Math.min(3, rows.length); r++) {
      for (const c of rows[r] || []) {
        const m = /(\d{4}-\d{2}-\d{2})/.exec(s(c));
        if (m) return m[1];
      }
    }
    return "";
  }

  function findSheet2(list) {
    for (const sh of list || []) {
      const head = (sh.rows || []).slice(0, 2).map((r) => (r || []).join(" ")).join(" ");
      if (/180\s*天/.test(head)) return sh;
    }
    return (list || [])[1] || null;
  }

  function parseSheets(sheets, D, fileName) {
    const list = (sheets && sheets.list) || [];
    if (!list.length) throw new Error("工作簿里没有工作表");
    const sh1 = list[0];
    const rows = sh1.rows || [];
    const ctx = context(D || {});
    const flights = [];
    let lastCrewRow = 0;
    const date = parseDate(rows);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || [];
      const a = s(row[0]).replace(/\r/g, ""), b = s(row[1]).replace(/\r/g, ""), c = s(row[2]);
      if (!c) continue;
      if (!/\[\d{5,7}\]/.test(c)) continue;
      lastCrewRow = i;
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
        special: special, watchAps: watchAps, crew: crew, risks: [], level: "ok"
      });
    }
    if (!flights.length) throw new Error("没有识别到机组行，请确认是“飞行任务表”工作簿（Sheet1）");

    // 180 天名单：按员工号/姓名匹配到机组
    const sh2 = findSheet2(list);
    const days180 = [];
    if (sh2) {
      const r2 = sh2.rows || [];
      const head = (r2[0] || []).map(s);
      const ic = head.indexOf("员工号"), iname = head.indexOf("姓名"), iair = head.indexOf("180天没飞机场");
      (r2.slice(1)).forEach((r) => {
        const id = s(r[ic]), name = s(r[iname]), air = s(r[iair]);
        if (id || name) days180.push({ id: id, name: name, airport: air });
      });
    }
    flights.forEach((f) => {
      f.crew.forEach((c) => {
        const hit = days180.find((d) => (d.id && d.id === c.id) || (!d.id && d.name === c.name));
        if (hit) c.days180 = hit.airport || "是";
      });
    });

    evaluate(flights);
    const data = {
      v: VERSION, date: date || "", weekday: weekdayCn(date), source: fileName || "飞行任务表.xlsx",
      importedAt: nowStamp(), flights: flights,
      sheet2: days180
    };
    data.stats = stats(data);
    return data;
  }

  /* ---------- 规则 ---------- */
  function evaluate(flights) {
    flights.forEach((f) => {
      const risks = [];
      const add = (level, text, rule) => risks.push({ level: level, text: text, rule: rule, clause: clauseOf(rule) });
      const crew = f.crew;
      const caps = crew.filter((c) => /^(CAP|CAT)/.test(c.rank || ""));
      const fos = crew.filter((c) => /^FO/.test(c.rank || ""));
      const zkCrew = crew.filter((c) => c.zk);
      // 互斥只数「作风类/技术类」：三关、健康类不是“最多 1 名”的管控口径。
      const zkExcl = zkCrew.filter((c) => zkExclusive(c.zk));

      if (!f.backup) {
        if (zkExcl.length >= 2) add("red", "同组 " + zkExcl.length + " 名关注人员，超过每套机组最多 1 名", "A01");
        zkCrew.forEach((c) => {
          // 列表头：姓名·类别·级别；一般/高度作风类、高度健康类再补“需三人制”
          const tail = zkNeeds3(c.zk) ? "，需三人制" : "";
          add("amber", c.name + "·" + zkCatText(c.zk) + "·" + (c.zk.level || "未定级") + "，关注人员搭组，需核对" + tail, "A02");
        });
        crew.filter((c) => c.star && !c.zk).forEach((c) => {
          add("amber", c.name + " 排班表标★关注人员（未匹配到台账级别）", "A03");
        });

        caps.filter((c) => c.is55).forEach((cap) => {
          const bad = fos.filter((fo) => (FO_LEVEL[fo.rank] || 0) < 3);
          bad.forEach((fo) => add("red", "55 岁以上机长 " + cap.name + " 搭配非 B 类以上副驾 " + fo.name, "A08"));
          add("amber", cap.name + " 55 岁以上机长，需三人制且一副 B 类以上", "A08");
        });

        caps.forEach((cap) => {
          if (cap.rank === "CAPC") {
            fos.filter((fo) => fo.rank === "FOB").forEach((fo) => {
              add("amber", "C 类机长 " + cap.name + " + B 类副驾 " + fo.name + "，需三人制", "A13");
            });
          }
        });
        if (f.segs >= 4) add("amber", f.segs + " 段航班，尽量三人制", "A11");
        if (f.intl) add("yellow", "国际/地区航线，尽量三人制", "A10");
        if (f.special.length) add("yellow", "特殊机场航线（" + f.special.join("、") + "），尽量三人制", "A09");
        if (f.dep && f.dep >= "18:00") add("yellow", f.dep + " 后起飞，人员富裕时优先三人制", "A15");
        if (f.arr && f.arr < "06:00") add("yellow", f.arr + " 落地，人员富裕时优先三人制", "A15");

        (f.watchAps || []).forEach((ap) => {
          const cap = caps[0];
          const lv = cap ? (CAP_LEVEL[cap.rank] || 0) : 0;
          if (lv < ap.min) {
            add("red", ap.name + " 需 " + (ap.min >= 5 ? "E" : "D") + " 类以上机长，当前 " + (cap ? cap.name + " 为 " + rankName(cap.rank) : "未识别机长"), "A16");
          } else {
            add("yellow", ap.name + " 受关注航线，机长需 " + (ap.min >= 5 ? "E" : "D") + " 类以上", "A16");
          }
        });

        const ids = {};
        crew.forEach((c) => {
          if (ids[c.id]) add("red", "同一航班出现重复机组 " + c.name, "A14");
          ids[c.id] = 1;
        });
        crew.filter((c) => c.days180).forEach((c) => {
          add("amber", c.name + " 180 天未飞 " + c.days180 + "，需提示", "A17");
        });
      }

      // 3 人制已满足：把“尽量三人制”类降为 info，不制造假红线
      const out = risks.map((r) => {
        if (crew.length >= 3 && REQ3.test(r.text) && !/非 B 类|不满足|需调整|超过/.test(r.text)) {
          return { level: "info", text: "已满足 · " + r.text.replace(/，?需三人制.*$/, "").replace(/，尽量三人制.*$/, ""), rule: r.rule, clause: r.clause, satisfied: true };
        }
        return r;
      });
      const order = { red: 0, amber: 1, yellow: 2, info: 3 };
      out.sort((a, b) => order[a.level] - order[b.level]);
      f.risks = out;
      f.level = out.some((r) => r.level === "red") ? "red" : out.some((r) => r.level === "amber") ? "amber"
        : out.length ? "yellow" : "ok";
    });
  }

  function stats(data) {
    const all = data.flights || [];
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
      red: cnt("red"), amber: cnt("amber"), yellow: cnt("yellow"), ok: cnt("ok"), stars: stars.size
    };
  }

  /* ---------- 两人提示 ---------- */
  function evaluatePair(a, b) {
    if (!a || !b) return { level: "unknown", tag: "数据不足", title: "请选择两名机组", reasons: [] };
    if (a.id && a.id === b.id) return { level: "red", tag: "不建议同飞", title: "同一人不能重复上组", reasons: [{ text: "员工号相同：" + a.name, clause: clauseOf("A14") }] };
    const reasons = [];
    const cap = /^(CAP|CAT)/.test(a.rank || "") ? a : (/^(CAP|CAT)/.test(b.rank || "") ? b : null);
    const fo = cap === a ? b : a;
    if (a.zk && b.zk) reasons.push({ level: "red", text: "同组 2 名关注人员，超过每套机组最多 1 名", clause: clauseOf("A01") });
    if (cap && cap.is55 && fo && /^FO/.test(fo.rank || "") && (FO_LEVEL[fo.rank] || 0) < 3) {
      reasons.push({ level: "red", text: "55 岁以上机长需一副 B 类以上；" + fo.name + " 为 " + rankName(fo.rank), clause: clauseOf("A08") });
    }
    if (cap && cap.rank === "CAPC" && fo && fo.rank === "FOB") reasons.push({ level: "amber", text: "C 类机长 + B 类副驾，需三人制", clause: clauseOf("A13") });
    if (cap && cap.zk) reasons.push({ level: "amber", text: cap.name + "·" + cap.zk.cat + "·" + (cap.zk.level || "未定级") + "，关注人员搭组", clause: clauseOf("A02") });
    if (!cap && fo && fo.zk) reasons.push({ level: "amber", text: fo.name + " 为关注人员，需核对与机长的搭配", clause: clauseOf("A02") });
    if (cap && cap.is55) reasons.push({ level: "amber", text: "55 岁以上机长，需三人制且一副 B 类以上", clause: clauseOf("A08") });
    const red = reasons.some((r) => r.level === "red");
    const amber = reasons.some((r) => r.level === "amber");
    return {
      level: red ? "red" : amber ? "amber" : "ok",
      tag: red ? "存在搭组风险" : amber ? "需人工核对" : "未触发提示",
      title: red ? "不建议按当前组合执行" : amber ? "可以同飞，但需核对" : "未触发搭组提示",
      reasons: reasons
    };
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
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== VERSION || !Array.isArray(d.flights)) return null;
      // 旧存档可能是在台账 raw 未就绪时解析的，按当前台账/人员模型补一次分类。
      const ctx = context(root.DATA || {});
      // 名单/台账都可能更新：以当前上下文为准重建每个人的 zk，再重算提示。
      d.flights.forEach(function (f) {
        (f.crew || []).forEach(function (c) {
          const z = (c.id && ctx.zkById.get(String(c.id))) || (c.name && ctx.zkByName.get(c.name)) || null;
          c.zk = z;
        });
      });
      evaluate(d.flights);
      d.stats = stats(d);
      return d;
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
      if (!d || d.v !== VERSION || !Array.isArray(d.flights)) return null;
      d.cloud = true;
      save(d);
      return d;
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
  async function pullAcks() {
    if (typeof fetch !== "function") return null;
    try {
      const r = await fetch(ACKS_API, { cache: "no-store", credentials: "same-origin" });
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
    parseSheets: parseSheets, parseFile: parseFile, evaluatePair: evaluatePair,
    uniqueCrew: uniqueCrew, stats: stats, ensureRaw: ensureRaw, focusReady: focusReady, focusList: focusList,
    load: load, save: save, clear: clear,
    pullCloud: pullCloud, pushCloud: pushCloud, clearCloud: clearCloud,
    pullAcks: pullAcks, pushAck: pushAck,
    rankName: rankName, rankShort: rankShort, clauseOf: clauseOf, evaluate: evaluate, weekdayCn: weekdayCn, nowStamp: nowStamp
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SZAuditData = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
