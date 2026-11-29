// 生成《数据补录表.xlsx》——给全员填写的最小必填字段集
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const dumpPath = path.join(ROOT, 'data', 'work', 'dump.json');
const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));

/* ---------- 读现有人事数据 ---------- */
function table(name){
  const rows = dump.data[name] || [];
  const head = (rows[0] || []).map(x => (x || '').trim());
  const idx = {}; head.forEach((h,i)=>{ if(h && idx[h]===undefined) idx[h]=i; });
  const out = [];
  for(const r of rows.slice(1)){
    if(!r || !r.some(v=>v!=='' && v!==undefined)) continue;
    const o = {}; for(const k in idx) o[k] = r[idx[k]]===undefined?'':r[idx[k]];
    out.push(o);
  }
  return out;
}
const base = table('人员基础信息').filter(r=>r['姓名']);
const A1 = table('A1副驾驶资质监控'), A2 = table('A2副驾驶资质监控'),
      B  = table('B类副驾驶监控'),   C  = table('C类副驾驶监控'),
      D  = table('D类副驾驶'),       E  = table('E类副驾驶');
function byId(arr){ const m={}; arr.forEach(r=>{ const id=String(r['员工号']||'').trim(); if(id) m[id]=r; }); return m; }
const MA1=byId(A1), MA2=byId(A2), MB=byId(B), MC=byId(C), MD=byId(D), ME=byId(E);

