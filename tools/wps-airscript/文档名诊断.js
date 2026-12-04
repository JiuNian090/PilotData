/**
 * 文档名诊断（只读，不推送）
 *
 * 用途：新版推送脚本读不到文档名时，跑这个看看 AirScript 到底把文档名放在哪。
 * 运行后把日志整段发回来即可。
 */
var PROBE_MEMBERS = [
  "Name", "DocName", "FileName", "Path", "Title", "Book", "Workbook",
  "Document", "Doc", "Info", "Sheet", "BookName", "DocInfo", "Context"
];

var PROBE_METHODS = ["GetName", "GetDocName", "GetTitle", "GetFileName"];

function show(label, fn) {
  var v;
  try {
    v = fn();
  } catch (e) {
    console.log(label + " → 抛错：" + e);
    return;
  }
  console.log(label + " → " + describe(v));
}

function describe(v) {
  if (v === null) return "null";
  if (v === undefined) return "undefined";
  var t = typeof v;
  if (t === "string") return "字符串 \"" + v + "\"";
  if (t === "number" || t === "boolean") return t + " " + String(v);
  if (t === "function") return "函数";
  var keys = [];
  try {
    for (var k in v) {
      if (Object.prototype.hasOwnProperty.call(v, k)) keys.push(k);
    }
  } catch (e) {}
  var out = "对象，自有键 " + keys.length + " 个";
  if (keys.length) out += "：" + keys.slice(0, 40).join(", ");
  return out;
}

function main() {
  console.log("=== 1. Application 上的成员 ===");
  var appKeys = [];
  try {
    for (var k in Application) {
      if (Object.prototype.hasOwnProperty.call(Application, k)) appKeys.push(k);
    }
  } catch (e) {
    console.log("遍历 Application 失败：" + e);
  }
  console.log("Application 自有键 " + appKeys.length + " 个：" + appKeys.join(", "));

  console.log("");
  console.log("=== 2. 逐个属性探测 ===");
  for (var i = 0; i < PROBE_MEMBERS.length; i++) {
    (function (m) {
      show("Application." + m, function () { return Application[m]; });
      show("typeof Application." + m, function () { return typeof Application[m]; });
    })(PROBE_MEMBERS[i]);
  }

  console.log("");
  console.log("=== 3. 逐个方法探测 ===");
  for (var j = 0; j < PROBE_METHODS.length; j++) {
    (function (m) {
      show("Application." + m + "()", function () {
        if (typeof Application[m] !== "function") return "不是函数";
        return Application[m]();
      });
    })(PROBE_METHODS[j]);
  }

  console.log("");
  console.log("=== 4. 常见的二级对象 ===");
  show("Application.Info 的所有键", function () {
    if (!Application.Info) return "不存在";
    var ks = [];
    for (var k2 in Application.Info) {
      if (Object.prototype.hasOwnProperty.call(Application.Info, k2)) ks.push(k2);
    }
    return ks;
  });
  show("Application.Sheet 的所有键", function () {
    if (!Application.Sheet) return "不存在";
    var ks = [];
    for (var k3 in Application.Sheet) {
      if (Object.prototype.hasOwnProperty.call(Application.Sheet, k3)) ks.push(k3);
    }
    return ks;
  });
  show("第一张表的全部键", function () {
    var sheets = Application.Sheet.GetSheets();
    if (!sheets || !sheets.length) return "没有表";
    var ks = [];
    for (var k4 in sheets[0]) {
      if (Object.prototype.hasOwnProperty.call(sheets[0], k4)) ks.push(k4);
    }
    return ks;
  });
  show("第一张表的 extArgs", function () {
    var sheets2 = Application.Sheet.GetSheets();
    return sheets2 && sheets2.length ? sheets2[0].extArgs : "没有表";
  });

  console.log("");
  console.log("=== 诊断结束 ===");
}

main();
