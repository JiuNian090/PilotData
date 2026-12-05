/* P19：A320 训练大纲参考校验。
   训练大纲不是《飞行技术管理手册》条款，只做“训练大纲参考”展示；
   手册依据仍由 clause-util.manualOf 决定。 */
import { createRequire } from "module";
const require = createRequire(import.meta.url);

globalThis.SZTrainingText = require("../web/assets/training-lite.js");
const TT = require("../web/assets/training-util.js");
globalThis.SZClauseText = require("../web/assets/clauses-lite.js");
const CU = require("../web/assets/clause-util.js");
const R = require("../web/assets/rules.js");

let fails = 0;
function ok(cond, msg) {
  if (!cond) { fails++; console.log("FAIL " + msg); } else console.log("ok   " + msg); }
function eq(a, b, msg) { ok(a === b, msg + "  (got " + JSON.stringify(a) + ")"); }

const keys = Object.keys(globalThis.SZTrainingText);
eq(keys.length, 9, "训练大纲节选 9 条");
["TO-2.6.2.1","TO-4.8.2.1","TO-8.5.1.5","TO-13.6.1","TO-15.6.4","TO-24.7.1.1","TO-40.7","TO-43.8"].forEach(function (k) {
  ok(keys.indexOf(k) >= 0, "存在 " + k);
});
keys.forEach(function (k) {
  const x = TT.trainingOf(k);
  ok(x.kind === "text" && x.text && x.page > 0, k + " 可取原文与页码");
  ok(x.text.length <= 321, k + " 节选不超过 320 字");
});

/* 页码准确性（PDF 页脚） */
eq(TT.trainingOf("TO-2.6.2.1").page, 36, "危险品 p36");
eq(TT.trainingOf("TO-8.5.1.5").page, 127, "升级 2700h p127");
eq(TT.trainingOf("TO-40.7").page, 444, "安保 24 个月 p444");
eq(TT.trainingOf("TO-43.8").page, 473, "PBN 年度 p473");

/* 训练大纲只作参考，不能冒充手册依据 */
eq(CU.manualOf("训练大纲·PBN").kind, "none", "训练大纲口径不是手册依据");
eq(TT.trainingOf("TO-43.8").kind, "text", "训练大纲自身可取原文");

/* 规则映射：6 条资质规则有训练大纲参考，且 key 必须存在 */
const trained = R.RULES.filter(function (r) { return r.train; });
eq(trained.length, 6, "6 条规则带训练大纲参考");
trained.forEach(function (r) {
  ok(!!globalThis.SZTrainingText[r.train], r.id + " 训练大纲 key 存在：" + r.train);
});
eq((R.RULES_BY_ID.PBN || {}).train, "TO-43.8", "PBN 映射 TO-43.8");
eq((R.RULES_BY_ID.SEC_EXP || {}).train, "TO-40.7", "SEC 映射 TO-40.7");
eq((R.RULES_BY_ID.DG_EXP || {}).train, "TO-2.6.2.1", "DG 映射 TO-2.6.2.1");
eq((R.RULES_BY_ID.CRM_EXP || {}).train, "TO-24.7.1.1", "CRM 映射 TO-24.7.1.1");

/* 正文关键数字 */
ok(TT.trainingOf("TO-8.5.1.5").text.indexOf("2700") >= 0, "升级 2700 小时");
ok(TT.trainingOf("TO-43.8").text.indexOf("一年一次") >= 0, "PBN 一年一次");
ok(TT.trainingOf("TO-40.7").text.indexOf("24 个日历月") >= 0, "安保 24 个月");
ok(TT.trainingOf("TO-13.6.1").text.indexOf("25 小时") >= 0, "复训 25 小时");

if (fails) { console.log("\nRESULT FAIL " + fails); process.exit(1); }
console.log("\nRESULT PASS");
