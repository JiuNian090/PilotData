// 校验审计归档：骨架、字段、批次总账三方对得上。
// 用法：node tools/test_audit_archive.mjs
"use strict";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT = path.join(ROOT, "docs", "audit");
const TPL = path.join(AUDIT, "templates", "sections.json");
const FIND = path.join(AUDIT, "templates", "finding.json");
const LOG = path.join(AUDIT, "audit-log.json");
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHA = /^[0-9a-f]{7,40}$/;

let n = 0;
const bad = [];
function ok(cond, label, extra) {
  n += 1;
  if (cond) {
    console.log("  ✓ " + label);
  } else {
    console.log("  ✗ " + label + (extra ? "：" + extra : ""));
    bad.push(label);
  }
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function main() {
  const tpl = readJson(TPL);
  const keys = tpl.sections.map((s) => s.key);
  ok(keys.length === 6, "审计章节骨架 6 个（实得 " + keys.length + "）");
  ok(new Set(keys).size === keys.length, "章节 key 不重复");
  ok(keys.join(",") === "security,correctness,architecture,data,delivery,maintainability", "章节 key 与约定一致", keys.join(","));

  const spec = readJson(FIND);
  const levels = spec.level.enum.join(",");
  const statuses = spec.status.enum.join(",");
  ok(levels === "red,orange,yellow,gray", "问题等级枚举与 finding.json 一致");
  ok(statuses === "open,fixed,accepted,false_positive", "问题状态枚举与 finding.json 一致");

  const log = readJson(LOG);
  ok(Array.isArray(log.batches), "audit-log.json 有 batches 数组");
  ok(Array.isArray(log.closed), "audit-log.json 有 closed 数组");
  const ids = new Set();
  (log.batches || []).forEach((b) => {
    if (ids.has(b.id)) bad.push("批次 id 重复：" + b.id);
    ids.add(b.id);
  });
  ok(bad.length === 0, "批次 id 不重复");

  const dirs = fs
    .readdirSync(AUDIT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "templates")
    .map((d) => d.name);
  ok(dirs.length >= 1, "至少有一次已归档的审计批次（实得 " + dirs.length + "）");

  const logged = new Set((log.batches || []).map((b) => b.id));
  dirs.forEach((id) => {
    const errs = [];
    const dir = path.join(AUDIT, id);
    const doc = readJson(path.join(dir, "sections.json"));
    if (!doc.batch || doc.batch.id !== id) errs.push("batch.id 与目录名不一致");
    if (!DATE.test(doc.batch.date || "")) errs.push("batch.date 不是 YYYY-MM-DD");
    if (!ids.has(id)) errs.push("audit-log.json 里没有登记这个批次");
    if (!Array.isArray(doc.sections) || doc.sections.length !== 6) errs.push("sections 不是 6 个");
    const gotKeys = (doc.sections || []).map((s) => s.key).join(",");
    if (gotKeys !== keys.join(",")) errs.push("章节 key 与骨架不一致");
    const seen = new Set();
    (doc.sections || []).forEach((s) => {
      (s.findings || []).forEach((f) => {
        const tag = s.key + "/" + (f.id || "?");
        if (!/^F\d{3,}$/.test(f.id || "")) errs.push(tag + " id 不是 F001 形式");
        if (seen.has(f.id)) errs.push(tag + " id 重复");
        seen.add(f.id);
        if (f.section && f.section !== s.key) errs.push(tag + " section 与所在章节不一致");
        if (!levels.split(",").includes(f.level)) errs.push(tag + " level 不在枚举里");
        if (!statuses.split(",").includes(f.status)) errs.push(tag + " status 不在枚举里");
        if (!f.title || f.title.trim().length < 4) errs.push(tag + " 缺 title");
        if (!f.detail || f.detail.trim().length < 10) errs.push(tag + " 缺 detail");
        if (!Array.isArray(f.evidence) || !f.evidence.length) errs.push(tag + " 缺 evidence");
        if (!DATE.test(f.date || "")) errs.push(tag + " date 不是 YYYY-MM-DD");
        if (f.status === "fixed" && !SHA.test(f.fixedIn || "")) errs.push(tag + " fixed 缺 fixedIn");
        if (f.status === "fixed" && !DATE.test(f.fixedAt || "")) errs.push(tag + " fixed 缺 fixedAt");
        if ((f.status === "accepted" || f.status === "false_positive") && !(f.note || "").trim()) {
          errs.push(tag + " " + f.status + " 缺 note");
        }
      });
    });
    ok(errs.length === 0, "批次 " + id + " 字段与总账一致", errs.slice(0, 5).join("；"));
    if (!logged.has(id)) bad.push("目录 " + id + " 未登记");
  });

  (log.batches || []).forEach((b) => {
    ok(!b.status || ["open", "closed"].includes(b.status), "批次 " + b.id + " 状态合法");
    if (b.status === "closed") {
      ok((log.closed || []).some((c) => (c.batch || c.id) === b.id), "批次 " + b.id + " 已关闭且有 closed 记录");
    }
  });
  (log.closed || []).forEach((c) => {
    const bid = c.batch || c.id;
    ok(DATE.test(c.at || ""), "closed 记录有日期（" + bid + "）");
    const b = (log.batches || []).find((x) => x.id === bid);
    ok(!!b, "closed 记录对应已登记批次（" + bid + "）");
    if (b) ok(b.status === "closed", "批次 " + bid + " 的总账状态是 closed");
    ok(Number.isInteger(c.findings) && Number.isInteger(c.open), "closed 记录带 findings/open 计数（" + bid + "）");
  });

  console.log("");
  if (bad.length) {
    console.log("RESULT: FAIL " + bad.length + " 项");
    process.exit(1);
  }
  console.log("审计归档字段完整、批次与总账对得上");
  console.log("RESULT: PASS");
}

main();
