// 用 data/深圳飞行五分部.xlsx 重新生成 data/build/data.js（页面默认快照）
// 走与浏览器完全相同的 ingest → engine 管线，保证页面默认数字与 Excel 一致。
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const XLSX = require(path.join(ROOT, "web", "assets", "xlsx.js"));
const ING = require(path.join(ROOT, "web", "assets", "ingest.js"));
const ENG = require(path.join(ROOT, "web", "assets", "engine.js"));
const RAW = require(path.join(ROOT, "web", "assets", "raw.js"));

const src = path.join(ROOT, "data", "深圳飞行五分部.xlsx");
const out = path.join(ROOT, "data", "build", "data.js");

(async () => {
  const buf = fs.readFileSync(src);
  const file = {
    name: "深圳飞行五分部.xlsx",
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
  };
  const sheets = await XLSX.readSheets(file);
  const res = ING.run(sheets.list, { file: "深圳飞行五分部.xlsx" });
  const data = ENG.computeEngine(res.tables);
  data.raw = RAW.pick(res.tables);
  data.meta = data.meta || {};
  data.meta.builtAt = new Date().toISOString().slice(0, 16).replace("T", " ");
  data.meta.source = "data/深圳飞行五分部.xlsx";
  fs.writeFileSync(out, "window.DATA = " + JSON.stringify(data) + ";", "utf8");
  console.log("raw", Object.keys(data.raw || {}).length, "tables");
  console.log("people", data.people.length, "alertsAll", data.alertsAll.length, "issues", res.issues.length);
  console.log("stage", JSON.stringify(data.stageCount));
})();

