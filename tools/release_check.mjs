/**
 * 发布物版本号：index.html 里每个静态资源的 ?v=、以及 sw.js 的 CACHE，
 * 都由文件内容算出来，不再手改。
 *
 *   node tools/release_check.mjs --write   # 按内容重写所有 ?v= 与 CACHE
 *   node tools/release_check.mjs --check   # 只检查（默认；回归/CI 用）
 *
 * 规则：
 *   - ?v= 取文件 sha1 前 8 位，内容不变则版本不变，内容一变版本自动变；
 *   - CACHE 取 sw.js 的 SHELL 清单里「路径 + 文件 sha1」的合并 sha1 前 8 位，
 *     任何外壳文件（含 index.html）变了，离线缓存名就换，旧缓存由 activate 清掉；
 *   - 只动 index.html 的 src/href 与 sw.js 的 const CACHE，其余不碰。
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const INDEX = path.join(WEB, "index.html");
const SW = path.join(WEB, "sw.js");

// 计算哈希前把 CRLF 归一成 LF：git 在 Windows 上会把文本文件检出成 CRLF，
// 不归一的话同一份提交在本机与干净 clone 会算出两个版本号。
const norm = (buf) => {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), "utf8");
  const out = [];
  for (let i = 0; i < b.length; i += 1) {
    if (b[i] === 13 && b[i + 1] === 10) continue;
    out.push(b[i]);
  }
  return Buffer.from(out);
};
const sha = (buf) => crypto.createHash("sha1").update(norm(buf)).digest("hex").slice(0, 8);
const h1 = (newVersion) => `?v=${newVersion}`;

function readIndex() {
  return fs.readFileSync(INDEX, "utf8");
}

function refsOf(html) {
  const out = [];
  const re = /(src|href)="(\.\/[^"?]+)(?:\?v=[^"]*)?"/g;
  let m;
  while ((m = re.exec(html))) out.push({ attr: m[1], url: m[2], match: m[0] });
  return out;
}

function diskOf(url) {
  return path.join(WEB, url.replace(/^\.\//, ""));
}

function shellCache() {
  const sw = fs.readFileSync(SW, "utf8");
  const shellBlock = sw.slice(sw.indexOf("const SHELL = ["), sw.indexOf("];", sw.indexOf("const SHELL = [")));
  const shell = [...shellBlock.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const parts = [];
  for (const u of shell) {
    const f = u === "./" ? path.join(WEB, "index.html") : diskOf(u);
    if (!fs.existsSync(f)) throw new Error("sw.js 的 SHELL 引用的文件不存在：" + u);
    parts.push(u + ":" + sha(fs.readFileSync(f)));
  }
  return { cache: "szc-ledger-" + sha(parts.join("\n")), shell };
}

function desired() {
  const html = readIndex();
  const rows = [];
  for (const r of refsOf(html)) {
    const f = diskOf(r.url);
    if (!fs.existsSync(f)) throw new Error("index.html 引用的文件不存在：" + r.url);
    rows.push({ ...r, hash: sha(fs.readFileSync(f)) });
  }
  return { rows, ...shellCache() };
}

function check() {
  const { rows, cache } = desired();
  const html = readIndex();
  const sw = fs.readFileSync(SW, "utf8");
  const curCache = (sw.match(/const CACHE = "([^"]+)"/) || [])[1] || "";
  const stale = [];
  for (const r of rows) {
    const re = new RegExp('(src|href)="' + r.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '\\?v=([^"]*)"');
    const m = html.match(re);
    const want = h1(r.hash);
    if (!m) stale.push({ url: r.url, cur: "(无)", want });
    else if ("?v=" + m[2] !== want) stale.push({ url: r.url, cur: m[2], want: r.hash });
  }
  if (curCache !== cache) stale.push({ url: "sw.js CACHE", cur: curCache, want: cache });
  if (!stale.length) {
    console.log("发布物版本号与文件内容一致（" + rows.length + " 个资源，CACHE " + cache + "）");
    console.log("RESULT: PASS");
    return 0;
  }
  console.log("有 " + stale.length + " 处版本号与内容不一致，跑 node tools/release_check.mjs --write");
  stale.slice(0, 12).forEach((s) => console.log("  " + s.url + "  " + s.cur + " → " + s.want));
  if (stale.length > 12) console.log("  …另有 " + (stale.length - 12) + " 处");
  console.log("RESULT: FAIL");
  return 1;
}

function write() {
  const { rows } = desired();
  let html = readIndex();
  const changed = [];
  for (const r of rows) {
    const re = new RegExp('((?:src|href)="' + r.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ')(?:\\?v=[^"]*)?"');
    const next = "$1" + h1(r.hash) + '"';
    const before = html;
    html = html.replace(re, next);
    if (html !== before) changed.push(r.url);
  }
  fs.writeFileSync(INDEX, html);
  // index.html 本身也在 SHELL 里，CACHE 必须按“写完版本号之后”的 index.html 再算
  const { cache } = shellCache();
  const sw = fs.readFileSync(SW, "utf8").replace(/const CACHE = "[^"]*"/, 'const CACHE = "' + cache + '"');
  fs.writeFileSync(SW, sw);
  console.log("已按内容重写 " + rows.length + " 个资源版本号（其中 " + changed.length + " 个有变化），CACHE " + cache);
  console.log("RESULT: PASS");
  return 0;
}

const mode = process.argv[2] || "--check";
let code;
try {
  code = mode === "--write" ? write() : check();
} catch (e) {
  console.error("发布检查失败：" + e.message);
  console.error("RESULT: FAIL");
  code = 2;
}
process.exit(code);
