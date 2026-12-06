/* P20 自测：没有资质的人不产生“到期”预警。
   规则：有等级+有到期日 → 正常到期；有等级无到期日 → 只报数据缺口；无等级 → 不适用。 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const Engine = require("../web/assets/engine.js");
const Rules = require("../web/assets/rules.js");

const sheet = (headers, rows) => [headers].concat(rows || []);
const baseHead = ["员工号", "姓名", "技术等级", "所属班组", "出生日期", "年龄", "英语等级", "英语到期日期", "总经历时间", "总起落", "最后修改人", "修改时间"];
const data = {
  "人员基础信息": sheet(baseHead, [
    ["200001", "无英语", "A1副驾驶", "一分部", "1995-01-01", "30", "", "", "300", "80", "测试", "2026-12-01 10:00"],
    ["200002", "有等级无日期", "A1副驾驶", "一分部", "1995-01-01", "30", "4", "", "300", "80", "测试", "2026-12-01 10:00"]
  ]),
  "人员运行资质梳理表": sheet(["姓名", "员工号"], [])
};

const out = Engine.computeEngine(data);
const a = out.people.find((p) => p.id === "200001");
const b = out.people.find((p) => p.id === "200002");
assert.equal(a.credIndex.EN.state, "na", "没有英语等级应是“不适用”，不是缺失/过期");
assert.ok(a.credMissing.indexOf("EN") < 0, "不适用不应计入 credMissing");
assert.equal(b.credIndex.EN.state, "missing", "有等级无到期日应是缺数据");
assert.ok(b.credMissing.indexOf("EN") >= 0, "有等级无到期日应提示补录");

const alerts = Rules.evaluate(out);
const enA = alerts.filter((x) => x.pid === a.id && (x.ruleId === "EN_EXP" || x.ruleId === "EN_MISSING"));
const enB = alerts.filter((x) => x.pid === b.id && (x.ruleId === "EN_EXP" || x.ruleId === "EN_MISSING"));
assert.equal(enA.length, 0, "没有英语等级不应产生英语到期/缺失预警");
assert.equal(enB.filter((x) => x.ruleId === "EN_EXP").length, 0, "有等级无日期不应报“过期”");
assert.equal(enB.filter((x) => x.ruleId === "EN_MISSING").length, 1, "有等级无日期只报数据缺口");

console.log("P20 OK:", {
  noLevel: { state: a.credIndex.EN.state, missing: a.credMissing, alerts: enA.length },
  levelNoDate: { state: b.credIndex.EN.state, missing: b.credMissing, alerts: enB.map((x) => x.ruleId) }
});

console.log("RESULT: PASS");
