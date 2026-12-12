/**
 * 全量回归入口：一条命令跑完仓库里的门禁与自测。
 *
 *   node tools/regress.mjs
 *
 * 末行固定输出 `PASS n/n` 或 `FAIL k/n`，失败会列出是哪条、末行是什么。
 * 每条都要求末行含 PASS 字样且退出码为 0；passskip 允许 SKIP（缺工作簿/快照时）。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* pass: 末行必须像 PASS；passskip: 末行 PASS 或 SKIP（缺数据时） */
const SUITE = [
  ["测试：密码门与路由", "tools/gate_test.mjs", "pass"],
  ["测试：台账接口", "tools/test_ledger_api.mjs", "pass"],
  ["测试：云端刷新", "tools/test_boot_cloud.mjs", "pass"],
  ["测试：快照重算", "tools/test_boot_rebase.mjs", "pass"],
  ["测试：启动自检", "tools/test_boot_selfcheck.mjs", "pass"],
  ["测试：默认入口", "tools/test_default_entry.mjs", "pass"],
  ["测试：SW 外壳", "tools/test_sw_shell.mjs", "pass"],
  ["测试：发群提醒卡片", "tools/test_share_card.mjs", "pass"],
  ["测试：退出清缓存", "tools/test_logout.mjs", "pass"],
  ["测试：三路对拍", "tools/test_parity.mjs", "passskip"],
  ["测试：缓存脱敏", "tools/test_cache_sensitive.mjs", "pass"],
  ["测试：审班条款", "tools/test_audit_rules.mjs", "pass"],
  ["测试：规则条款覆盖", "tools/test_clauses.mjs", "pass"],
  ["测试：规则覆盖", "tools/test_rule_coverage.mjs", "pass"],
  ["测试：重点拆分", "tools/test_focus_split.mjs", "pass"],
  ["测试：重点人员名单解析", "tools/test_focus_parse.mjs", "pass"],
  ["测试：名单与审班联动", "tools/test_audit_roster.mjs", "pass"],
  ["测试：训练大纲", "tools/test_training.mjs", "pass"],
  ["测试：训练知识库", "tools/test_training_kb.mjs", "pass"],
  ["测试：仓库边界", "tools/test_gitignore.mjs", "pass"],
  ["门禁：发布物与知识库", "tools/kb/sync_check.js", "pass"],
  ["门禁：README 目录", "tools/readme_tree.mjs", "pass"],
  ["门禁：发布物版本号", "tools/release_check.mjs", "pass"],
  ["门禁：审计归档", "tools/test_audit_archive.mjs", "pass"],
  ["门禁：文档数字", "tools/test_docs.mjs", "pass"],
  ["门禁：ego 登记", "tools/test_ego_registry.mjs", "pass"],
  ["门禁：raw 列选取", "tools/test_raw_cols.mjs", "pass"],
  ["门禁：规则引擎", "tools/test_rules.mjs", "passskip"],
  ["门禁：导入链路", "tools/test_ingest.mjs", "passskip"],
  ["测试：周期与课程", "tools/test_cycle.mjs", "pass"],
  ["测试：生命周期", "tools/test_lifecycle.mjs", "pass"],
  ["测试：P7 资质与事件", "tools/test_p7.mjs", "pass"],
  ["测试：无资质不预警", "tools/test_no_qual.mjs", "pass"],
  ["测试：资质到期", "tools/test_cred_expiry.mjs", "pass"],
  ["测试：P12 数据层", "tools/test_p12.mjs", "pass"],
];

const results = [];
for (const [label, rel, kind] of SUITE) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) {
    results.push({ label, rel, ok: false, why: "文件不存在", tail: "" });
    continue;
  }
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [file], { cwd: ROOT, encoding: "utf8", timeout: 180000 });
  const ms = Date.now() - t0;
  const out = (r.stdout || "").trim().split(/\r?\n/).filter(Boolean);
  const tail = out.length ? out[out.length - 1] : "";
  const codeOk = r.status === 0;
  const passOk =
    kind === "passskip" ? /PASS|SKIP|全部通过/.test(tail) :
    /PASS|全部通过/.test(tail);
  const ok = codeOk && passOk;
  results.push({ label, rel, ok, why: ok ? "" : `exit ${r.status}${passOk ? "" : " / 末行无 PASS"}`, tail, ms });
  console.log((ok ? "  ✓ " : "  ✗ ") + label + "  (" + ms + "ms)" + (ok ? "" : "  → " + tail));
}

const bad = results.filter((r) => !r.ok);
console.log("");
console.log(bad.length ? "FAIL " + bad.length + "/" + results.length : "PASS " + results.length + "/" + results.length);
process.exit(bad.length ? 1 : 0);
