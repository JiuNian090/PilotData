/* 导入管线：整份工作簿 → 归一化表 → 校验报告 → 规则引擎输入。
   设计要点：
   1) 纯函数、无 DOM、无网络 —— 浏览器和 Node 测试共用同一份代码；
   2) 只做「表名/列名/单元格」三件事的归一化，判定依旧交给 engine.js，避免两套逻辑；
   3) 所有被改动的值都留痕（issues），页面上能逐条看到「哪个表哪一行哪个格，为什么被清空」；
   4) 不静默丢数据：行级问题只在明确是模板行（张三/李四）时才删行。
   (c) 2026 SZXPilotData */
(function (root) {
"use strict";

const SCHEMA = root.SZSchema || (typeof require !== "undefined" ? require("./schema.js") : null);
if (!SCHEMA) throw new Error("缺少 assets/schema.js");

/* ---------------- 基础 ---------------- */
const pad = n => String(n).padStart(2, "0");
const INVIS = /[\u3000\u00a0\u200b]/g;

function normKey(s) {
  return String(s == null ? "" : s).replace(INVIS, " ").replace(/\s+/g, "").trim();
}
function normHeader(s) {
  return normKey(s)
    .replace(/[（]/g, "(").replace(/[）]/g, ")")
    .replace(/[：:]/g, "");
}

const TEMPLATE_NAMES = ["张三", "李四", "王五", "赵六", "测试", "示例"];
const ZERO_DATES = ["1899-12-30", "1900-01-00", "1901-12-20"];

/* 表名索引：标准名 + 别名 + 去空格形态 */
const SHEET_INDEX = (function () {
  const m = new Map();
  for (const t of SCHEMA.tables) {
    m.set(normKey(t.name), t.name);
    for (const a of t.aliases || []) m.set(normKey(a), t.name);
  }
  return m;
})();
const SHEET_BY_NAME = new Map(SCHEMA.tables.map(t => [t.name, t]));

/* 列名索引（按表）：标准列名 + 去空格形态 */
function headerResolver(spec) {
  const m = new Map();
  if (!spec) return h => h;
  for (const f of spec.fields) {
    m.set(normHeader(f.name), f.name);
    m.set(normKey(f.name), f.name);
  }
  return raw => {
    const k = normHeader(raw);
    if (m.has(k)) return m.get(k);
    const k2 = normKey(raw);
    if (m.has(k2)) return m.get(k2);
    // 容错：列名带后缀（如「身份证号42」）或前缀（如「26年7月起落数3」）
    for (const f of spec.fields) {
      const fn = normKey(f.name);
      if (fn && (k2.startsWith(fn) || fn.startsWith(k2)) && Math.abs(fn.length - k2.length) <= 6) return f.name;
    }
    return String(raw == null ? "" : raw).trim();
  };
}

function fieldType(spec, col) {
  if (!spec) return "text";
  const f = spec.fields.find(x => x.name === col);
  return f ? f.type : "text";
}

/* ---------------- 单元格 ---------------- */
function parseDate(v) {
  if (v == null || v === "") return { v: null };
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    const y = +m[1];
    if (y < 2000) return { v: null, code: "zero_date", note: s };
    const iso = y + "-" + pad(m[2]) + "-" + pad(m[3]);
    const out = m[4] ? iso + " " + pad(m[4]) + ":" + m[5] : iso;
    return { v: out, code: s.indexOf(".") > 0 ? "text_date" : null, note: s };
  }
  const n = Number(s);
  if (isFinite(n) && n > 0) {
    if (n < 20000) return { v: null, code: "zero_date", note: s };
    if (n <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
      return { v: dt.getUTCFullYear() + "-" + pad(dt.getUTCMonth() + 1) + "-" + pad(dt.getUTCDate()),
        serial: true, note: s };
    }
  }
  if (ZERO_DATES.indexOf(s) >= 0) return { v: null, code: "zero_date", note: s };
  return { v: null, code: "bad_date", note: s };
}

function parseNum(v) {
  if (v == null || v === "") return { v: "" };
  if (typeof v === "number") return { v: v };
  const s = String(v).trim();
  if (/^\d+:\d{1,2}$/.test(s)) {                       // 853:14 这类「小时:分钟」
    const [h, mi] = s.split(":").map(Number);
    return { v: Math.round((h + mi / 60) * 10) / 10, code: "duration", note: s };
  }
  const n = Number(s.replace(/,/g, ""));
  if (isFinite(n)) {
    if (n > 20000 && n < 70000) return { v: "", code: "serial_in_num", note: s }; // 日期序列号混进数量列
    if (n < -1000 || n > 30000) return { v: "", code: "formula_leak", note: s };  // 公式在空日期上算出的天文数字
    return { v: n };
  }
  return { v: "", code: "bad_num", note: s };
}

function cleanText(v, colName) {
  if (v == null) return { v: "" };
  const s = String(v).trim();
  if (!s) return { v: "" };
  if (s === "#REF!" || s === "#VALUE!" || s === "#N/A" || s === "#DIV/0!") return { v: "", code: "ref_error", note: s };
  if (/=?\s*DISPIMG\s*\(/i.test(s) || /^=+/.test(s)) return { v: "", code: "dispimg", note: "图片公式" };
  if (/^(1899-12-30|1901-12-20|1900-01-00)([ T].*)?$/.test(s)) return { v: "", code: "zero_date", note: s };
  if (/^\d{5}$/.test(s) && +s > 20000 && +s < 70000) {
    // 文本列里的 5 位数字：列名像日期就按序列号还原，否则只提示
    if (/日期|时间|日$|到达|截止|期限/.test(String(colName || ""))) {
      const d = parseDate(+s);
      if (d && d.v) return { v: d.v, serial: true, note: s };
    }
    return { v: "", code: "serial_in_text", note: s };
  }
  return { v: s };
}

function cleanCell(v, type, colName) {
  if (type === "date" || type === "datetime") return parseDate(v);
  if (type === "num") return parseNum(v);
  if (type === "file") return /DISPIMG/i.test(String(v))
    ? { v: "", code: "dispimg", note: "WPS 图片公式" }
    : { v: String(v == null ? "" : v).trim() };
  if (type === "bool") { const s = normKey(v); return { v: s === "是" || s === "true" || s === "1" ? "是" : (s === "否" ? "否" : "") }; }
  return cleanText(v, colName);
}

/* ---------------- 表处理 ---------------- */
const MAX_ROWS = 20000;

function findHeaderRow(rows, spec) {
  const want = new Set((spec ? spec.fields.map(f => normHeader(f.name)) : []).concat(["姓名", "员工号", "条款"]));
  let best = { idx: -1, hit: 0 };
  const upTo = Math.min(rows.length, 12);
  for (let i = 0; i < upTo; i++) {
    const r = rows[i] || [];
    let hit = 0;
    for (const c of r) if (want.has(normHeader(c))) hit++;
    if (hit > best.hit) best = { idx: i, hit: hit };
  }
  return best.hit >= 2 ? best.idx : 0;
}

/** 导入一份工作簿
 * @param {{name:string, rows:any[][]}[]} list
 * @param {{today?:string}} [opt]
 */
function run(list, opt) {
  opt = opt || {};
  const issues = [];
  const tables = {};
  const sheets = [];
  const seenEmp = new Map();
  const baseIds = new Set();

  const add = (level, code, table, where, detail) => {
    issues.push({ level: level, code: code, table: table, where: where || "", detail: detail || "" });
  };

  for (const sh of list || []) {
    const rawName = String(sh.name || "").trim();
    const spec = SHEET_BY_NAME.get(SHEET_INDEX.get(normKey(rawName)) || "") || null;
    const table = spec ? spec.name : rawName;
    const rows = Array.isArray(sh.rows) ? sh.rows.slice(0, MAX_ROWS) : [];
    const info = { sheet: rawName, table: table, known: !!spec, rowsIn: rows.length, rowsOut: 0, cols: 0, empty: false };

    if (!spec) add("warn", "unknown_sheet", table, "", "表不在已知结构里，按原列名透传");
    if (rawName !== table) add("info", "sheet_alias", table, "", "工作表名归一：\"" + rawName + "\" → \"" + table + "\"");

    const hi = findHeaderRow(rows, spec);
    const head = (rows[hi] || []).map(h => String(h == null ? "" : h));
    const resolve = headerResolver(spec);
    const cols = head.map(h => (h === "" ? "" : resolve(h)));

    // 重复列名（归一后）：只保留第一列
    const seenCol = new Set();
    const colKeep = cols.map((c, i) => {
      if (!c) return false;
      if (seenCol.has(c)) { add("warn", "dup_column", table, "列 " + head[i], "与前面的列重名，已忽略后一列"); return false; }
      seenCol.add(c); return true;
    });

    const renamed = cols.filter((c, i) => c && c !== head[i]);
    if (renamed.length) add("info", "header_normalized", table, renamed.slice(0, 4).join("、"), renamed.length + " 个列名做了归一（空格/全角/别名）");

    // 补必需列
    const must = (spec && spec.required) || [];
    const missing = must.filter(c => cols.indexOf(c) < 0);
    for (const c of missing) {
      cols.push(c); colKeep.push(true); add("warn", "missing_column", table, c, "必需列缺失，已补空列（相关判定会显示为数据不足）");
    }
    info.cols = cols.length;

    const out = [cols.slice()];
    let dataRows = 0, templateRows = 0, blankRows = 0, serialCells = 0;
    for (let ri = hi + 1; ri < rows.length; ri++) {
      const r = rows[ri] || [];
      if (!r.some(v => v !== "" && v !== null && v !== undefined)) { blankRows++; continue; }
      const rowNo = ri + 1;
      const cur = new Array(cols.length).fill("");
      let cells = 0;
      for (let ci = 0; ci < head.length; ci++) {
        if (!colKeep[ci]) continue;
        const col = cols[ci];
        const ti = cols.indexOf(col);
        if (ti < 0) continue;
        const type = fieldType(spec, col);
        const res = cleanCell(r[ci], type, col);
        if (res.serial) serialCells++;
        else if (res.code) add(res.code === "dispimg" ? "info" : "warn", res.code, table, "第" + rowNo + "行「" + col + "」", String(res.note || "").slice(0, 60));
        if (res.v !== "" && res.v !== null) { cur[ti] = res.v; cells++; }
      }
      // 模板行
      const nm = String(cur[cols.indexOf("姓名")] || "").trim();
      if (nm && TEMPLATE_NAMES.indexOf(nm) >= 0) {
        templateRows++;
        add("warn", "template_row", table, "第" + rowNo + "行", "示例/模板占位行（" + nm + "），已跳过");
        continue;
      }
      if (!cells) { blankRows++; continue; }
      // 主档主键校验
      if (table === "人员基础信息") {
        const idIdx = cols.indexOf("员工号"), nameIdx = cols.indexOf("姓名");
        const id = String(cur[idIdx] || "").trim(), name = String(cur[nameIdx] || "").trim();
        if (!id) add("warn", "missing_empno", table, "第" + rowNo + "行", (name || "（无姓名）") + " 缺员工号，无法与其他表关联");
        if (!name) add("warn", "missing_name", table, "第" + rowNo + "行", (id || "（无员工号）") + " 缺姓名，该行不会进台账");
        if (id) {
          if (seenEmp.has(id)) add("error", "dup_empno", table, "第" + rowNo + "行", id + " 与第" + seenEmp.get(id) + "行重复，后者已忽略");
          else { seenEmp.set(id, rowNo); baseIds.add(id); }
        }
      } else if (baseIds.size) {
        const idIdx = cols.indexOf("员工号");
        const id = idIdx >= 0 ? String(cur[idIdx] || "").trim() : "";
        if (id && !baseIds.has(id)) add("info", "orphan_empno", table, "第" + rowNo + "行", id + " 不在人员基础信息里");
      }
      out.push(cur);
      dataRows++;
    }

    if (!dataRows) {
      info.empty = true;
      add("warn", "empty_sheet", table, "", "只有表头、没有数据行（模板未启用）");
    }
    if (serialCells) add("info", "serial", table, "", serialCells + " 个日期以 Excel 序列号存储，已转成 YYYY-MM-DD");
    info.rowsOut = dataRows;
    info.templateRows = templateRows;
    info.blankRows = blankRows;
    sheets.push(info);

    const prev = tables[table];
    if (prev && prev.length > 1) add("warn", "dup_sheet", table, rawName, "同名表出现两次，后一份覆盖前一份");
    tables[table] = out;
  }

  // 别名表：让 engine 里写死的旧名字也能命中
  for (const t of SCHEMA.tables) {
    if (tables[t.name]) {
      for (const a of t.aliases || []) if (!tables[a]) tables[a] = tables[t.name];
    }
  }

  const count = code => issues.filter(i => i.code === code).length;
  const stats = {
    sheetsIn: sheets.length,
    sheetsKnown: sheets.filter(s => s.known).length,
    sheetsEmpty: sheets.filter(s => s.empty).length,
    rowsOut: sheets.reduce((a, s) => a + s.rowsOut, 0),
    people: (tables["人员基础信息"] || []).length - 1,
    issues: issues.length,
    byLevel: {
      error: issues.filter(i => i.level === "error").length,
      warn: issues.filter(i => i.level === "warn").length,
      info: issues.filter(i => i.level === "info").length
    },
    byCode: {
      zero_date: count("zero_date"), text_date: count("text_date"),
      serial_in_num: count("serial_in_num"), serial_in_text: count("serial_in_text"),
      duration: count("duration"), formula_leak: count("formula_leak"),
      ref_error: count("ref_error"), dispimg: count("dispimg"),
      bad_date: count("bad_date"), bad_num: count("bad_num"),
      template_row: count("template_row"), empty_sheet: count("empty_sheet"),
      missing_column: count("missing_column"), missing_empno: count("missing_empno"),
      dup_empno: count("dup_empno"), orphan_empno: count("orphan_empno"),
      unknown_sheet: count("unknown_sheet"), dup_column: count("dup_column")
    }
  };

  return { ok: stats.people > 0, tables: tables, sheets: sheets, issues: issues, stats: stats, at: opt.today || new Date().toISOString().slice(0, 16).replace("T", " ") };
}

/* 列填充率：给「数据体检」页用 */
function profile(result) {
  const rows = [];
  for (const name in result.tables) {
    const t = result.tables[name];
    if (!t || !t.length) continue;
    const head = t[0], body = t.slice(1);
    if (!body.length) continue;
    for (let c = 0; c < head.length; c++) {
      if (!head[c]) continue;
      let filled = 0;
      for (const r of body) if (r[c] !== "" && r[c] !== null && r[c] !== undefined) filled++;
      rows.push({ table: name, column: head[c], filled: filled, total: body.length, rate: filled / body.length });
    }
  }
  return rows;
}

/* 可持久化的精简报告：给「数据」页展示，控制体积 */
function report(res, meta) {
  meta = meta || {};
  return {
    file: meta.file || "", kind: "xlsx",
    at: meta.at || new Date().toISOString().slice(0, 16).replace("T", " "),
    stats: res.stats,
    sheets: res.sheets,
    issues: res.issues.slice(0, 400),
    profile: profile(res).filter(p => p.rate < 0.5).slice(0, 80)
  };
}

const api = { run: run, profile: profile, report: report, cleanCell: cleanCell, parseDate: parseDate, parseNum: parseNum,
  normKey: normKey, normHeader: normHeader, SCHEMA: SCHEMA };
root.SZIngest = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
