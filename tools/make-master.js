// 生成《人员资质总表.xlsx》——以后长期维护的唯一主表
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

/* ---------- 现有数据 ---------- */
const dump = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'work', 'dump.json'), 'utf8'));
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
const A1=table('A1副驾驶资质监控'), A2=table('A2副驾驶资质监控'),
      B=table('B类副驾驶监控'), C=table('C类副驾驶监控'),
      D=table('D类副驾驶'), E=table('E类副驾驶'), ZD=table('重点带飞名单');
function byId(a){ const m={}; a.forEach(r=>{ const id=String(r['员工号']||'').trim(); if(id) m[id]=r; }); return m; }
const MA1=byId(A1),MA2=byId(A2),MB=byId(B),MC=byId(C),MD=byId(D),ME=byId(E);

function d(v){
  if(v===null||v===undefined||v==='') return '';
  if(typeof v==='string' && /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(v)){
    const m=v.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  }
  const n=Number(v); if(!isFinite(n)||n<20000||n>80000) return '';
  const dt=new Date(Date.UTC(1899,11,30)+Math.round(n)*86400000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
}
const radioMap = {};
[A2,B].forEach(list=>list.forEach(r=>{
  const id=String(r['员工号']||'').trim(), v=String(r['国际报务资格']||'').trim();
  if(id&&v) radioMap[id] = (v==='有'||v==='具备')?'具备':(v==='无'?'无':v);
}));
const teacherLevel = {};
ZD.forEach(r=>{ const n=String(r['姓名']||'').trim(), l=String(r['教员等级']||'').trim(); if(n&&l&&!teacherLevel[n]) teacherLevel[n]=l; });

/* ---------- 计算视图（从 data.js 读现成的判定结果） ---------- */
let DATA = null;
try{
  const src = fs.readFileSync(path.join(ROOT, 'data', 'build', 'data.js'), 'utf8').replace(/^window\.DATA\s*=\s*/, '').replace(/;\s*$/, '');
  DATA = JSON.parse(src);
}catch(e){ console.error('读取 data.js 失败，系统视图留空', e.message); }

function sysRow(id,name){
  if(!DATA) return [id,name,'','','',''];
  const p = DATA.people.find(x=>String(x.id)===String(id) || x.name===name);
  if(!p) return [id,name,'','','',''];
  const alert = (p.alerts||[]).slice().sort((a,b)=>(a.days??99999)-(b.days??99999))[0];
  const build = p.build ? p.build.text : '';
  return [id, name, p.stageLabel||'', p.status? p.status.label:'', build,
          alert? (alert.name+' '+(alert.days==null?'':(alert.days<0?'逾期'+(-alert.days)+'天':'剩'+alert.days+'天'))) : '—'];
}

/* ---------- 主表列定义 ---------- */
// owner: main=主键 admin=管理员改 self=本人改
const COLS = [
  ['员工号','main',12],['姓名','main',10],['班组','admin',10],['技术等级','admin',14],['等级生效日','admin',12],
  ['出生日期','self',12],['联系电话','self',13],['ICAO等级','self',10],['英语到期日期','self',12],
  ['总经历时间(h)','self',12],['总起落(个)','self',10],['本机型经历(h)','self',12],['本机型起落(个)','self',12],
  ['本机型机长经历(h)','self',15],['本机型机长起落(个)','self',15],
  ['A1生效日','admin',12],['A2生效日','admin',12],['B类生效日','admin',12],['C类生效日','admin',12],
  ['进入D类日','admin',12],['进入E类日','admin',12],['巡航机长日','admin',12],['A类机长聘任日','admin',14],['C类机长日','admin',12],
  ['执照到期日','self',12],['体检合格证到期日','self',15],['熟练检查日期','self',12],
  ['机长年度航线检查','self',14],['应急生存训练日期','self',15],['危险品训练日期','self',15],
  ['近期经历(90天3起落)','self',16],
  ['运行情况','admin',12],['RNP资质','self',10],['三类资质','self',10],
  ['昆明机场','self',10],['大连机场','self',10],['国际报务资格','self',14],
  ['教员等级','admin',14],['教员聘任日期','admin',13],['聘期届满日','admin',12],['最近更新检查日','self',14]
];

const rows = base.map(r=>{
  const id = String(r['员工号']||'').trim();
  const name = String(r['姓名']).trim();
  return {
    id, name,
    unit: String(r['所属班组']||'').trim(),
    grade: String(r['技术等级']||'').trim(),
    birth: d(r['出生日期']),
    en: String(r['英语等级']||'').replace('ICAO','').trim(),
    enExp: d(r['英语到期日期']),
    totalH: String(r['总经历时间']||'').trim(),
    totalL: String(r['总起落']||'').trim(),
    a1: MA1[id]? d(MA1[id]['A1资质生效日期']) : d(r['A1日期']),
    a2: MA2[id]? d(MA2[id]['A2生效日期']) : d(r['A2日期']),
    b:  MB[id] ? d(MB[id]['B类生效日期'])  : d(r['B类日期']),
    c:  MC[id] ? d(MC[id]['C类生效日期'])  : d(r['C类日期']),
    dd: MD[id] ? d(MD[id]['进入D类时间'])  : d(r['D类日期']),
    ee: ME[id] ? d(ME[id]['进入E类时间'])  : '',
    tlevel: teacherLevel[name] || (/(A|B)类教员/.test(String(r['技术等级']||'')) ? String(r['技术等级']) : ''),
    run: String(r['运行情况']||'').trim(), rnp: String(r['RNP资质']||'').trim(),
    three: String(r['三类资质']||'').trim(), km: String(r['昆明机场']||'').trim(),
    dl: String(r['大连机场']||'').trim(), radio: radioMap[id]||''
  };
});

const mainRows = rows.map(p=>[
  p.id,p.name,p.unit,p.grade,'', p.birth,'',p.en,p.enExp, p.totalH,p.totalL,'','','','',
  p.a1,p.a2,p.b,p.c,p.dd,p.ee,'','','', '','','','','','', '', p.run,p.rnp,p.three,p.km,p.dl,p.radio, p.tlevel,'','',''
]);

const SYS = (DATA? DATA.people : []).map(p=>sysRow(p.id,p.name));

/* ---------- XLSX ---------- */
const CRC=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c;}return t;})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zipStore(files){
  const chunks=[],central=[];let off=0;
  for(const f of files){
    const nb=Buffer.from(f.name,'utf8'),data=Buffer.from(f.data,'utf8'),crc=crc32(data);
    const lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0x0800,6);lh.writeUInt16LE(0,8);lh.writeUInt16LE(0,10);lh.writeUInt16LE(0,12);
    lh.writeUInt32LE(crc,14);lh.writeUInt32LE(data.length,18);lh.writeUInt32LE(data.length,22);lh.writeUInt16LE(nb.length,26);lh.writeUInt16LE(0,28);
    chunks.push(lh,nb,data);
    const ch=Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(0x0800,8);
    ch.writeUInt16LE(0,10);ch.writeUInt16LE(0,12);ch.writeUInt16LE(0,14);ch.writeUInt32LE(crc,16);
    ch.writeUInt32LE(data.length,20);ch.writeUInt32LE(data.length,24);ch.writeUInt16LE(nb.length,28);
    ch.writeUInt16LE(0,30);ch.writeUInt16LE(0,32);ch.writeUInt16LE(0,34);ch.writeUInt16LE(0,36);ch.writeUInt32LE(0,38);ch.writeUInt32LE(off,42);
    central.push(ch,nb);off+=30+nb.length+data.length;
  }
  const cb=Buffer.concat(central),eocd=Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(0,4);eocd.writeUInt16LE(0,6);
  eocd.writeUInt16LE(files.length,8);eocd.writeUInt16LE(files.length,10);
  eocd.writeUInt32LE(cb.length,12);eocd.writeUInt32LE(off,16);eocd.writeUInt16LE(0,20);
  return Buffer.concat([Buffer.concat(chunks),cb,eocd]);
}
const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function col(i){let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}

