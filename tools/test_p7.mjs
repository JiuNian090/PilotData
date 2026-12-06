/* P7 自测：身份解析 / 资质长表 / 事件归属 / 规则覆盖。
   不依赖 dump.json 或 xlsx，用最小合成表跑通 engine + rules，供改动后回归。 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const ID = require("../web/assets/identity.js");
const Engine = require("../web/assets/engine.js");
const Rules = require("../web/assets/rules.js");

const DAY = 86400000;
const now = new Date();
const d = (n) => {
  const t = new Date(now.getTime() + n * DAY);
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
};
const sheet = (headers, rows) => [headers].concat(rows);

const baseHead = ["员工号", "姓名", "技术等级", "所属班组", "出生日期", "年龄", "英语等级", "英语到期日期", "总经历时间", "总起落", "RNP资质", "三类资质", "昆明机场", "大连机场", "FBOP", "ENEA", "ESEA", "RNEA", "RSEA", "A1日期", "A2日期", "B类日期", "C类日期", "D类日期", "A类机长日期", "C类机长日期", "拟升级", "进入南航时间", "最后修改人", "修改时间"];
const baseRows = [
  ["100001", "张三", "A1副驾驶", "一分部", "1995-01-01", "30", "ICAO 4", d(20), "300", "80", "具备", "具备", "具备", "不涉及", "具备", "具备", "不涉及", "具备", "不涉及", d(-100), "", "", "", "", "", "", "", "2020-01-01", "测试", "2026-12-01 10:00"],
  ["100002", "李四", "C类副驾驶", "二分部", "1976-06-01", "50", "ICAO 5", d(200), "1600", "400", "具备", "具备", "具备", "具备", "具备", "具备", "具备", "具备", "具备", d(-400), d(-300), d(-200), d(-100), "", "", "", "", "2010-01-01", "测试", "2026-12-01 10:00"],
  ["100003", "王五", "B类副驾驶", "一分部", "1990-03-01", "35", "ICAO 4", d(-5), "700", "150", "具备", "具备", "", "", "", "具备", "", "", "", "", "", "", "", "", "", "", "", "2015-01-01", "测试", "2026-12-01 10:00"]
];
const qualHead = ["姓名", "员工号", "换季学习", "应急训练", "危险品", "复训", "安保培训", "TRI（仅教员填写）", "机长年度", "ICAO4有效期", "体检合格证有效期", "CRM完成日期", "近期经历是否满足（90天3起落）", "护照有效期", "录入日期", "现技术等级", "机型资格（南航智行显示）", "备注", "熟练检查到期日", "PBN训练到期日"];
const qualRows = [
  ["张三", "100001", d(180), d(180), d(180), d(180), d(180), "", d(180), d(20), d(5), d(180), "是", d(1000), d(-1), "A1副驾驶", "A320", "", d(10), d(180)],
  ["李四", "100002", d(-30), d(200), d(200), d(200), d(200), "", d(200), d(200), d(90), d(200), "否", d(1000), d(-1), "C类副驾驶", "A320", "", d(200), d(200)]
];

const data = {
  "人员基础信息": sheet(baseHead, baseRows),
  "人员运行资质梳理表": sheet(qualHead, qualRows),
  "检查计划": sheet(["检查日期", "检查组成员", "检查形式", "完成情况", "检查内容", "发现问题", "涉及人员", "好的方面", "工作提示"], [
    [d(-10), "检查员甲", "航前检查", "已完成", "CZ123 航前准备", "张三100001 未带执照；李四 准备不充分", "张三100001，李四", "整齐", ""],
    [d(-5), "检查员乙", "航前检查", "已完成", "CZ456 航前准备", "王五航前准备不足", "", "", ""]
  ]),
  "谈心谈话记录": sheet(["谈话对象", "日期", "谈话人", "谈话具体原因", "谈话内容", "谈话对象表态", "谈话人职务", "谈话方式", "谈话适用情形"], [
    ["张三（100001）", d(-3), "书记", "近期预警", "提醒注意", "接受", "书记", "面谈", ""]
  ]),
  "学习记录": sheet(["序号", "材料准备", "主持人", "日期", "时间", "学习形式", "学习内容", "参加人员"], [
    ["1", "材料", "经理", d(-7), "14:00", "集中", "冬季运行", "李四、王五"]
  ]),
  "事件复盘": sheet(["日期", "航班号", "事件", "左座", "右座", "观察员", "事件概述"], [
    [d(-2), "CZ789", "偏差", "张三100001", "李四100002", "", "进近偏高"]
  ]),
  "分部考核记录": sheet(["姓名", "发生日期", "事件描述", "考核依据", "分值", "备注", "员工号", "分类", "加减分"], [
    ["王五", d(-4), "航前检查问题", "考核细则", "2", "", "100003", "安全", "-2"]
  ]),
  "FNPT训练验证统计": sheet(["姓名", "员工号", "记忆项目", "重大场景演练", "完成情况", "验证日期", "验证人"], [
    ["张三", "100001", "记忆项目", "发动机失效", "已完成", d(-20), "教员甲"]
  ]),
  "重点人员管控": sheet(["姓名", "员工号", "进入时间", "关注级别", "关注类别", "最早退出时间", "管控措施", "标记"], [
    ["张三", "100001", d(-30), "橙色", "技能", d(15), "带飞", "是"]
  ]),
  "副驾驶拜师": sheet(["姓名", "员工号", "技术等级", "师父姓名", "是否征求师父同意"], [
    ["李四", "100002", "C类副驾驶", "张三", ""]
  ])
};

/* 1) 身份解析 */
const id = ID.build([{ id: "100001", name: "张三" }, { id: "100002", name: "李四" }, { id: "100003", name: "王五" }, { id: "100004", name: "张三" }]);
assert.equal(id.resolveToken("张三100001")[0].person.id, "100001");
assert.equal(id.resolveToken("张三（100001）")[0].method, "name");
assert.equal(id.resolveText("张三100001，李四").length, 2, "逗号按中文切分，两段都应解析");
assert.equal(id.resolveToken("张三")[0].ambiguous, true, "同名必须标记歧义");
assert.equal(id.resolveText("机组张三航前准备不充分")[0].method, "text");

