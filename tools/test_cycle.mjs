/* P10 自测：资质跨表回退 + 飞行经历模型 + 生命周期要求知识库。
   运行：node tools/test_cycle.mjs */
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const Engine = require("../web/assets/engine.js");
const Cycle = require("../web/assets/cycle.js");

const tables = {
  "人员基础信息": [
    ["员工号", "姓名", "技术等级", "英语等级", "英语到期日期", "复训基准月1", "最近飞行日期"],
    ["100001", "张三", "A1类副驾驶", "ICAO4", "2027-01-01", "3", "2026-05-01"]
  ],
  "人员运行资质梳理表": [
    ["姓名", "员工号", "体检合格证有效期", "复训", "应急训练", "危险品", "换季学习", "机型资格（南航智行显示）"],
    ["", "", "", "", "", "", "", ""]
  ],
  "学习记录": [
    ["日期", "参加人员", "学习内容", "学习形式"],
    ["2026-11-01", "张三100001", "应急生存训练与客舱释压", "线下"],
    ["2026-10-01", "张三100001", "危险品运输复训", "线上"]
  ],
  "深圳基地总经历": [
    ["员工号", "姓名", "实际机型", "总经历数时间", "总起落数"],
    ["100001", "张三", "A320", "320", "80"]
  ]
};

const out = Engine.computeEngine(tables);
assert.equal(out.people.length, 1, "应解析出 1 人");
const p = out.people[0];
assert.ok(p.credIndex, "应有资质长表");
assert.ok(p.exp, "应有飞行经历模型");
assert.equal(p.credIndex.TYPE.state, "valid");
assert.equal(p.credIndex.TYPE.source, "深圳基地总经历·实际机型", "机型应跨表回退");
assert.equal(p.credIndex.EMERG.state, "unverified", "学习记录里的应急课只能标待核");
assert.ok(p.credIndex.EMERG.source.indexOf("学习/检查记录") === 0);
assert.equal(p.credIndex.DG.state, "unverified");
assert.equal(p.credIndex.MED.state, "missing", "体检不能拿健康表/课程回退");
assert.ok(p.credIndex.REC.evidence.indexOf("基准月") >= 0, "复训应提示基准月");
assert.ok(p.exp.daysSinceFlight !== null && p.exp.daysSinceFlight > 0, "应算出最近飞行天数");
assert.equal(p.cred.filter((c) => c.k === "TYPE").length, 1, "资质键不能重复");

/* 知识库完整性：阶段全部覆盖、条款/来源不为空、课程节点存在 */
assert.equal(Cycle.STAGES.length, 14);
assert.ok(Cycle.REQS.length >= 35);
Cycle.REQS.forEach((r) => {
  assert.ok(r.label && r.value && r.clause && r.source, "要求项字段要齐：" + r.label);
  assert.ok(r.stage === "*" || Cycle.STAGES.some((s) => s.key === r.stage), "未知阶段：" + r.stage);
});
Cycle.STAGES.forEach((s) => assert.ok(Cycle.forStage(s.key).length, "阶段无要求：" + s.key));
assert.ok(Cycle.COURSES.length >= 8);

console.log("P10 OK:", {
  cred: p.cred.length,
  states: p.cred.reduce((a, c) => { a[c.state] = (a[c.state] || 0) + 1; return a; }, {}),
  exp: p.exp,
  reqs: Cycle.REQS.length,
  courses: Cycle.COURSES.length
});

console.log("RESULT: PASS");