/* 列样式：1 主键 2 管理员 3 本人 4 系统 */
function sheetXml(sheet){
  const widths=(sheet.widths||[]).map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  const rows=[]; if(sheet.header) rows.push(sheet.header);
  (sheet.rows||[]).forEach(r=>rows.push(r));
  const body=rows.map((r,ri)=>{
    const cells=r.map((v,ci)=>{
      const ref=col(ci)+(ri+1);
      let st=' s="4"';
      if(ri===0 && sheet.header){
        const o=sheet.owner? sheet.owner[ci] : 'main';
        st = o==='main'?' s="1"' : o==='admin'?' s="2"' : o==='self'?' s="3"' : ' s="5"';
      } else if(sheet.owner && sheet.owner[ci]==='sys'){ st=' s="6"'; }
      if(v===''||v==null) return `<c r="${ref}"${st}/>`;
      const isNum = typeof v==='number' || (/^-?\d+(\.\d+)?$/.test(String(v)) && String(v).length<12 && !/^\d{4}-\d{2}-\d{2}$/.test(String(v)));
      if(isNum) return `<c r="${ref}"${st}><v>${v}</v></c>`;
      return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${ri+1}"${ri===0&&sheet.header?' ht="24" customHeight="1"':''}>${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${body}</sheetData></worksheet>`;
}

const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
</cellXfs></styleSheet>`;

const SHEETS=[
  {name:'说明', widths:[16,92], rows:[
    ['项目','说明'],
    ['这张表是什么','今后唯一的人员资质主表。网页从这里取数，不再另外维护。'],
    ['表头颜色','蓝=主键（不许改）；灰=管理员维护；绿=本人维护；红=系统计算（只读）。'],
    ['本人怎么改','只改绿色列自己的那一行。灰色列发现不对，找管理员。'],
    ['日期格式','2026-11-30（年-月-日）。不要写「11月30日」，也不要留 Excel 日期序列号。'],
    ['小时/起落','纯数字，小时保留一位小数（1280.5），不带单位。'],
    ['不知道怎么办','留空，不要猜；确实不涉及的填「—」。'],
    ['更新时机','资质每次通过检查后一周内更新；基本信息半年一次。'],
    ['系统视图','另一张表里是脚本算出来的阶段、进度、预警，只读，不要手填。'],
    ['变更留痕','每次改完在「变更记录」里补一行，写清字段、旧值、新值。'],
    ['运行资质','RNP、三类、昆明、大连、国际报务按「具备/无」填；跑不了的写「无」，不要留空。']
  ]},
  {name:'人员资质总表', owner:COLS.map(c=>c[1]), widths:COLS.map(c=>c[2]),
   header:COLS.map(c=>c[0]), rows:mainRows},
  {name:'系统视图(只读)', owner:['sys','sys','sys','sys','sys','sys'], widths:[12,10,16,14,22,26],
   header:['员工号','姓名','当前阶段','状态','建经历判定','最近预警'], rows:SYS},
  {name:'变更记录', widths:[12,10,12,18,18,14,14,26],
   header:['日期','员工号','姓名','字段','旧值','新值','修改人','依据/备注'], rows:[]},
  {name:'字段字典', widths:[20,10,10,22,40,20],
   header:['字段','类型','谁能改','用来算什么','依据'],
   rows:[
    ['出生日期','日期','本人','45 周岁升级上限','3.4.4.5(2)a'],
    ['ICAO等级','4/5/6','本人','升级训练准入','3.4.9.2(13)'],
    ['英语到期日期','日期','本人','英语复测预警','3.4.9.2(9)'],
    ['总经历时间/总起落','数字','本人','A2/B/C 晋级门槛','3.4.4.3'],
    ['本机型机长经历/起落','数字','本人','C→D、D→E、E→F 门槛','3.4.4.8'],
    ['A1–C 类生效日','日期','管理员','24 个月红线、建经历窗口','3.4.4.3'],
    ['A类机长聘任日','日期','管理员','转 C 类 210 天期限起点','3.4.4.8(4)'],
    ['执照到期日','日期','本人','资质预警','7.1.1'],
    ['体检合格证到期日','日期','本人','资质预警','CCAR-67'],
    ['熟练检查日期','日期','本人','12 个月周期','3.4'],
    ['机长年度航线检查','日期','本人','12 个月周期','5.4.3.1'],
    ['应急生存/危险品','日期','本人','24 个月周期','CCAR-121.417/415'],
    ['近期经历(90天3起落)','是/否','本人','排班资格','CCAR-121.439'],
    ['教员等级/聘任日','文本/日期','管理员','教员资格链与聘期','6.9'],
    ['最近更新检查日','日期','本人','36 个月有效期','3.4.6']
   ]}
];

const files=[
  {name:'[Content_Types].xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${SHEETS.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>`},
  {name:'_rels/.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`},
  {name:'xl/workbook.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${SHEETS.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`},
  {name:'xl/_rels/workbook.xml.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${SHEETS.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}
<Relationship Id="rId${SHEETS.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`},
  {name:'xl/styles.xml',data:styles},
  ...SHEETS.map((s,i)=>({name:`xl/worksheets/sheet${i+1}.xml`,data:sheetXml(s)}))
];

const out=zipStore(files);
fs.writeFileSync(path.join(ROOT,'data','raw','人员资质总表.xlsx'),out);
console.log('生成 人员资质总表.xlsx', out.length,'bytes');
console.log('表:',SHEETS.map(s=>s.name+'('+(s.rows?s.rows.length:0)+')').join(' | '));
