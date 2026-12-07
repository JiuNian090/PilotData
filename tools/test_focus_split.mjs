// P21 结构验收：重点人员关注从“事件与队伍”拆到“人员”，且不在队伍事务重复。
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(".");
const app2 = fs.readFileSync(path.join(ROOT, "web/assets/app2.js"), "utf8");
const team = fs.readFileSync(path.join(ROOT, "web/assets/views/team.js"), "utf8");
const index = fs.readFileSync(path.join(ROOT, "web/index.html"), "utf8");

let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}

ck("NAV_HAS_FOCUS", /k:\s*"focus",\s*t:\s*"重点人员(?:关注)?"/.test(app2));
ck("NAV_FOCUS_IN_PEOPLE", /g:\s*"人员"[\s\S]*?k:\s*"focus"/.test(app2) && /g:\s*"人员"[\s\S]*?k:\s*"focus"[\s\S]*?g:\s*"晋升"/.test(app2));
ck("TITLE_HAS_FOCUS", /focus:\s*\["重点人员(?:关注)?"/.test(app2));
ck("VIEW_REGISTERED", /focus:\s*root\.SZFocus/.test(app2));
ck("TEAM_DESC_NO_FOCUS", !/重点人员\s*·\s*整改\s*·\s*工作任务/.test(app2));
ck("EXPORT_FOCUS", /root\.SZFocus\s*=\s*\{\s*render:\s*renderFocus\s*\}/.test(team));
ck("FOCUS_TAB_SEPARATE", /const FOCUS\s*=\s*\["重点人员管控"/.test(team));
ck("TEAM_TABS_NO_FOCUS", !/const TABS\s*=\s*\[[\s\S]*?重点人员管控/.test(team.slice(0, team.indexOf("const HIDE"))));
ck("INDEX_HAS_TEAM", /views\/team\.js\?v=/.test(index));
ck("AUDIT_PIN_BEFORE_NAV", /const pin = auditPin\(view\);[\s\S]*?const tree = navTree\(view\);/.test(app2));
ck("NO_NAV_SEARCH", !/navsearch/.test(app2) && !/navsearch/.test(fs.readFileSync(path.join(ROOT, "web/assets/v2.css"), "utf8")));

console.log(failed ? "RESULT FAIL" : "RESULT PASS");
if (failed) process.exitCode = 1;