function d(v){
  if(v===null||v===undefined||v==='') return '';
  if(typeof v==='string' && /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(v)){
    const m=v.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  }
  const n=Number(v);
  if(!isFinite(n)||n<20000||n>80000) return '';
  const dt=new Date(Date.UTC(1899,11,30)+Math.round(n)*86400000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
}

/* ---------- 组装各表 ---------- */
const people = base.map(r=>{
  const id = String(r['员工号']||'').trim();
  const grade = String(r['技术等级']||'').trim();
  return {
    id, name: String(r['姓名']).trim(), grade, unit: String(r['所属班组']||'').trim(),
    birth: d(r['出生日期']), en: String(r['英语等级']||'').replace('ICAO','').trim(), enExp: d(r['英语到期日期']),
    totalH: String(r['总经历时间']||'').trim(), totalL: String(r['总起落']||'').trim(),
    a1: MA1[id]? d(MA1[id]['A1资质生效日期']) : d(r['A1日期']),
    a2: MA2[id]? d(MA2[id]['A2生效日期']) : d(r['A2日期']),
    b:  MB[id] ? d(MB[id]['B类生效日期'])  : d(r['B类日期']),
    c:  MC[id] ? d(MC[id]['C类生效日期'])  : d(r['C类日期']),
    dd: MD[id] ? d(MD[id]['进入D类时间'])  : d(r['D类日期'])
  };
});

const SHEETS = [];

SHEETS.push({
  name:'填写说明',
  widths:[16,86],
  rows:[
    ['项目','说明'],
    ['用途','把台账里缺的字段一次性补齐；补完之后，网页上的阶段判定、建经历判定、到期预警才能算准。'],
    ['谁填','本人填自己的那一行；教员相关由本人或分部管理岗补。'],
    ['怎么填','只改空白格，已有内容不用动。不知道的留空，不要猜；确实不涉及的填「—」。'],
    ['日期格式','一律 2026-11-30 这种格式（年-月-日）。不要写「11月30日」或 Excel 序列号。'],
    ['小时格式','保留一位小数，如 1280.5；不要带单位「h」或「小时」。'],
    ['起落格式','整数，如 186。'],
    ['多久更新','基本信息半年一次；资质有效期每次通过检查后一周内更新。'],
    ['不要改','员工号、姓名、技术等级、班组这四列是主键，发现错了找分部管理员改，不要自己动。'],
    ['填完怎么办','保存并提交给分部；管理员汇总后跑一次 更新台账.ps1，网页自动刷新。']
  ]
});

SHEETS.push({
  name:'一_基本信息',
  widths:[12,10,14,10,14,8,14,12,10],
  header:['员工号','姓名','技术等级','班组','出生日期','英语等级','英语到期日期','总经历时间','总起落'],
  rows: people.map(p=>[p.id,p.name,p.grade,p.unit,p.birth,p.en,p.enExp,p.totalH,p.totalL])
});

SHEETS.push({
  name:'二_阶段生效日',
  widths:[12,10,14,14,14,14,14,14],
  header:['员工号','姓名','当前等级','A1生效日','A2生效日','B类生效日','C类生效日','进入D类日'],
  rows: people.map(p=>[p.id,p.name,p.grade,p.a1,p.a2,p.b,p.c,p.dd])
});

const capRows = people.filter(p=>/机长|教员/.test(p.grade));
SHEETS.push({
  name:'三_机长经历',
  widths:[12,10,14,18,18],
  header:['员工号','姓名','技术等级','本机型机长经历(小时)','本机型机长起落(个)'],
  rows: capRows.map(p=>[p.id,p.name,p.grade,'',''])
});

SHEETS.push({
  name:'四_资质有效期',
  widths:[12,10,14,14,14,14,14,14,14],
  header:['员工号','姓名','技术等级','执照到期日','体检合格证到期日','熟练检查日期','机长年度航线检查','应急生存训练日期','危险品训练日期'],
  rows: people.map(p=>[p.id,p.name,p.grade,'','','','','',''])
});

const ZD = table('重点带飞名单');
const teacherNames = new Set(ZD.map(r=>String(r['姓名']||'').trim()).filter(Boolean));
const teacherLevel = {};
ZD.forEach(r=>{
  const nm = String(r['姓名']||'').trim();
  const lv = String(r['教员等级']||'').trim();
  if(nm && lv && !teacherLevel[nm]) teacherLevel[nm] = lv;
});
const insRows = people.filter(p=>/教员/.test(p.grade) || teacherNames.has(p.name));
SHEETS.push({
  name:'五_教员',
  widths:[12,10,18,16,16,18],
  header:['员工号','姓名','教员等级(可改)','聘任日期','聘期届满日','最近一次更新检查日'],
  rows: insRows.map(p=>[p.id,p.name, teacherLevel[p.name] || (/(A|B)类教员/.test(p.grade)? p.grade : ''),'','',''])
});

SHEETS.push({
  name:'字段字典',
  widths:[20,10,8,22,44,20],
  header:['字段','类型','必填','谁能改','用来算什么','依据'],
  rows:[
    ['出生日期','日期','是','本人','45 周岁升级上限、退休边界','3.4.4.5(2)a'],
    ['英语等级','ICAO4/5/6','是','本人','升级训练准入','3.4.9.2(13)'],
    ['英语到期日期','日期','是','本人','英语复测预警','3.4.9.2(9)'],
    ['总经历时间','小时','是','本人','A2/B/C 晋级门槛','3.4.4.3'],
    ['总起落','个','是','本人','晋级门槛','3.4.4.3'],
    ['A1~C 类生效日','日期','是','管理员','24 个月红线、210 天转类、建经历窗口','3.4.4.3 / 3.4.4.8'],
    ['进入D类日','日期','否','管理员','升级训练排队','3.4.4.5'],
    ['本机型机长经历','小时','是(机长)','本人','C→D 500h、D→E 1000h','3.4.4.8'],
    ['本机型机长起落','个','是(机长)','本人','D→E 500 落、E→F 250 落','3.4.4.8(6)'],
    ['执照到期日','日期','是','本人','资质预警','7.1.1'],
    ['体检合格证到期日','日期','是','本人','资质预警','CCAR-67'],
    ['熟练检查日期','日期','是','本人','12 个月周期预警','3.4'],
    ['机长年度航线检查','日期','是(机长)','本人','12 个月周期预警','5.4.3.1'],
    ['应急生存训练日期','日期','是','本人','24 个月周期预警','CCAR-121.417'],
    ['危险品训练日期','日期','是','本人','24 个月周期预警','CCAR-121.415'],
    ['聘任日期','日期','是(教员)','管理员','聘期 3 年','6.9.6'],
    ['教员等级','文本','是(教员)','管理员','资格链','6.9'],
    ['最近更新检查日','日期','是(教员)','本人','36 个月有效期','3.4.6']
  ]
});

/* ---------- 极简 XLSX 写入 ---------- */
const CRC_TABLE = (()=>{ const t=new Int32Array(256);
  for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c = c&1 ? 0xEDB88320 ^ (c>>>1) : c>>>1; t[n]=c; } return t; })();
