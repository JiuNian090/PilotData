// 导入管线自测：用真实工作簿跑一遍，断言关键数字。 node tools/test_ingest.mjs
// 工作簿含人员数据、不入库；本机按 data/raw/ → data/ 顺序自动找台账工作簿（排除航班任务表），
// 都没有才打印 SKIP 并正常退出（脚本位置有误不再冒充 SKIP）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

globalThis.SZSchema = require(path.join(ROOT, 'web/assets/schema.js'));
const SZXlsx = require(path.join(ROOT, 'web/assets/xlsx.js'));
const Ingest = require(path.join(ROOT, 'web/assets/ingest.js'));
const Engine = require(path.join(ROOT, 'web/assets/engine.js'));

/* 数据源：优先参数指定的文件（.xlsx 或 .json 合成样本）；否则在 data/raw/、data/
   下自动找台账工作簿（排除航班任务表，取最大的一份）；都没有时看 SZ_FIXTURE（CI 用），
   再没有才 SKIP。 */
const argPath = process.argv[2];
const fixtureEnv = process.env.SZ_FIXTURE || "";
function findWorkbook() {
  const found = [];
  for (const dir of [path.join(ROOT, 'data/raw'), path.join(ROOT, 'data')]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (/\.xlsx$/i.test(f) && !/航班|任务表/.test(f)) found.push(path.join(dir, f));
    }
  }
  return found.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0] || null;
}
const xlsxPath = argPath || findWorkbook();
const srcPath = xlsxPath && fs.existsSync(xlsxPath)
  ? xlsxPath
  : (fixtureEnv ? (path.isAbsolute(fixtureEnv) ? fixtureEnv : path.join(ROOT, fixtureEnv)) : "");
if (!srcPath || !fs.existsSync(srcPath)) {
  console.log('SKIP 本机没有工作簿（含人员数据，不入库），跳过导入回归；CI 请设 SZ_FIXTURE');
  console.log('RESULT: SKIP');
  process.exit(0);
}
const isFixture = /\.json$/i.test(srcPath);

const t0 = Date.now();
let res, ms;
if (isFixture) {
  const fx = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
  const list = Object.entries(fx.tables || {}).map(([name, rows]) => ({ name, rows }));
  res = Ingest.run(list);
  ms = Date.now() - t0;
  console.log('数据源 合成样本', path.basename(srcPath), '（不含真实人员数据）');
} else {
  const buf = fs.readFileSync(srcPath);
  const file = {
    name: path.basename(srcPath),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  };
  const wb = await SZXlsx.readSheets(file);
  res = Ingest.run(wb.list);
  ms = Date.now() - t0;
}

const s = res.stats;
console.log('解析耗时', ms, 'ms');
console.log('工作表', s.sheetsIn, '已知', s.sheetsKnown, '空表', s.sheetsEmpty, '数据行', s.rowsOut, '人数', s.people);
console.log('问题', s.issues, JSON.stringify(s.byLevel), JSON.stringify(s.byCode));
console.log('--- 表清单 ---');
for (const sh of res.sheets) {
  console.log((sh.known ? ' ' : '?') + ' ' + sh.table.padEnd(16, '　') + ' 行 ' + String(sh.rowsOut).padStart(3) + ' 列 ' + String(sh.cols).padStart(2) + (sh.empty ? ' [空]' : ''));
}
console.log('--- 前 25 条问题 ---');
for (const i of res.issues.slice(0, 25)) console.log('[' + i.level + ']', i.code, '|', i.table, '|', i.where, '|', i.detail);

// 规则引擎
const data = Engine.computeEngine(res.tables);
console.log('--- 引擎 ---');
console.log('people', data.people.length, 'alerts', data.alertsAll.length, 'gaps', data.gaps.length, 'meta', JSON.stringify(data.meta));
const byStage = {};
for (const p of data.people) byStage[p.stage] = (byStage[p.stage] || 0) + 1;
console.log('阶段分布', JSON.stringify(byStage));

// 断言：真实工作簿查历史坑（序列号/DISPIMG/模板行/公式泄漏）；合成样本只查管线不炸、出人、无 error
const checks = isFixture ? [
  ['工作表 ≥ 3', s.sheetsIn >= 3],
  ['人数 ≥ 3', s.people >= 3],
  ['引擎出人', data.people.length >= 3],
  ['引擎出预警/缺口结构', Array.isArray(data.alertsAll) && Array.isArray(data.gaps)],
  ['无 error 级问题', s.byLevel.error === 0],
  ['问题都有 code', res.issues.every(i => !!i.code)]
] : [
  ['工作表 48 张', s.sheetsIn >= 47],
  ['人数 100~140', s.people >= 100 && s.people <= 140],
  ['空表 ≥ 5', s.sheetsEmpty >= 5],
  ['日期序列号已归集', res.issues.filter(i => i.code === 'serial').length >= 5],
  ['DISPIMG 有记录', s.byCode.dispimg >= 10],
  ['模板行有记录', s.byCode.template_row >= 1],
  ['#REF! 有记录', s.byCode.ref_error >= 1],
  ['公式泄漏有记录', s.byCode.formula_leak >= 1],
  ['引擎出人', data.people.length > 80],
  ['无 error 级问题', s.byLevel.error === 0]
];
let bad = 0;
for (const [name, ok] of checks) { if (!ok) bad++; console.log((ok ? '✓' : '✗') + ' ' + name); }
console.log(bad ? 'RESULT: FAIL ' + bad + ' 项' : 'RESULT: PASS');
process.exit(bad ? 1 : 0);
