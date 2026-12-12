/**
 * 默认入口回归：打开链接先过门禁，登录后落在「审班提示 · 需提示」。
 *
 *   node tools/test_default_entry.mjs
 *
 * 覆盖：
 *   1. 门禁登录成功只跳 `/?entry=cloud`（或 `/?entry=local`），不带 hash
 *   2. 冷启动（无 hash）默认 `#/audit`，并置 `__coldEntry`
 *   3. 审班页冷启动筛选强制回「需提示」，不吃上次停在「全部/待处理」的记忆
 *   4. 带 hash 打开（书签/刷新）仍尊重上次筛选
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

/* 1. 门禁：登录成功 303 到 /?entry=cloud|local，不带 hash */
const gate = read("worker/gate.js");
ok(/redirectWithCookie\("\/\?entry=cloud"/.test(gate), "云端登录成功跳 /?entry=cloud，不带 hash");
ok(/redirectWithCookie\("\/\?entry=local"/.test(gate), "本机登录成功跳 /?entry=local，不带 hash");

/* 2. 冷启动默认审班 + 标记 */
const app2 = read("web/assets/app2.js");
const mount = app2.slice(app2.indexOf("function mountShell"));
ok(/if \(!location\.hash\)/.test(mount), "mountShell 只在没有 hash 时改地址");
const coldBlock = mount.slice(mount.indexOf("if (!location.hash)"), mount.indexOf("history.replaceState"));
ok(/root\.__coldEntry = true;/.test(coldBlock), "冷启动置 __coldEntry");
ok(/mountShell\("#\/audit"\)/.test(app2), "启动/仅审班模式默认落 #/audit");

/* 3. 审班页冷启动筛选 */
const audit = read("web/assets/views/audit.js");
ok(/const cold = !!\(root\.__coldEntry\);/.test(audit), "审班页读取冷启动标记");
ok(/root\.__coldEntry = false;/.test(audit), "标记只吃一次，之后按记忆走");
ok(/page\.__filter = cold \? "note" : \(saved\.f \|\| "note"\)/.test(audit), "冷启动强制需提示，否则用上次筛选");
ok(/page\.__cat = cold \? "" : \(saved\.cat \|\| ""\)/.test(audit), "冷启动也清掉旧的分类筛选");

console.log(fail ? "RESULT: FAIL " + fail + " 项" : "RESULT: PASS");
process.exit(fail ? 1 : 0);
