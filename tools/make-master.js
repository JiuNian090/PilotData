// 生成《人员资质总表.xlsx》——以后长期维护的唯一主表
// 用法：node tools/make-master.js [dump.json 路径]
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'web', 'assets', 'engine.js'));

const SRC = process.argv[2] || path.join(ROOT, 'data', 'work', 'dump.json');
const dump = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const master = E.tablesToMaster(dump.data);
const HEAD = master[0];
const BODY = master.slice(1);

console.log('源文件:', path.relative(ROOT, SRC));
console.log('主表:', BODY.length, '人 ×', HEAD.length, '列');

/* ---------- 谁能改 / 怎么填 ---------- */
const MAIN = new Set(['姓名', '员工号', '技术等级', '所属班组']);
const GROUP = {
  '基本信息': ['姓名', '员工号', '所属班组', '技术等级', '最后修改人', '修改时间'],
  '年龄与英语': ['出生日期', '年龄', '英语等级', '英语到期日期'],
  '经历总量': ['总经历时间', '总起落'],
  '运行资质': ['RNP资质', '三类资质', '昆明机场', '大连机场', 'FBOP', 'ENEA', 'ESEA', 'RNEA', 'RSEA'],
  '阶段日期': ['A1生效日', 'A2生效日', 'B类生效日', 'C类生效日', '进入D类日', '进入E类日', 'A类机长聘任日', 'C类机长日'],
  'A1 建经历': ['航线25小时经历', '100小时已积累时间', '阶段累计起落', '跟班2个航段', '100小时到期日期'],
  '阶段积累': ['阶段累计小时', '报务培训', '一体化培训', '差起落数', '升级次数'],
  '左座 / 带飞': ['左座累计时间', '左座累计起落', '左座开始日', '左座模拟机通过日', '左座本场通过日',
    '左座检查类型', '左座检查日期', '左座检查结果', '机长答辩日期', '答辩情况'],
  'A 类转 C': ['二检通过日期', 'A类机长时间', 'A类机长起落', 'A转C评估日期', '检查结论', '机长情况备注'],
  '报检': ['是否满足检查需求', '首次满足报检条件日期', '申请检查日期', '等待检查天数', '报检检查日期', '带飞教员'],
  '升级通道': ['升级-总时间', '升级-总起落', '升级-已补充时间', '升级-已补充起落', '升级-还需补充时间',
    '升级-还需补充起落', '升级-最近检查日', '升级-不通过情况', '升级-模拟机', '升级-模拟机日期',
    '升级-本场训练', '升级-本场通过日', '升级-情况备注'],
  '教员': ['教员等级', '带飞对象1', '带飞对象2', '带飞对象3'],
  '月均起落': ['月均起落1', '月均起落2', '月均起落3']
};
const GROUP_OF = {};
for (const g in GROUP) GROUP[g].forEach(h => { GROUP_OF[h] = g; });

