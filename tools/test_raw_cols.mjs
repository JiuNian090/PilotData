/* 门禁：raw 列选取 —— 关键列不能被列上限截掉
   背景：WPS 多维表格里后加的字段排在表尾，若 raw 只按原顺序取前 14 列，
   「关注类别」会被截掉；表现是线上“只有关注级别、没有关注类别”，审班也拿不到分类。
   断言：
   1) 关注类别排在很后面时仍被保留；
   2) 关注级别/姓名/员工号 也在；
   3) 列数不超过 MAX_COLS，且输出列序与原表一致；
   4) 表单元列（提交时间等）仍被剔掉。 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const RAW = require(path.join(ROOT, "web/assets/raw.js"));

let pass = 0, fail = 0;
const out = [];
function ok(name, cond, extra) {
  if (cond) { pass++; out.push("  \u2713 " + name); }
  else { fail++; out.push("  \u2717 " + name + (extra ? " \u2014 " + JSON.stringify(extra) : "")); }
}

const head = ["姓名", "技术等级", "员工号", "关注级别", "符合情形", "具体原因", "进入时间",
  "最早退出时间", "管控措施", "管控记录", "谈心谈话情况", "退出评估", "退出时间", "标记", "备注甲", "备注乙", "关注类别"];
const row = ["\u9648\u6d77", "A320\u673a\u957f", "100001", "\u91cd\u70b9\u5173\u6ce8", "\u7b26\u5408", "\u539f\u56e0",
  "2026-01-01", "2026-06-01", "\u5f3a\u5316\u76d1\u63a7", "\u8bb0\u5f55", "\u8c08\u8bdd", "\u4fdd\u7559", "2026-06-01",
  "\u6807\u8bb0", "\u5907\u6ce8", "\u5907\u6ce8", "\u4f5c\u98ce\u7c7b"];
const raw = {
  "\u91cd\u70b9\u4eba\u5458\u7ba1\u63a7": [head, row, ["\u6797\u5ddd", "A320\u526f\u9a7e\u9a76", "100002", "\u9884\u9632\u5173\u6ce8", "", "", "2026-02-01", "", "", "", "", "", "", "", "", "", "\u6280\u672f\u7c7b"]],
  "\u8c08\u5fc3\u8c08\u8bdd\u8bb0\u5f55": [["\u63d0\u4ea4\u65f6\u95f4", "\u59d3\u540d", "\u5185\u5bb9"], ["2026-01-01", "\u9648\u6d77", "\u5df2\u6c9f\u901a"]],
};
const picked = RAW.pick(raw);
const t = picked["\u91cd\u70b9\u4eba\u5458\u7ba1\u63a7"];
ok("\u91cd\u70b9\u4eba\u5458\u8868\u88ab\u4fdd\u7559", !!t);
if (t) {
  ok("\u5217\u6570\u4e0d\u8d85\u8fc7 MAX_COLS", t.cols.length <= 14, t.cols.length);
  ok("\u5173\u6ce8\u7c7b\u522b\u4fdd\u7559", t.cols.indexOf("\u5173\u6ce8\u7c7b\u522b") >= 0, t.cols);
  ok("\u5173\u6ce8\u7ea7\u522b\u4fdd\u7559", t.cols.indexOf("\u5173\u6ce8\u7ea7\u522b") >= 0, t.cols);
  ok("\u59d3\u540d\u4e0e\u5458\u5de5\u53f7\u4fdd\u7559", t.cols.indexOf("\u59d3\u540d") >= 0 && t.cols.indexOf("\u5458\u5de5\u53f7") >= 0, t.cols);
  const c = t.cols.indexOf("\u5173\u6ce8\u7c7b\u522b");
  ok("\u884c\u6570\u636e\u4e0e\u8868\u5934\u5bf9\u9f50", t.rows.length === 2 && t.rows[0][c] === "\u4f5c\u98ce\u7c7b", t.rows[0] && t.rows[0][c]);
  const sorted = t.cols.join("|");
  ok("\u5217\u5e8f\u4e0e\u539f\u8868\u4e00\u81f4", sorted === head.filter(function (h) { return t.cols.indexOf(h) >= 0; }).join("|"), sorted);
}
const g = picked["\u8c08\u5fc3\u8c08\u8bdd\u8bb0\u5f55"];
ok("\u8868\u5355\u5143\u5217\u4ecd\u88ab\u5254\u9664", !!g && g.cols.indexOf("\u63d0\u4ea4\u65f6\u95f4") < 0, g && g.cols);

out.forEach(function (l) { console.log(l); });
console.log("RESULT: " + (fail ? "FAIL " + fail + " \u9879" : "PASS"));
process.exit(fail ? 1 : 0);
