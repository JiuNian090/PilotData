// 用 data/raw/深圳飞行五分部.xlsx 重新生成 data/build/data.js（页面默认快照）
// 走与浏览器完全相同的 ingest → engine 管线，保证页面默认数字与 Excel 一致。
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const XLSX = require(path.join(ROOT, "web", "assets", "xlsx.js"));
const ING = require(path.join(ROOT, "web", "assets", "ingest.js"));
const ENG = require(path.join(ROOT, "web", "assets", "engine.js"));
const RAW = require(path.join(ROOT, "web", "assets", "raw.js"));
const SCHEMA = require(path.join(ROOT, "web", "assets", "schema.js"));

const src = process.argv[2] || path.join(ROOT, "data", "raw", "深圳飞行五分部.xlsx");
const out = path.join(ROOT, "data", "build", "data.js");
const dumpOut = path.join(ROOT, "data", "work", "dump.json");

/* 每张表只存“行数 + 每列非空计数”，让字段字典能覆盖全部 48 张表，又不把整表塞进 data.js */
function profileTables(tables) {
  const out = {};
  (SCHEMA.tables || []).forEach(function (t) {
    const rows = tables[t.name];
    if (!Array.isArray(rows) || !rows.length) return;
    const head = (rows[0] || []).map(function (x) { return String(x == null ? "" : x); });
    const body = rows.slice(1);
    const fields = head.map(function (h, i) {
      if (!h) return null;
      let filled = 0;
      body.forEach(function (r) {
        const v = r[i];
        if (v !== undefined && v !== null && String(v).trim() !== "") filled++;
      });
      return { name: h, filled: filled };
    }).filter(Boolean);
    out[t.name] = { rows: body.length, fields: fields };
  });
  return out;
}

(async () => {
  const buf = fs.readFileSync(src);
  const file = {
    name: path.basename(src),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
  };
  const sheets = await XLSX.readSheets(file);
  const res = ING.run(sheets.list, { file: path.basename(src) });
  const data = ENG.computeEngine(res.tables);
  data.raw = RAW.pick(res.tables);
  data.profile = profileTables(res.tables);
  /* 原始表一起发布：页面 boot 时用它按“今天”重算阶段/缺口/预警，
     否则 data.js 的 meta.today 会永远停在构建那天（数据截至也一起冻住）。约 +0.3MB。 */
  data.tables = res.tables;
  data.meta = data.meta || {};
  data.meta.asOf = data.meta.today;
  data.meta.builtAt = (function () {
    const d = new Date(), z = (x) => String(x).padStart(2, "0");
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + ":" + z(d.getMinutes());
  })();
  data.meta.source = path.relative(ROOT, src).replace(/\\/g, "/");

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, "window.DATA = " + JSON.stringify(data) + ";", "utf8");

  // dump.json 让 gen.js / test_rules.mjs 等本地工具复用同一份 ingest 结果
  fs.mkdirSync(path.dirname(dumpOut), { recursive: true });
  fs.writeFileSync(dumpOut, JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: path.relative(ROOT, src).replace(/\\/g, "/"),
    sheets: sheets.list.map((s) => ({ name: s.name })),
    data: res.tables,
  }), "utf8");

  console.log("source", path.relative(ROOT, src));
  console.log("raw", Object.keys(data.raw || {}).length, "tables");
  console.log("people", data.people.length, "alertsAll", data.alertsAll.length, "issues", res.issues.length);
  console.log("stage", JSON.stringify(data.stageCount));
  console.log("dump", path.relative(ROOT, dumpOut));
})();

