/**
 * README「目录」段的唯一来源：从 git 跟踪的文件清单生成，不再手写。
 *
 *   node tools/readme_tree.mjs --write   # 按实际文件重写 README 里的目录块
 *   node tools/readme_tree.mjs --check   # 只检查是否与代码一致（CI/回归用）
 *
 * 说明文字放在 tools/tree.json 的 desc 里（按仓库相对路径索引）；
 * groups 把一组同类文件收成一行（如 tools/ego-*.mjs）；
 * collapse 里的目录只显示一行，不展开（docs/、data/ 有几百个文件）。
 * 新文件没有说明也能生成（留白），但会让 --check 在“该文件没登记”时不报错——
 * 因此 --check 只比对文本；新增重要文件时顺手往 tree.json 补一行说明即可。
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const README = path.join(ROOT, "README.md");
const CONF = path.join(ROOT, "tools/tree.json");
const START = "<!-- tree:start -->";
const END = "<!-- tree:end -->";

const conf = JSON.parse(fs.readFileSync(CONF, "utf8"));
const desc = conf.desc || {};
const groups = conf.groups || [];
const collapse = conf.collapse || [];

function tracked() {
  const raw = execSync("git -c core.quotepath=false ls-files", { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 24 });
  return raw.split(/\r?\n/).filter(Boolean).map((s) => s.replace(/\\/g, "/"));
}

function buildTree(files) {
  const root = { dirs: new Map(), files: new Map() };
  for (const p of files) {
    if (collapse.some((pre) => p.startsWith(pre))) continue;
    const parts = p.split("/");
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node.dirs.has(parts[i])) node.dirs.set(parts[i], { dirs: new Map(), files: new Map() });
      node = node.dirs.get(parts[i]);
    }
    node.files.set(parts[parts.length - 1], p);
  }
  return root;
}

const dlen = (s) => [...s].reduce((n, ch) => n + (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 2 : 1), 0);

function renderNode(node, prefix, depth) {
  const indent = "  ".repeat(depth);
  // 先收集本层子项（目录 + 文件/组），同层内统一对齐
  const kids = [];
  const dirs = [...node.dirs.keys()].sort((a, b) => a.localeCompare(b, "zh"));
  for (const d of dirs) {
    const p = prefix + d + "/";
    kids.push({ label: d + "/", path: p, desc: desc[p] || "", dir: true });
  }
  const names = [...node.files.keys()].sort((a, b) => a.localeCompare(b, "zh"));
  const used = new Set();
  for (const name of names) {
    if (used.has(name)) continue;
    const p = node.files.get(name);
    let matched = null;
    for (const g of groups) {
      const re = new RegExp("^" + g.match.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
      if (re.test(p)) { matched = g; break; }
    }
    if (matched) {
      const re = new RegExp("^" + matched.match.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
      names.filter((n) => re.test(node.files.get(n))).forEach((n) => used.add(n));
      kids.push({ label: matched.label, path: null, desc: matched.desc || "", dir: false });
    } else {
      kids.push({ label: name, path: p, desc: desc[p] || "", dir: false });
    }
  }
  kids.sort((a, b) => (b.dir ? 1 : 0) - (a.dir ? 1 : 0) || a.label.localeCompare(b.label, "zh"));

  const width = Math.max(...kids.map((k) => dlen(k.label)));
  const lines = [];
  for (const k of kids) {
    const pad = k.label + " ".repeat(width - dlen(k.label));
    lines.push(k.desc ? indent + pad + "  " + k.desc : (indent + pad).trimEnd());
    if (k.dir && !collapse.includes(k.path)) lines.push(...renderNode(node.dirs.get(k.label.slice(0, -1)), k.path, depth + 1));
  }
  return lines;
}

function render() {
  const body = renderNode(buildTree(tracked()), "", 0).join("\n");
  return START + "\n```\n" + body + "\n```\n" + END;
}

const mode = process.argv[2] || "--check";
const md = fs.readFileSync(README, "utf8").replace(/\r\n/g, "\n"); // 统一按 LF 比对，Windows 检出也不会误报
const a = md.indexOf(START);
const b = md.indexOf(END);
if (a < 0 || b < 0) {
  console.error("README 里找不到 " + START + " / " + END + " 标记");
  process.exit(2);
}
const current = md.slice(a, b + END.length);
const next = render();
if (mode === "--write") {
  fs.writeFileSync(README, md.slice(0, a) + next + md.slice(b + END.length), "utf8");
  const n = next.split("\n").length - 4;
  console.log("已重写 README 目录段：" + n + " 行");
  console.log("RESULT: PASS");
} else if (mode === "--check") {
  if (current === next) {
    console.log("目录段与代码一致");
    console.log("RESULT: PASS");
  } else {
    const cur = new Set(current.split("\n"));
    const nxt = new Set(next.split("\n"));
    const gone = [...cur].filter((l) => !nxt.has(l)).slice(0, 6);
    const added = [...nxt].filter((l) => !cur.has(l)).slice(0, 6);
    console.log("目录段已过期，跑 node tools/readme_tree.mjs --write");
    gone.forEach((l) => console.log("  - " + l.trim()));
    added.forEach((l) => console.log("  + " + l.trim()));
    console.log("RESULT: FAIL");
    process.exit(1);
  }
} else {
  console.error("用法：node tools/readme_tree.mjs --write | --check");
  process.exit(2);
}
