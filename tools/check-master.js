// 校验：多表 → 主表 → 多表，算出的结果必须与直接用多表算的完全一致
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'web', 'assets', 'engine.js'));

const dump = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'work', 'dump.json'), 'utf8'));
const A = E.computeEngine(dump.data);

const master = E.tablesToMaster(dump.data);
console.log('主表:', (master.length - 1) + ' 人 × ' + master[0].length + ' 列');

const T = E.masterToTables(master);
console.log('拆回:', Object.keys(T).map(k => k + '(' + (T[k].length - 1) + ')').join(' '));

const B = E.computeEngine(T);

function strip(o) {
  const s = JSON.stringify(o);
  return JSON.parse(s);
}
function diff(pa, pb, label) {
  const out = [];
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    const a = JSON.stringify(pa[k]), b = JSON.stringify(pb[k]);
    if (a !== b) out.push(k + ': ' + (a || '').slice(0, 90) + '  ≠  ' + (b || '').slice(0, 90));
  }
  if (out.length) {
    console.log('\n【' + label + '】' + out.length + ' 处不同');
    out.slice(0, 12).forEach(x => console.log('  ' + x));
  }
  return out.length;
}

let bad = 0;
console.log('people A/B:', A.people.length, B.people.length);
const mapA = Object.fromEntries(A.people.map(p => [p.id + '|' + p.name, p]));
const mapB = Object.fromEntries(B.people.map(p => [p.id + '|' + p.name, p]));
bad += diff(mapA, mapB, 'people');

const sum = d => ({
  alerts: d.alertsAll.length,
  stages: JSON.stringify(d.stageCount),
  gaps: d.gaps.length,
});
console.log('\n汇总 A:', JSON.stringify(sum(A)));
console.log('汇总 B:', JSON.stringify(sum(B)));
console.log(bad === 0 ? '\n✔ 完全一致' : '\n✘ 有差异');
process.exit(bad === 0 ? 0 : 1);
