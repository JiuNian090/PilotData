/**
 * 把整份 WPS 多维表格快照推到 Cloudflare（AirScript 1.0 / 2.0 均可）
 *
 * 前置：
 *   1. 脚本编辑器【工具栏 → 服务】里添加「网络API」（不加会报 HTTP 未定义）
 *   2. 已在本仓库部署好 /api/ingest，并拿到 INGEST_TOKEN（见 docs/云数据源-AirScript.md）
 *   3. 第一次运行保持 DRY_RUN = true：只打印表数、行数、大小，不发送
 *
 * 推送的是「整份快照」，不是增量：云端每次整份替换，所以中途失败、行数对不上
 * 都绝不发送，免得用残缺数据覆盖掉上一版好数据。
 *
 * 实测要点（2026-12-04，AirScript 2.0 环境）：
 *   - 表对象带 id / name / sheetType / recordsCount / fields；
 *     数据表 sheetType = "xlEtDataBaseSheet"，看板 = "xlDbDashBoardSheet"。
 *   - GetRecords 返回 { offset, records }，offset 是「游标」（记录 id 字符串），
 *     翻页必须把它原样回传；传数字 0/100 会被忽略（一直返回第一页），
 *     传 "100" 会报 Record not found。
 *   - PageSize: 1000 时整表 ≤1000 行一次返回且不带 offset。
 */
var CFG = {
  ENDPOINT: "https://szxpd.776645.xyz/api/ingest",
  TOKEN: "把 INGEST_TOKEN 填在这里",
  DRY_RUN: true,
  PAGE_SIZE: 1000,  // 实测一次可返回 1000 条；服务端若仍按 100 切，会靠 offset 游标继续翻
  MAX_PAGES: 200,   // 防御：每张表最多翻 200 页
  DOC_NAME: ""  // 台账名，会显示在网页「数据源」卡片上；留空则自动读取文档名
};

var DATA_SHEET_TYPE = "xlEtDataBaseSheet";

function main() {
  var sheets = Application.Sheet.GetSheets();
  console.log("共 " + sheets.length + " 个面板，开始读取 …");

  var out = [];
  var errors = [];
  var skipped = [];
  for (var i = 0; i < sheets.length; i++) {
    try {
      var one = readSheet(sheets[i], i);
      if (one.skipped) skipped.push(one.name + "（" + one.skipped + "）");
      else out.push(one);
    } catch (e) {
      errors.push(nameOf(sheets[i]) + " → " + e);
    }
  }

  if (skipped.length) console.log("跳过 " + skipped.length + " 个非数据面板：" + skipped.join("、"));
  if (errors.length) {
    console.log("有 " + errors.length + " 张表读取失败，本次不推送（避免残缺快照覆盖云端）：");
    for (var k = 0; k < errors.length; k++) console.log("  - " + errors[k]);
    return;
  }

  var payload = {
    v: 1,
    source: "wps-airscript",
    doc: CFG.DOC_NAME || detectDocName(),
    at: isoNow(),
    sheets: out
  };
  var body = JSON.stringify(payload);
  console.log("文档名：" + (payload.doc || "（没读到，网页会用默认名）"));
  var rows = 0;
  for (var n = 0; n < out.length; n++) rows += Math.max(0, out[n].rows.length - 1);
  var sample = [];
  for (var q = 0; q < out.length && q < 5; q++) sample.push(out[q].name);
  console.log("表名示例：" + sample.join(" / "));
  console.log("快照：" + out.length + " 张数据表 / " + rows + " 行 / " + body.length + " 字符");

  if (CFG.DRY_RUN) {
    console.log("DRY_RUN = true，未发送。确认表数、行数、大小都对得上后，改成 false 再运行。");
    return;
  }
  if (!CFG.TOKEN || CFG.TOKEN.indexOf("填") >= 0) {
    console.log("TOKEN 没填，已中止。");
    return;
  }

  var res = HTTP.post(CFG.ENDPOINT, body, {
    headers: {
      "Authorization": "Bearer " + CFG.TOKEN,
      "Content-Type": "application/json"
    },
    timeout: 60000
  });
  console.log("HTTP " + res.status + " " + (res.statusText || ""));
  console.log(res.text());
}

/* ---------------- 单表读取 ---------------- */

