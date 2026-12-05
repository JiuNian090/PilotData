import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../web/assets/clauses-lite.js");
const R = require("../web/assets/rules.js");
const U = require("../web/assets/clause-util.js");

const rules = R.RULES || [];
let fail = 0;
function ok(cond, msg) {
  if (!cond) { console.error("FAIL", msg); fail++; }
}

for (const r of rules) {
  const st = U.statusOf(r.clause);
  ok(st.kind !== "missing", r.id + " clause " + r.clause + " missing and not declared external");
  const m = U.manualOf(r.clause, r.topic);
  if (st.kind === "text") {
    ok(m.kind === "text" && !!m.text, r.id + " manual text missing");
    const ex = U.excerpt(r.clause, r.topic);
    ok(!!ex, r.id + " excerpt empty");
    ok(String(ex).length <= 320, r.id + " excerpt too long: " + String(ex).length);
    ok(!/(?:^|[。；;])\s*\d{1,2}\.\d{1,2}(?:\.\d{1,2}){1,4}\s*[\u4e00-\u9fa5A-Za-z]/.test(String(ex).slice(1)), r.id + " excerpt contains next clause: " + ex);
  } else {
    ok(m.kind === "none", r.id + " non-manual clause must not produce manual text");
  }
}

const checks = [
  ["EMERG", "24"],
  ["RECURRENT", "12"],
  ["PROF_CHECK", "6"],
  ["LDG_90D", "90"],
  ["CAP_YEAR", "12"],
  ["TRI_EXP", "36"],
  ["MED", "体检"]
];
for (const [id, word] of checks) {
  const r = rules.find(r => r.id === id);
  ok(!!r, id + " rule missing");
  if (!r) continue;
  const ex = U.excerpt(r.clause, r.topic) || "";
  ok(ex.includes(word), id + " excerpt missing keyword " + word + " => " + ex);
}
const emerg = U.excerpt("3.4.10", "应急生存训练（24 个月）") || "";
ok(!emerg.includes("3.4.11"), "EMERG excerpt still contains 3.4.11");
ok(emerg.includes("24"), "EMERG excerpt lost 24-month requirement");

console.log(JSON.stringify({
  rules: rules.length,
  clauses: [...new Set(rules.map(r => r.clause))].length,
  external: rules.filter(r => U.statusOf(r.clause).kind === "external").map(r => r.id),
  sample: {
    emerg: emerg
  }
}, null, 2));
console.log(fail ? "RESULT FAIL " + fail : "RESULT PASS");
process.exit(fail ? 1 : 0);
