/**
 * WPS 多维表格 AirScript「探针」（1.0 / 2.0 都能跑，2026-12-04 在 2.0 上实测通过）
 *
 * 作用：只读结构、只打日志，不改数据、不联网。先确认这台环境到底给了哪些 API。
 * 用法：
 *   1. 打开多维表格 → 右上角「扩展 / 工具」→ AirScript（脚本编辑器）
 *   2. 新建脚本，全文粘贴本文件，点「运行」
 *   3. 打开「日志」，把输出整段发回来
 *
 * 如果这里就报「Application 未定义」「Sheet 未定义」，说明进错了编辑器
 * （进成了 Excel/文字 AirScript，或版本暂不支持数据表）。
 */
function main() {
  console.log("==== 探针开始 ====");

  try {
    console.log("Application 成员: " + Object.keys(Application).join(", "));
  } catch (e) {
    console.log("读 Application 失败: " + e);
  }

  var sheets;
  try {
    sheets = Application.Sheet.GetSheets();
  } catch (e) {
    console.log("GetSheets 失败: " + e);
    return;
  }
  console.log("工作表数量 = " + sheets.length);
  console.log("第一张表 = " + safeJson(sheets[0]));

  var sid = sheets[0].Id !== undefined ? sheets[0].Id : sheets[0].id;
  console.log("第一张表 SheetId = " + sid);

  try {
    var fields = Application.Field.GetFields({ SheetId: sid });
    console.log("字段数量 = " + fields.length);
    console.log("字段列表 = " + safeJson(fields).slice(0, 1500));
  } catch (e) {
    console.log("GetFields 失败: " + e);
  }

  try {
    var recs = Application.Record.GetRecords({ SheetId: sid, PageSize: 2 });
    console.log("GetRecords 返回类型 = " + Object.prototype.toString.call(recs));
    console.log("GetRecords 返回 keys = " + (recs && typeof recs === "object" ? Object.keys(recs).join(",") : "n/a"));
    console.log("GetRecords 内容 = " + safeJson(recs).slice(0, 2500));
  } catch (e) {
    console.log("GetRecords 失败: " + e);
  }

  console.log("==== 探针结束 ====");
}

function safeJson(x) {
  try { return JSON.stringify(x); } catch (e) { return String(x); }
}

main();
