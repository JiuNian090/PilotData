/**
 * 全量回归入口：一条命令跑完仓库里的门禁与信息性自测。
 *
 *   node tools/regress.mjs
 *
 * 末行固定输出 `PASS n/n` 或 `FAIL k/n`，失败会列出是哪条、末行是什么。
 * 门禁类要求末行含 PASS 字样且退出码为 0；信息类只看退出码（它们输出的是统计）。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* pass: 末行必须像 PASS；passskip: 末行 PASS 或 SKIP；info: 只要求退出码 0 */
const SUITE = [
  ["测试：密码门与路由", "tools/gate_test.mjs", "pass"],
  ["测试：台账接口", "tools/test_ledger_api.mjs", "pass"],
  ["测试：云端刷新", "tools/test_boot_cloud.mjs", "pass"],
  ["测试：快照重算", "tools/test_boot_rebase.mjs", "pass"],
  ["测试：启动自检", "tools/test_boot_selfcheck.mjs", "pass"],
  ["测试：SW 外壳", "tools/test_sw_shell.mjs", "pass"],
  ["测试：退出清缓存", "tools/test_logout.mjs", "pass"],
  ["测试：三路对拍", "tools/test_parity.mjs", "passskip"],
  ["测试：缓存脱敏", "tools/test_cache_sensitive.mjs", "pass"],
  ["测试：审班条款", "tools/test_audit_rules.mjs", "pass"],
  ["测试：规则条款覆盖", "tools/test_clauses.mjs", "pass"],
  ["测试：规则覆盖", "tools/test_rule_coverage.mjs", "pass"],
  ["测试：重点拆分", "tools/test_focus_split.mjs", "pass"],
  ["测试：训练大纲", "tools/test_training.mjs", "pass"],
  ["测试：训练知识库", "tools/test_training_kb.mjs", "pass"],
  ["测试：仓库边界", "tools/test_gitignore.mjs", "pass"],
  ["门禁：发布物与知识库", "tools/kb/sync_check.js", "pass"],
  ["门禁：README 目录", "tools/readme_tree.mjs", "pass"],
  ["门禁：发布物版本号", "tools/release_check.mjs", "pass"],
  ["门禁：审计归档", "tools/test_audit_archive.mjs", "pass"],
  ["门禁：规则引擎", "tools/test_rules.mjs", "passskip"],
  ["门禁：导入链路", "tools/test_ingest.mjs", "passskip"],
  ["信息：周期与课程", "tools/test_cycle.mjs", "info"],
  ["信息：生命周期", "tools/test_lifecycle.mjs", "info"],
  ["信息：P7 资质与事件", "tools/test_p7.mjs", "info"],
  ["信息：无资质不预警", "tools/test_no_qual.mjs", "info"],
  ["信息：资质到期", "tools/test_cred_expiry.mjs", "info"],
  ["信息：P12 数据层", "tools/test_p12.mjs", "info"],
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
    kind === "info" ? true :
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