function crc32(buf){ let c=0xFFFFFFFF; for(let i=0;i<buf.length;i++) c = CRC_TABLE[(c^buf[i])&0xFF] ^ (c>>>8); return (c^0xFFFFFFFF)>>>0; }
function zipStore(files){
  const chunks=[], central=[]; let offset=0;
  for(const f of files){
    const nameBuf=Buffer.from(f.name,'utf8'), data=Buffer.from(f.data,'utf8');
    const crc=crc32(data);
    const lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0); lh.writeUInt16LE(20,4); lh.writeUInt16LE(0x0800,6);
    lh.writeUInt16LE(0,8); lh.writeUInt16LE(0,10); lh.writeUInt16LE(0,12);
    lh.writeUInt32LE(crc,14); lh.writeUInt32LE(data.length,18); lh.writeUInt32LE(data.length,22);
    lh.writeUInt16LE(nameBuf.length,26); lh.writeUInt16LE(0,28);
    chunks.push(lh,nameBuf,data);
    const ch=Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50,0); ch.writeUInt16LE(20,4); ch.writeUInt16LE(20,6);
    ch.writeUInt16LE(0x0800,8); ch.writeUInt16LE(0,10); ch.writeUInt16LE(0,12); ch.writeUInt16LE(0,14);
    ch.writeUInt32LE(crc,16); ch.writeUInt32LE(data.length,20); ch.writeUInt32LE(data.length,24);
    ch.writeUInt16LE(nameBuf.length,28); ch.writeUInt16LE(0,30); ch.writeUInt16LE(0,32);
    ch.writeUInt16LE(0,34); ch.writeUInt16LE(0,36); ch.writeUInt32LE(0,38); ch.writeUInt32LE(offset,42);
    central.push(ch,nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralBuf=Buffer.concat(central);
  const eocd=Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(0,4); eocd.writeUInt16LE(0,6);
  eocd.writeUInt16LE(files.length,8); eocd.writeUInt16LE(files.length,10);
  eocd.writeUInt32LE(centralBuf.length,12); eocd.writeUInt32LE(offset,16); eocd.writeUInt16LE(0,20);
  return Buffer.concat([Buffer.concat(chunks), centralBuf, eocd]);
}
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function col(i){ let s=''; i++; while(i>0){ const m=(i-1)%26; s=String.fromCharCode(65+m)+s; i=Math.floor((i-1)/26); } return s; }

function sheetXml(sheet){
  const rows = [];
  if(sheet.header) rows.push(sheet.header);
  (sheet.rows||[]).forEach(r=>rows.push(r));
  const cols = (sheet.widths||[]).map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  const body = rows.map((r,ri)=>{
    const cells = r.map((v,ci)=>{
      const ref = col(ci)+(ri+1);
      const style = ri===0 && sheet.header ? ' s="1"' : ' s="2"';
      if(v==='' || v==null) return `<c r="${ref}"${style}/>`;
      const isNum = typeof v==='number' || (/^-?\d+(\.\d+)?$/.test(String(v)) && String(v).length<12);
      if(isNum) return `<c r="${ref}"${style}><v>${v}</v></c>`;
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${ri+1}"${ri===0&&sheet.header?' ht="22" customHeight="1"':''}>${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="10"/><name val="微软雅黑"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="微软雅黑"/></font>
<font><sz val="10"/><name val="微软雅黑"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF005BAA"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs></styleSheet>`;

const sheetFiles = SHEETS.map((s,i)=>({
  name:`xl/worksheets/sheet${i+1}.xml`, data:sheetXml(s)
}));
const workbookSheets = SHEETS.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('');
const workbookRels = SHEETS.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('');

const files = [
  {name:'[Content_Types].xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${SHEETS.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>`},
  {name:'_rels/.rels', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`},
  {name:'xl/workbook.xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${workbookSheets}</sheets></workbook>`},
  {name:'xl/_rels/workbook.xml.rels', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${workbookRels}
<Relationship Id="rId${SHEETS.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`},
  {name:'xl/styles.xml', data:styles},
  ...sheetFiles
];

const out = zipStore(files);
fs.writeFileSync(path.join(ROOT, 'data', 'raw', '数据补录表.xlsx'), out);
console.log('生成：数据补录表.xlsx', out.length, 'bytes');
console.log('表：', SHEETS.map(s=>s.name+'('+((s.rows||[]).length)+')').join(' | '));