const WHY = {
  '姓名': '主键，必须与云档一致；改名会断历史',
  '员工号': '主键，必填；重复或空号在网页上会报「主档缺人」',
  '技术等级': '决定这个人落在哪条晋升链上（学员 / A1–E 副驾驶 / Z–F 机长 / 教员）',
  '所属班组': '按班组筛选统计',
  '最后修改人': '留痕，网页侧栏会显示',
  '修改时间': '留痕，用来算「距今多久没更新」',
  '出生日期': '算年龄，45 周岁是升级训练上限',
  '年龄': '公式失效过（125 / 5），以出生日期为准，这一列可以不填',
  '英语等级': 'ICAO 等级，4 级是升级训练准入',
  '英语到期日期': '三年一测，临期 / 逾期都进预警台',
  '总经历时间': 'A2 300h、B 600h、C 1500h 的门槛分子',
  '总起落': '同上，起落口径',
  'A1生效日': 'A1→A2 的 24 个月红线起点',
  'A2生效日': 'A2→B 的 24 个月法定红线、15 个月分部内控线',
  'B类生效日': 'B→C/D 的 18 个月分控线',
  'C类生效日': 'C→D 的 18 个月分控线',
  '进入D类日': 'D 类升级训练资格起算',
  '进入E类日': 'E 类左座 250h / 80 落 起算',
  'A类机长聘任日': 'A→C 转类的 210 天期限起点',
  'C类机长日': 'C 类机长在岗时长',
  '航线25小时经历': 'A1 建经历第一段',
  '100小时已积累时间': 'A1 建经历第二段，满 100h 才能报检',
  '阶段累计起落': '当前阶段的积累起落（A1 用总起落数，A2/B/C 用转类积累数）',
  '阶段累计小时': '当前阶段积累小时（现用于 600h / 1500h 门槛）',
  '跟班2个航段': 'A1 报检前置条件',
  '100小时到期日期': 'A1 建经历 120 天窗口的到期日',
  '报务培训': 'A2 报检前须完成',
  '一体化培训': 'A2/B/C 报检前须完成',
  '差起落数': 'D 类升级训练资格的起落缺口，≤0 视为满足',
  '升级次数': '累计升级次数，达 3 次转资深副驾驶',
  '左座累计时间': 'E 类左座 250h 门槛',
  '左座累计起落': 'E 类左座 80 落门槛',
  '左座开始日': '左座积累的起算日',
  '左座模拟机通过日': '左座三节点之一',
  '左座本场通过日': '左座三节点之一',
  '左座检查类型': '一检 / 二检',
  '左座检查日期': '左座检查的日期',
  '左座检查结果': '通过 / 未通过 / 还未检查',
  '机长答辩日期': '左座链条最后一关',
  '答辩情况': '答辩结论',
  '二检通过日期': 'A→C 210 天的起算日',
  'A类机长时间': 'A→C 的 10h 门槛分子',
  'A类机长起落': 'A→C 的起落门槛分子',
  'A转C评估日期': '转 C 类评估',
  '检查结论': '转类检查结论',
  '机长情况备注': '自由文本，会显示在详情页',
  '是否满足检查需求': '报检队列的开关',
  '首次满足报检条件日期': '报检排队起点',
  '申请检查日期': '已申请日期',
  '等待检查天数': '排队天数，超期会预警',
  '报检检查日期': '实际检查日期',
  '带飞教员': '报检时的带飞教员',
  '升级-总时间': '升级训练的总经历',
  '升级-总起落': '升级训练的总起落',
  '升级-已补充时间': '上一轮不通过后补的时间',
  '升级-已补充起落': '上一轮不通过后补的起落',
  '升级-还需补充时间': '还差多少小时才能再报检',
  '升级-还需补充起落': '还差多少起落才能再报检',
  '升级-最近检查日': '最近一次升级检查',
  '升级-不通过情况': '模拟机 / 本场 / 复训哪一项没过',
  '升级-模拟机': '模拟机结论',
  '升级-模拟机日期': '模拟机日期',
  '升级-本场训练': '本场结论',
  '升级-本场通过日': '本场通过日期',
  '升级-情况备注': '自由文本',
  '教员等级': 'A/B 类教员、L1/L2',
  '带飞对象1': '固定带飞对象（最多 3 人）',
  '带飞对象2': '固定带飞对象',
  '带飞对象3': '固定带飞对象',
  '月均起落1': '近期月度起落，用来估算「预计达标」日期',
  '月均起落2': '近期月度起落',
  '月均起落3': '近期月度起落'
};

/* ---------- 说明页 ---------- */
const NOTE = [
  ['项目', '说明'],
  ['这张表是什么', '今后唯一的人员资质主表。一人一行，网页直接读这张表算阶段、缺口和预警，不再维护十几张分表。'],
  ['怎么用', '改完另存为 .xlsx，在网页上点「换一份数据」把文件拖进去即可，数据不出本机。'],
  ['表头颜色', '蓝 = 主键（姓名 / 员工号 / 技术等级 / 班组），改名会断历史；灰 = 业务字段，直接改。'],
  ['列的顺序', '不要增删列，也不要改列名。新增字段要先在 tools 里改引擎，再重新生成这张表。'],
  ['行的顺序', '随便排。识别一个人靠「员工号」，员工号空着才退回用姓名。'],
  ['日期格式', '一律 2026-11-30。不要写「11月30日」，也不要留 Excel 序列号（46355 这种）。'],
  ['小时 / 起落', '纯数字，小时可带一位小数（1280.5），不要写单位。'],
  ['不知道怎么办', '留空，不要猜。空着网页会显示「待回填」并进数据体检，猜了反而算错。'],
  ['确实不涉及', '运行资质类填「不涉及」或「无」，不要留空。'],
  ['更新时机', '资质每次检查通过后一周内更新；基本信息半年一次。'],
  ['空白行', '完全空白的行会被忽略，可以留着当缓冲区。'],
  ['依据', '《飞行技术管理手册》CSN-FLT-02 R08-28：3.4.4 晋级与训练、3.4.4.3 起落与期限、3.4.4.8 机长等级、5.4 航线资格、6.7–6.9 聘任、6.14 资质监控。'],
  ['生成方式', 'node tools/make-master.js —— 从云端导出或上一版主表重新生成，保证列名和顺序固定。']
];

