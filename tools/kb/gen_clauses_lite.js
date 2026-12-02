/* 条款轻量库：只把代码/目录引用到的条款正文抽出来，供预警抽屉展示。
   输出 web/assets/clauses-lite.js：window.SZClauseText = { "3.4.4.3": {t, tl, p} }
   用法：node tools/kb/gen_clauses_lite.js */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");

const kb = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/kb/clauses.json"), "utf8"));
const rules = require(path.join(ROOT, "web/assets/rules.js"));
const catalog = require(path.join(ROOT, "web/assets/rules-catalog.js"));

const want = new Set();
rules.RULES.forEach((r) => want.add(String(r.clause)));
catalog.rows.forEach((row) => {
  const head = String(row[0]).split(/[／/]/)[0].trim();
  if (head) want.add(head.replace(/\(\d+\)$/, ""));
});

const out = {};
kb.sections.forEach((s) => {
  (s.clauses || []).forEach((c) => {
    const id = String(c.id);
    if (!want.has(id)) return;
    out[id] = {
      t: String(c.text || "").replace(/\s+/g, " ").slice(0, 700),
      tl: String(c.title || ""),
      p: s.page || 0,
      s: String(s.id || ""),
      st: String(s.title || ""),
    };
  });
});

const js = "/* 自动生成：tools/kb/gen_clauses_lite.js，请勿手改 */\n" +
  "(function(root){root.SZClauseText=" + JSON.stringify(out) + ";" +
  "if(typeof module!=='undefined'&&module.exports)module.exports=root.SZClauseText;})" +
  "(typeof globalThis!=='undefined'?globalThis:this);\n";
fs.writeFileSync(path.join(ROOT, "web/assets/clauses-lite.js"), js);
const hit = Object.keys(out).length;
console.log("需要 " + want.size + " 条，命中 " + hit + " 条 → web/assets/clauses-lite.js " + (js.length / 1024).toFixed(0) + "KB");
const miss = [...want].filter((w) => !out[w]);
if (miss.length) console.log("未命中：" + miss.slice(0, 20).join("、"));