function readSheet(s, index) {
  var sid = s.id !== undefined ? s.id : s.Id;
  var name = nameOf(s);
  if (!name) name = "未命名表" + ((index || 0) + 1);

  // 看板、仪表盘等不是数据表，GetFields/GetRecords 会报 SheetId not found
  var sheetType = String(s.sheetType !== undefined ? s.sheetType : "");
  if (sheetType && sheetType !== DATA_SHEET_TYPE) {
    return { name: name, skipped: "sheetType=" + sheetType };
  }

  var fields = readFields(s, sid);
  var headers = []; // 表头：字段显示名，与多维表格导出的 xlsx 首行一致
  var keys = [];    // 读取用的 key：优先字段 id，取不到再退回显示名
  for (var i = 0; i < fields.length; i++) {
    var f = fields[i] || {};
    var label = f.name !== undefined ? f.name : (f.Name || "");
    var fid = f.id !== undefined ? f.id : (f.Id || label);
    headers.push(String(label));
    keys.push(String(fid));
  }

  var rows = [headers];
  var cursor = null;   // 上一页返回的 offset 游标
  var total = 0;
  var seen = {};       // 防御：同一记录 id 出现两次说明游标没生效

  for (var page = 0; page < CFG.MAX_PAGES; page++) {
    var params = { SheetId: sid, PageSize: CFG.PAGE_SIZE };
    if (cursor) params.Offset = cursor;

    var resp = Application.Record.GetRecords(params);
    var list = resp && resp.records ? resp.records
      : (resp && resp.Records ? resp.Records : (resp || []));
    if (!list || !list.length) break;

    // 字段接口没给出表头时的兜底：用第一条记录的字段名当表头
    if (!headers.length && list[0] && list[0].fields) {
      var fk = [];
      for (var key in list[0].fields) {
        if (Object.prototype.hasOwnProperty.call(list[0].fields, key)) fk.push(key);
      }
      headers = fk;
      keys = fk.slice();
    }

    for (var r = 0; r < list.length; r++) {
      var rec = list[r] || {};
      var rid = String(rec.id !== undefined ? rec.id : rec.Id);
      if (seen[rid]) throw new Error("第 " + (page + 1) + " 页出现重复记录 " + rid + "，游标没有生效");
      seen[rid] = true;

      var fv = rec.fields || {};
      var line = [];
      for (var c = 0; c < keys.length; c++) {
        var v = fv[headers[c]];
        if (v === undefined || v === null) v = fv[keys[c]];
        line.push(cellText(v));
      }
      rows.push(line);
    }

    total += list.length;
    var next = resp && resp.offset !== undefined ? resp.offset
      : (resp && resp.Offset !== undefined ? resp.Offset : null);
    if (!next || next === cursor || list.length < CFG.PAGE_SIZE) break;
    cursor = next;
  }

  // 与表对象自报的行数核对：对不上宁可报错，也不要推残缺快照
  var expect = Number(s.recordsCount);
  if (isFinite(expect) && expect !== total) {
    throw new Error("读到 " + total + " 行，但表记录数是 " + expect + " 行");
  }

  console.log("  " + name + " → " + total + " 行（" + headers.length + " 列）");
  return { name: name, rows: rows };
}

function readFields(s, sid) {
  // 表对象自带 fields 时直接用，省一次接口调用；没有就回退到 Field.GetFields
  if (s && s.fields && typeof s.fields.length === "number" && s.fields.length) return s.fields;
  var got = Application.Field.GetFields({ SheetId: sid });
  if (!got || typeof got.length !== "number") return [];
  return got;
}

function nameOf(s) {
  var n = s.Name !== undefined ? s.Name
    : (s.name !== undefined ? s.name
      : (s.title !== undefined ? s.title
        : (s.Title !== undefined ? s.Title : "")));
  return String(n || "");
}

/* ---------------- 文档名 ---------------- */

// 不同版本 AirScript 暴露文档名的位置不一样，逐个试；产品名（WPS表格 等）不算文档名
function detectDocName() {
  var candidates = [
    function () { return Application.ActiveWindow && Application.ActiveWindow.Caption; },
    function () { return Application.Caption; },
    function () { return Application.ThisWorkbook && Application.ThisWorkbook.Name; },
    function () { return Application.ActiveWorkbook && Application.ActiveWorkbook.Name; },
    function () { return Application.Workbooks && Application.Workbooks.Item && Application.Workbooks.Item(1).Name; },
    function () { return Application.DocName; },
    function () { return Application.Info && Application.Info.Name; }
  ];
  for (var i = 0; i < candidates.length; i++) {
    try {
      var s = cleanDocName(candidates[i]());
      if (s) return s;
    } catch (e) {}
  }
  return "";
}

// 窗口标题常写成「文档名 - WPS表格」，去掉产品名部分；纯产品名返回空
function cleanDocName(v) {
  var s = String(v === null || v === undefined ? "" : v).trim();
  if (!s) return "";
  s = s.replace(/\s*[-–—|]\s*(WPS表格|WPS文字|WPS演示|WPS|金山文档|金山办公|Kdocs)\s*$/i, "");
  s = s.replace(/^(WPS表格|WPS文字|WPS演示|WPS|金山文档|金山办公|Kdocs)\s*[-–—|]\s*/i, "");
  s = s.replace(/\.(xlsx|xls|dbt|docx|doc)$/i, "");
  if (/^(wps表格|wps文字|wps演示|wps|金山文档|kdocs|金山办公)$/i.test(s)) return "";
  return s;
}

/* ---------------- 单元格转字符串 ---------------- */

function cellText(v) {
  if (v === null || v === undefined) return "";
  var t = typeof v;
  if (t === "string") return v;
  if (t === "number") return String(v);
  if (t === "boolean") return v ? "true" : "false";
  if (t === "object") {
    if (Object.prototype.toString.call(v) === "[object Date]") return dateText(v);
    if (v.Value !== undefined) return cellText(v.Value);
    if (v.value !== undefined) return cellText(v.value);
    if (v.text !== undefined) return String(v.text);
    // 人员字段：{nickName, avatar, id, companyId}
    if (v.nickName !== undefined) return String(v.nickName);
    if (v.name !== undefined) return String(v.name);
    if (v.file_name !== undefined) return String(v.file_name);
    if (v.address !== undefined) return String(v.address);
    if (typeof v.length === "number") {
      var parts = [];
      for (var i = 0; i < v.length; i++) parts.push(cellText(v[i]));
      return parts.join("、");
    }
    return "";
  }
  return String(v);
}

function dateText(d) {
  try {
    return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate();
  } catch (e) {
    return String(d);
  }
}

function isoNow() {
  try {
    return new Date().toISOString();
  } catch (e) {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + "Z";
  }
}

function pad(n) {
  return n < 10 ? "0" + n : String(n);
}

main();
