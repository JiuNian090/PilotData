// 新建一次审计的批次骨架：docs/audit/<日期>/sections.json，并登记到 audit-log.json。
// 用法：node tools/audit_init.mjs [--date 2026-12-06] [--name "全面审计"]
"use strict";

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT = path.join(ROOT, "docs", "audit");
const TPL = path.join(AUDIT, "templates", "sections.json");
const LOG = path.join(AUDIT, "audit-log.json");

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function gitHead() {
  try {
    return execSync("git rev-parse --short=7 HEAD", { cwd: ROOT, encoding: "utf8" }).trim() || null;
  } catch (e) {
    return null;
  }
}

function main() {
  const date = arg("date", today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.error("日期要 YYYY-MM-DD：" + date);
    process.exit(2);
  }
  const name = arg("name", "审计");

  let id = date;
  let n = 1;
  while (fs.existsSync(path.join(AUDIT, id))) {
    n += 1;
    id = date + "-" + n;
  }

  const tpl = JSON.parse(fs.readFileSync(TPL, "utf8"));
  const sections = tpl.sections.map((s) => ({
    key: s.key,
    title: s.title,
    focus: s.focus,
    checks: s.checks.slice(),
    findings: [],
  }));

  const dir = path.join(AUDIT, id);
  fs.mkdirSync(dir, { recursive: true });
  const batch = { id: id, name: name, date: date, gitHead: gitHead() };
  fs.writeFileSync(
    path.join(dir, "sections.json"),
    JSON.stringify({ version: "1.0", batch: batch, sections: sections }, null, 2) + "\n"
  );

  const log = JSON.parse(fs.readFileSync(LOG, "utf8"));
  log.batches.push({ id: id, name: name, date: date, gitHead: batch.gitHead, status: "open", closedAt: null });
  fs.writeFileSync(LOG, JSON.stringify(log, null, 2) + "\n");

  console.log("已建审计批次 " + id + "（" + name + "，" + sections.length + " 个章节），HEAD " + (batch.gitHead || "无"));
  console.log("下一步：按章节查问题，findings 按 docs/audit/templates/finding.json 填；证据放同目录。");
  console.log("RESULT: PASS");
}

main();
