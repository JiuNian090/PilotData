// 读 data/work/dump.json → 调用共用规则引擎 → 写出 data/build/data.js
// 规则本身在 web/assets/engine.js，浏览器端用的是同一份代码。
const fs = require('fs');
const path = require('path');
const { computeEngine } = require(path.join(__dirname, '..', 'web', 'assets', 'engine.js'));

const dumpPath = path.join(__dirname, '..', 'data', 'work', 'dump.json');
const outPath = path.join(__dirname, '..', 'data', 'build', 'data.js');

if (!fs.existsSync(dumpPath)) {
  console.error('找不到 ' + dumpPath + '，请先跑 pull-cloud.ps1 + build-dump.js，或 -Local 模式跑 parse.js');
  process.exit(1);
}

const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
const out = computeEngine(dump.data);

fs.writeFileSync(outPath, 'window.DATA = ' + JSON.stringify(out) + ';', 'utf8');

console.log('people', out.people.length, 'alerts', out.alertsAll.length);
console.log(out.stageCount);
console.log('\n红色预警：');
out.alertsAll.filter(a => a.lv === 'red').slice(0, 20).forEach(a => console.log(`  ${a.who} ${a.grade} ${a.name} ${a.days}天`));
console.log('\n数据缺口：', JSON.stringify(out.gaps.map(g => g.name + ':' + g.miss + '/' + g.total)));