/* 2) engine：资质长表 */
const out = Engine.computeEngine(data);
assert.equal(out.people.length, 3);
const zs = out.people.find((p) => p.id === "100001");
assert.ok(zs.cred.length >= 14, "除 TRI（非教员）外 14 类资质都要有记录");
assert.ok(!zs.credIndex.TRI, "非教员不建 TRI 记录");
assert.equal(zs.credIndex.MED.state, "red", "体检 5 天内应红");
assert.equal(zs.credIndex.REC.state, "valid");
assert.equal(zs.credIndex.PROF.state, "red");
assert.equal(zs.credIndex.PBN.state, "valid");
assert.equal(zs.credMissing.length, 0, "张三缺：" + zs.credMissing.join(","));
assert.equal(zs.risk.focusLevel, "橙色");
assert.ok(zs.risk.focusExit, "重点退出时间应挂上");

const ww = out.people.find((p) => p.id === "100003");
assert.ok(ww.credMissing.length >= 5, "王五缺资质应被列出");

/* 3) 事件归属 */
assert.ok(zs.events.length >= 5, "张三应有检查/谈心/复盘/FNPT/重点等事件");
const j = out.joins.find((x) => x.table === "检查计划");
assert.ok(j && j.matched >= 2, "检查计划应至少归属 2 行（涉及人员 + 文本扫描）");
assert.ok(out.joins.find((x) => x.table === "事件复盘").matched >= 1);
assert.ok(out.joins.find((x) => x.table === "学习记录").matched >= 1);
assert.ok(out.joins.find((x) => x.table === "分部考核记录").matched >= 1);

/* 4) 规则：至少 50 条、唯一、能算覆盖度 */
assert.ok(Rules.RULE_COUNT >= 50, "规则数应 ≥50");
assert.equal(new Set(Rules.RULES.map((r) => r.id)).size, Rules.RULE_COUNT);
const alerts = Rules.evaluate(out);
assert.ok(alerts.length > 0);
const cov = Rules.coverage(out, alerts);
assert.equal(cov.length, Rules.RULE_COUNT);
assert.equal(cov.length, 50);
assert.ok(cov.some((r) => r.status === "fired"));
assert.ok(cov.some((r) => r.status === "blocked"), "缺体检/复训数据时必须显示 blocked");
assert.ok(cov.filter((r) => r.status === "blocked").every((r) => r.reason.indexOf("缺数据") === 0));
const firedIds = new Set(alerts.map((a) => a.ruleId));
assert.ok(firedIds.has("MED"), "体检 5 天内应命中 MED");
assert.ok(firedIds.has("PROF_CHECK"), "熟练检查 10 天内应命中");
assert.ok(firedIds.has("FOCUS_EXIT"), "重点退出 15 天内应命中");
assert.ok(!firedIds.has("AGE_BROKEN"), "出生日期合法时不应报 AGE_BROKEN");

console.log("P7 OK:", {
  people: out.people.length,
  alerts: alerts.length,
  joins: out.joins.map((x) => x.table + " " + x.matched + "/" + x.rows).join(" · "),
  coverage: cov.reduce((m, r) => (m[r.status] = (m[r.status] || 0) + 1, m), {})
});

console.log("RESULT: PASS");
