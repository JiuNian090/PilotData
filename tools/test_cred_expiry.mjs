/* P25 自测：网站按“生效日 + 周期 − 1 天”自动算到期日。
   资质表只填完成/生效日；证书类（体检/护照/ICAO4）仍填到期日。 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const Engine = require("../web/assets/engine.js");

const sheet = (headers, rows) => [headers].concat(rows || []);
const data = {
  "人员基础信息": sheet(
    ["员工号", "姓名", "技术等级", "英语等级", "英语到期日期"],
    [["300001", "自动算", "A1副驾驶", "4", "2026-01-01"]]
  ),
  "人员运行资质梳理表": sheet(
    ["姓名", "员工号", "复训", "应急训练", "换季学习", "体检合格证有效期", "ICAO4有效期"],
    [["自动算", "300001", "2026-01-15", "2026-01-31", "2026-08-31", "2027-06-30", "2027-05-01"]]
  )
};

const out = Engine.computeEngine(data);
const p = out.people.find((x) => x.id === "300001");
assert.ok(p, "person should exist");
const rec = p.credIndex.REC;
const emg = p.credIndex.EMERG;
const sea = p.credIndex.SEASON;
const med = p.credIndex.MED;
const en = p.credIndex.EN;

assert.equal(rec.from, "2026-01-15");
assert.equal(rec.expires, "2027-01-14", "12 个月应减 1 天");
assert.equal(rec.basis, "computed");
assert.equal(emg.expires, "2028-01-30", "24 个月应减 1 天");
assert.equal(sea.expires, "2027-02-27", "月末 +6 个月应截断后再减 1 天");
assert.equal(med.expires, "2027-06-30");
assert.equal(med.basis, "stated", "证书到期日应直接使用");
assert.equal(en.expires, "2027-05-01", "资质表 ICAO4有效期应优先于主档旧日期");
assert.equal(en.basis, "stated");

console.log("P25 OK:", {
  REC: { from: rec.from, expires: rec.expires, basis: rec.basis },
  EMERG: { expires: emg.expires },
  SEASON: { expires: sea.expires },
  MED: { expires: med.expires, basis: med.basis },
  EN: { expires: en.expires }
});

console.log("RESULT: PASS");