/* ---------- 字段字典 ---------- */
const DICT = [['字段', '分组', '谁能改', '用来算什么 / 怎么填']];
HEAD.forEach(h => {
  DICT.push([h, GROUP_OF[h] || '其他', MAIN.has(h) ? '主键（不能乱改）' : '管理员 / 本人', WHY[h] || '原表字段，按实际填写']);
});

/* ---------- XLSX 写入（无依赖的最小实现） ---------- */
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  const chunks = [], central = []; let off = 0;
  for (const f of files) {
    const nb = Buffer.from(f.name, 'utf8'), data = Buffer.from(f.data, 'utf8'), crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
    chunks.push(lh, nb, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28);
    ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(off, 42);
    central.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cb = Buffer.concat(central), eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cb.length, 12); eocd.writeUInt32LE(off, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(chunks), cb, eocd]);
}
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function col(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

function sheetXml(sh) {
  const widths = (sh.widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const rows = [sh.header].concat(sh.rows || []);
  const body = rows.map((r, ri) => {
    const cells = r.map((v, ci) => {
      const ref = col(ci) + (ri + 1);
      let st = ' s="4"';
      if (ri === 0 && sh.header) {
        const o = sh.owner ? sh.owner[ci] : 'main';
        st = o === 'main' ? ' s="1"' : o === 'admin' ? ' s="2"' : o === 'self' ? ' s="3"' : ' s="5"';
      }
      if (v === '' || v == null) return `<c r="${ref}"${st}/>`;
      const isNum = typeof v === 'number' || (/^-?\d+(\.\d+)?$/.test(String(v)) && String(v).length < 12 && !/^\d{4}-\d{2}-\d{2}$/.test(String(v)));
      if (isNum) return `<c r="${ref}"${st}><v>${v}</v></c>`;
      return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${ri + 1}"${ri === 0 && sh.header ? ' ht="26" customHeight="1"' : ''}>${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${body}</sheetData></worksheet>`;
}

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="10"/><name val="微软雅黑"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="微软雅黑"/></font>
<font><sz val="10"/><name val="微软雅黑"/></font></fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0B5CAB"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF6E8195"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F7A4A"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFB03A2E"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const widthOf = h => {
  const s = String(h);
  if (/时间|日期|备注|说明|对象|情况|结论|不通过|教员等级/.test(s)) return Math.max(14, Math.min(26, s.length * 2.4));
  if (/姓名/.test(s)) return 10;
  if (/员工号/.test(s)) return 9;
  if (/技术等级|所属班组/.test(s)) return 12;
  return Math.max(9, Math.min(18, s.length * 1.9 + 2));
};

const SHEETS = [
  { name: '说明', widths: [18, 96], header: NOTE[0], rows: NOTE.slice(1), owner: ['main', 'admin'] },
  { name: '人员资质总表', widths: HEAD.map(widthOf), header: HEAD, rows: BODY, owner: HEAD.map(h => MAIN.has(h) ? 'main' : 'admin') },
  { name: '字段字典', widths: [22, 14, 16, 60], header: DICT[0], rows: DICT.slice(1), owner: ['main', 'admin', 'admin', 'admin'] }
];

const files = [
  { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${SHEETS.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>` },
  { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>` },
  { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${SHEETS.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${SHEETS.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>` },
  { name: 'xl/styles.xml', data: styles },
  ...SHEETS.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) }))
];

const OUT = path.join(ROOT, 'data', 'raw', '人员资质总表.xlsx');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const buf = zipStore(files);
fs.writeFileSync(OUT, buf);
console.log('写入:', path.relative(ROOT, OUT), (buf.length / 1024).toFixed(1) + ' KB');
console.log('工作表:', SHEETS.map(s => s.name + '(' + s.rows.length + ')').join(' | '));
