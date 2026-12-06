/* P8 自测：生命周期模型（阶段映射 / 规划状态 / 动作优先级 / 组合统计 / engine 接入）。
   不依赖 dump.json；旧快照 + 合成人各跑一遍，改动 lifecycle/engine 后回归。 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const LC = require("../web/assets/lifecycle.js");
const Engine = require("../web/assets/engine.js");

/* 1) 阶段映射：唯一来源、顺序、下一站 key */
assert.equal(LC.STAGES.length, 14);
assert.equal(LC.stageOf("A1类副驾驶").key, "CP_A1");
assert.equal(LC.stageOf("D类副驾驶").key, "CP_D");
assert.equal(LC.stageOf("Z类机长").key, "CAP_Z");
assert.equal(LC.stageOf("教员").key, "INS");
assert.equal(LC.stageOf("未知等级").key, "UNK");

/* 2) 合成人：风险 / 卡点 / 缺数据 / 可报检 / 到顶 */
const base = {
  stage: "CP_A2", stageLabel: "A2 类副驾驶",
  items: [
    { name: "转 B 类积累起落（需 30）", met: false, cur: 12, need: 30, unit: "个" },
    { name: "本机型经历（需 300h）", met: true, cur: 320, need: 300, unit: "h" }
  ],
  cred: [], credMissing: [], risk: {}, pipe: {}, events: [], stageSince: "2025-01-01"
};
const risk = LC.plan(Object.assign({}, base, {
  cred: [{ k: "MED", label: "体检合格证", state: "red", days: 5, expires: "2026-12-10" }]
}));
assert.equal(risk.status, "risk");
assert.ok(risk.blockers.some((b) => b.kind === "cred" && b.level === "red"));
assert.equal(risk.actions[0].kind, "cred", "风险动作必须排第一");
assert.equal(risk.next, "CP_B");
assert.ok(risk.nextLabel.indexOf("B 类") >= 0);

const blocked = LC.plan(base);
assert.equal(blocked.status, "blocked");
assert.ok(blocked.blockers.some((b) => b.kind === "item"));
assert.ok(blocked.actions.some((a) => a.priority === 2));

const dataGap = LC.plan(Object.assign({}, base, {
  items: [{ name: "本机型经历（需 300h）", met: true, cur: 320, need: 300, unit: "h" }],
  credMissing: ["MED", "REC"]
}));
assert.equal(dataGap.status, "data", "有缺失资质且硬性项齐，应显示缺数据而不是可报检");

const ready = LC.plan(Object.assign({}, base, {
  items: [{ name: "本机型经历（需 300h）", met: true, cur: 320, need: 300, unit: "h" }]
}));
assert.equal(ready.status, "ready");
assert.equal(ready.score, 100);

const terminal = LC.plan(Object.assign({}, base, { stage: "INS", stageLabel: "教员", items: [] }));
assert.equal(terminal.status, "terminal");

/* 3) 时间轴倒序 */
const tl = LC.plan(Object.assign({}, base, {
  events: [{ date: "2026-01-01", type: "check", label: "检查", title: "航前" }],
  cred: [{ k: "MED", label: "体检", state: "valid", days: 200, expires: "2027-06-01" }]
})).timeline;
assert.ok(tl.length >= 2);
assert.ok(String(tl[0].date) >= String(tl[1].date));

/* 4) 旧快照：每个人都能生成 plan，组合统计守恒（data/build/data.js 被忽略，干净检出时跳过） */
globalThis.window = globalThis;
let stats = null;
try {
  await import("../data/build/data.js");
} catch (e) {
  console.log("  · 没有 data/build/data.js（干净检出/CI），旧快照这一段跳过");
}
const people = globalThis.DATA && globalThis.DATA.people;
if (people && people.length) {
  const withPlan = people.map((p) => Object.assign({}, p, { plan: LC.plan(p) }));
  stats = LC.portfolio(withPlan);
  assert.equal(stats.total, people.length);
  assert.equal(Object.values(stats.byStatus).reduce((a, b) => a + b, 0), people.length);
}

/* 5) engine 接入：最小合成表也要产出 p.plan / planStats */
const rows = [["员工号", "姓名", "技术等级"], ["100001", "张三", "A1类副驾驶"]];
const out = Engine.computeEngine({ "人员基础信息": rows });
assert.equal(out.people.length, 1);
assert.ok(out.people[0].plan, "engine 必须给每个人挂 plan");
assert.equal(out.planStats.total, 1);
assert.equal(out.planStats.byStage.CP_A1, 1);

console.log("P8 OK:", {
  people: stats ? stats.total : 0,
  byStatus: stats ? stats.byStatus : {},
  stageNext: LC.stageOf("A2类副驾驶").key + "→" + risk.next + " " + risk.nextLabel
});

console.log("RESULT: PASS");
