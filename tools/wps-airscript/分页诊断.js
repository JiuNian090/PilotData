/**
 * 分页 / 看板 诊断 v2（只读，不改数据、不联网）
 *
 * v1 的结论：60 张面板里 12 张「看板」的 GetFields 报 SheetId not found（type 也是 sheet，
 * 不能靠 type 区分）；超过 100 条的表每次调用都返回同样的 100 条（Offset 被忽略），
 * 页面显示 50000 行 = 500 页重复。
 *
 * v2 增加：
 *  1. 对比同一张表「前 100 条」与「Offset=100 / Offset="100" 拿到的第一条 id」是否不同；
 *  2. 测试 GetRecords 不传 PageSize 时返回多少条；
 *  3. 测试 GetRecords 传 MaxRecords=1000 时的条数；
 *  4. 打印 GetRecords 返回对象的全部键（含 Array 下标键的正确写法）；
 *  5. 最后单独测一张小表，确认「小表能读全」。
 *
 * 运行后把整段日志发回即可。
 */
function nameOf(s) {
  return String(s.Name !== undefined ? s.Name : (s.name !== undefined ? s.name : ""));
}

function idOf(s) {
  return s.Id !== undefined ? s.Id : s.id;
}

function keysOf(o) {
  if (o === null || o === undefined) return "(空)";
  var ks = [];
  for (var k in o) ks.push(k);
  if (Object.prototype.toString.call(o) === "[object Array]") {
    return "Array(len=" + o.length + ")";
  }
  return ks.join(",");
}

function firstId(list) {
  if (!list || !list.length) return "-";
  var r = list[0];
  return r && r.id !== undefined ? r.id : "(无id)";
}

function getRecords(sid, extra) {
  var p = { SheetId: sid };
  for (var k in extra) p[k] = extra[k];
  return Application.Record.GetRecords(p);
}

function listOf(r) {
  if (!r) return [];
  if (r.records) return r.records;
  if (r.Records) return r.Records;
  return [];
}

function main() {
  var sheets = Application.Sheet.GetSheets();
  console.log("共 " + sheets.length + " 个面板");

  var big = null, small = null, board = null;
  for (var i = 0; i < sheets.length; i++) {
    var n = nameOf(sheets[i]);
    if (n === "人员基础信息") big = sheets[i];
    if (n === "学习记录") small = sheets[i];
    if (!board && n.indexOf("看板") >= 0) board = sheets[i];
  }

  console.log("==== 一、表对象键名 ====");
  var probeSheets = { "人员基础信息": big, "学习记录": small, "看板": board };
  for (var label in probeSheets) {
    var s = probeSheets[label];
    if (!s) { console.log(label + " → 没找到"); continue; }
    console.log(label + "【" + nameOf(s) + "】键=[" + keysOf(s) + "] id=" + idOf(s) +
      " type=" + s.type + " sheetType=" + s.sheetType);
  }

  if (!big) { console.log("!! 没有 人员基础信息，改用第一张表"); big = sheets[0]; }
  var sid = idOf(big);

  console.log("==== 二、分页参数矩阵（" + nameOf(big) + "） ====");

  function probe(tag, extra) {
    var r, list;
    try {
      r = getRecords(sid, extra);
    } catch (e) {
      console.log(tag + " → 报错：" + e);
      return null;
    }
    list = listOf(r);
    console.log(tag + " → 键=[" + keysOf(r) + "] 条数=" + list.length +
      " 首id=" + firstId(list) +
      " 末id=" + (list.length ? list[list.length - 1].id : "-") +
      " r.offset=" + (r ? r.offset : undefined) +
      " r.Offset=" + (r ? r.Offset : undefined));
    return list;
  }

  var base = probe("A 默认（不传参数）", {});
  probe("B PageSize=100", { PageSize: 100 });
  probe("C PageSize=1000", { PageSize: 1000 });
  var d = probe("D Offset=100（数字）", { PageSize: 100, Offset: 100 });
  var e = probe("E Offset='100'（字符串）", { PageSize: 100, Offset: "100" });
  probe("F MaxRecords=5", { MaxRecords: 5 });
  probe("G PageSize=1000 + MaxRecords=1000", { PageSize: 1000, MaxRecords: 1000 });

  console.log("==== 三、结论辅助 ====");
  console.log("A 首id=" + firstId(base) + " / D 首id=" + firstId(d) + " / E 首id=" + firstId(e));
  if (base && d && firstId(base) === firstId(d)) {
    console.log("→ D 与 A 相同：数字 Offset 无效");
  } else {
    console.log("→ D 与 A 不同：数字 Offset 有效");
  }
  if (base && e && firstId(base) === firstId(e)) {
    console.log("→ E 与 A 相同：字符串 Offset 也无效");
  } else {
    console.log("→ E 与 A 不同：字符串 Offset 有效");
  }

  console.log("==== 四、小表是否能读全（" + nameOf(small) + "） ====");
  if (small) {
    var r2 = getRecords(idOf(small), {});
    var l2 = listOf(r2);
    console.log("小表返回 " + l2.length + " 条，键=[" + keysOf(r2) + "] offset=" + (r2 ? r2.offset : "无"));
  }

  console.log("==== 诊断结束 ====");
}

main();
