// P24 训练大纲知识库验收：页/章完整、可按页检索、训练节点可引用。
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const KB = require("../web/assets/training-kb.js");
require("../web/assets/training-lite.js");
const TU = require("../web/assets/training-util.js");

let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}

ck("KB_META", KB && KB.meta && KB.meta.code === "CSN-FLT-01-02", KB && KB.meta);
ck("KB_PAGES", Array.isArray(KB.pages) && KB.pages.length >= 480, KB.pages && KB.pages.length);
ck("KB_CHAPTERS", Array.isArray(KB.chapters) && KB.chapters.length >= 39, KB.chapters && KB.chapters.length);
ck("KB_PAGE_UNIQUE", new Set(KB.pages.map((p) => p.p)).size === KB.pages.length);

const hit = TU.search("危险品");
ck("SEARCH_DG", hit.length > 0, hit.slice(0, 2).map((x) => x.page));
ck("SEARCH_PAGE", hit.every((x) => x.page >= 1 && x.page <= 480));

const rec = TU.search("复训", { ch: 13, limit: 10 });
ck("SEARCH_CH", rec.length > 0 && rec.every((x) => String(x.ch) === "13"), rec.slice(0, 2).map((x) => x.page));

[
  ["TO-2.6.2.1", 36], ["TO-8.5.1.5", 127], ["TO-13.6.1", 181],
  ["TO-15.6.4", 206], ["TO-24.7.1.1", 302], ["TO-40.7", 444], ["TO-43.8", 473]
].forEach(([k, p]) => {
  const r = TU.trainingOf(k);
  ck("NODE_" + k, r.kind === "text" && r.page === p && r.text.length > 10, r.kind + ":" + r.page);
});

const bad = TU.trainingOf("TO-NOPE");
ck("NODE_MISSING", bad.kind === "none");

console.log(failed ? "RESULT FAIL" : "RESULT PASS");
if (failed) process.exitCode = 1;
