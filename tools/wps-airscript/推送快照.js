/**
 * 把整份 WPS 多维表格快照推到 Cloudflare（AirScript 1.0）
 *
 * 前置：
 *   1. 脚本编辑器【工具栏 → 服务】里添加「网络API」（不加会报 HTTP 未定义）
 *   2. 已在本仓库部署好 /api/ingest，并拿到 INGEST_TOKEN（见 docs/云数据源-AirScript.md）
 *   3. 第一次运行保持 DRY_RUN = true：只打印表数、行数、大小，不发送
 *
 * 推送的是「整份快照」，不是增量：云端每次整份替换，所以中途失败绝不发送，
 * 免得用残缺数据覆盖掉上一版好数据。
 */
var CFG = {
  ENDPOINT: "https://szxpd.776645.xyz/api/ingest",
  TOKEN: "把 INGEST_TOKEN 填在这里",
  DRY_RUN: true,
  PAGE_SIZE: 100,   // 文档规定单次最多 100 条
  MAX_PAGES: 500    // 防御：每张表最多翻 500 页（5 万条）
};

function main() {
  var sheets = Application.Sheet.GetSheets();
  console.log("共 " + sheets.length + " 张表，开始读取 …");

  var out = [];
  var errors = [];
  for (var i = 0; i < sheets.length; i++) {
    try {
      out.push(readSheet(sheets[i]));
    } catch (e) {
      errors.push(nameOf(sheets[i]) + " → " + e);
    }
  }

  if (errors.length) {
    console.log("有 " + errors.length + " 张表读取失败，本次不推送（避免残缺快照覆盖云端）：");
    for (var k = 0; k < errors.length; k++) console.log("  - " + errors[k]);
    return;
  }

  var payload = {
    v: 1,
    source: "wps-airscript",
    at: isoNow(),
    sheets: out
  };
  var body = JSON.stringify(payload);
  var rows = 0;
  for (var n = 0; n < out.length; n++) rows += Math.max(0, out[n].rows.length - 1);
  console.log("快照：" + out.length + " 张表 / " + rows + " 行 / " + body.length + " 字符");

  if (CFG.DRY_RUN) {
    console.log("DRY_RUN = true，未发送。确认行数、表数都对得上后，改成 false 再运行。");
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

function readSheet(s) {
  var sid = s.Id !== undefined ? s.Id : s.id;
  var name = nameOf(s);

  var fields = Application.Field.GetFields({ SheetId: sid });
  if (!fields || typeof fields.length !== "number") fields = []; // 防御：不同版本可能返回对象
  var headers = []; // 表头：字段显示名，与多维表格导出的 xlsx 首行一致
  var keys = [];    // 读取用的 key：优先字段 id，取不到再退回显示名

  for (var i = 0; i < fields.length; i++) {
    var f = fields[i];
    var label = f.name !== undefined ? f.name : (f.Name || "");
    var id = f.id !== undefined ? f.id : (f.Id || label);
    headers.push(String(label));
    keys.push(String(id));
  }

  var rows = [headers];
  var offset = "";

  for (var page = 0; page < CFG.MAX_PAGES; page++) {
    var req = { SheetId: sid, PageSize: CFG.PAGE_SIZE };
    if (offset !== "" && offset !== null && offset !== undefined) req.Offset = offset;

    var resp = Application.Record.GetRecords(req);
    var list = resp && resp.Records ? resp.Records
      : (resp && resp.records ? resp.records : resp);
    if (!list || !list.length) break;

    // 字段接口没给出表头时的兜底：用第一条记录的字段名当表头
    if (!headers.length && list[0] && list[0].fields) {
      var fk = [];
      for (var key in list[0].fields) if (Object.prototype.hasOwnProperty.call(list[0].fields, key)) fk.push(key);
      headers = fk;
      keys = fk.slice();
    }

    for (var r = 0; r < list.length; r++) {
      var fv = list[r].fields || {};
      var line = [];
      for (var c = 0; c < keys.length; c++) {
        var v = fv[headers[c]];
        if (v === undefined || v === null) v = fv[keys[c]];
        line.push(cellText(v));
      }
      rows.push(line);
    }

    var next = resp && resp.Offset !== undefined ? resp.Offset : (resp && resp.offset);
    if (next === undefined || next === null || next === "" || next === offset) break;
    offset = next;
  }

  if (rows.length < 2) console.log("  ! " + name + " 没有读到记录");
  else console.log("  " + name + " → " + (rows.length - 1) + " 行");

  return { name: name, rows: rows };
}

function nameOf(s) {
  return String(s.Name !== undefined ? s.Name : (s.name || ""));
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
    if (v.name !== undefined) return String(v.name);
    if (v.file_name !== undefined) return String(v.file_name);
    if (v.length !== undefined) {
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
