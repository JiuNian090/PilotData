/**
 * 仓库边界回归：哪些该入库、哪些必须留在本机，别让一次改动悄悄反转。
 *
 * 覆盖：
 *   1. AGENTS.md 与 .agents/rules/01~05 已在版本库里（审计：规则说“入库”，实际 0 个跟踪）
 *   2. data/**、*.xlsx、.tmp/、.dsh/、.agents/skills/ 仍被忽略（数据与本机技能不外泄）
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}
function git(args) {
  return spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

/* 1. 规则文件必须被跟踪 */
const tracked = git(["ls-files", "--", "AGENTS.md", ".agents/rules"]).stdout.trim().split(/\r?\n/).filter(Boolean);
const wanted = ["AGENTS.md", ".agents/rules/01-ui-design.md", ".agents/rules/02-code-structure.md",
  ".agents/rules/03-workflow-verify.md", ".agents/rules/04-temp-files.md", ".agents/rules/05-skills.md"];
wanted.forEach((f) => ok(tracked.includes(f), "已入库：" + f));
ok(fs.existsSync(path.join(ROOT, "AGENTS.md")), "AGENTS.md 在磁盘上（入口文件）");

/* 2. 本机与数据仍必须被忽略 */
const mustIgnore = ["data/raw/x.xlsx", "data/build/data.js", "foo.xlsx", ".tmp/shot.png", ".dsh/skills/a.md", ".agents/skills/x/SKILL.md"];
mustIgnore.forEach((p) => {
  const r = git(["check-ignore", "-q", "--no-index", "--", p]);
  ok(r.status === 0, "仍被忽略：" + p);
});

/* 3. 规则文件本身不能被忽略 */
["AGENTS.md", ".agents/rules/01-ui-design.md"].forEach((p) => {
  const r = git(["check-ignore", "-q", "--", p]);
  ok(r.status === 1, "不被忽略：" + p);
});

console.log("");
console.log(fail === 0 ? "RESULT: PASS" : "RESULT: FAIL " + fail + " 项");
process.exit(fail === 0 ? 0 : 1);
