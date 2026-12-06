/* P12 标准化数据层单测：实体摊平、查询、统计，不依赖浏览器/源表。 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const DB = require("../web/assets/db.js");

const people = [
  {
    id: "100001", name: "张三", unit: "一中队", stage: "CP_A2",
    cred: [
      { k: "MED", label: "体检", expires: "2026-12-10", days: 5, state: "valid", confidence: "high", source: "资质表", clause: "3.1.13.1" },
      { k: "REC", label: "复训", expires: null, days: null, state: "missing", confidence: "none", source: "", clause: "3.4.13.1" }
    ],
    events: [{ type: "check", label: "检查", date: "2026-11-01", title: "航前检查", detail: "ok", source: "检查计划" }],
    exp: { lastFlight: "2026-05-01", daysSinceFlight: 218, route180: null, monthly10hMet: null },
    risk: { focusLevel: "高" },
    plan: { status: "risk", stage: "CP_A2" }
  },
  { id: "100002", name: "李四", unit: "二中队", stage: "CAP_C", cred: [], events: [], exp: { route180: true } }
];

const d = DB.build({ people });
assert.equal(d.stats.people, 2);
assert.equal(d.credentials.length, 2);
assert.equal(d.stats.credentialPeople, 1);
assert.equal(d.stats.cred.missing, 1);
assert.equal(d.stats.cred.d30, 1);
assert.equal(d.stats.events, 1);
assert.equal(d.events[0].personId, "100001");
assert.equal(d.stats.flights, 2);
assert.equal(d.stats.exp.route180, 1, "只统计机长的 180 天");
assert.equal(d.person("100001").name, "张三");
assert.equal(d.creds({ type: "MED" }).length, 1);
assert.equal(d.credsOf("100001").length, 2);
assert.equal(d.eventsBy({ type: "check" }).length, 1);
assert.equal(d.flightOf("100002").route180, true);
assert.equal(d.planOf("100001").status, "risk");
assert.equal(d.plansBy({ status: "risk" }).length, 1);
assert.equal(d.gaps().d30, 1);

console.log("P12 DB OK", d.stats);

console.log("RESULT: PASS");
