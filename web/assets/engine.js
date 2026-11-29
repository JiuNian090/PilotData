/* 规则引擎：把多张工作表算成看板要的 people / alertsAll / gaps / meta。
   同一份代码供 Node（tools/gen.js）和浏览器（web/assets/engine.js）共用：
   Node 端 require 本文件，浏览器端把它当普通脚本加载，挂到 window.SZEngine。
   输入 data = { 表名: [[表头...],[...]] }，与 data/work/dump.json 的 data 同构。 */
(function (root) {
"use strict";

function computeEngine(data) {

/* ---------- 基础工具 ---------- */
function table(name){
  const rows=data[name]||[];
  const head=(rows[0]||[]).map(x=>(x||'').trim());
  const idx={}; head.forEach((h,i)=>{ if(h && idx[h]===undefined) idx[h]=i; });
  const out=[];
  for(const r of rows.slice(1)){
    if(!r || !r.some(v=>v!=='' && v!==undefined)) continue;
    const o={}; for(const k in idx) o[k]=r[idx[k]]===undefined?'':r[idx[k]];
    out.push(o);
  }
  return out;
}
const SERIAL_EPOCH = Date.UTC(1899,11,30);
function toDate(v){
  if(v===null||v===undefined||v==='') return null;
  if(typeof v==='string' && /\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(v)){
    const m=v.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  }
  const n=Number(v);
  if(!isFinite(n) || n<20000 || n>80000) return null;
  const ms=SERIAL_EPOCH + Math.round(n)*86400000;
  const dt=new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
}
function num(v){
  if(v===null||v===undefined||v==='') return null;
  if(typeof v==='number') return v;
  const s=String(v).trim();
  if(/^\d+:\d+$/.test(s)){ const [h,m]=s.split(':').map(Number); return Math.round((h+m/60)*10)/10; }
  const n=parseFloat(s.replace(/[^\d.\-]/g,''));
  return isFinite(n)?n:null;
}
const TODAY=new Date(); TODAY.setHours(0,0,0,0);
function daysTo(dateStr){ if(!dateStr) return null; const t=new Date(dateStr+'T00:00:00'); return Math.round((t-TODAY)/86400000); }
function addMonthStr(dateStr,m){
  if(!dateStr) return null;
  const d=new Date(dateStr+'T00:00:00'); const day=d.getDate();
  d.setMonth(d.getMonth()+m); if(d.getDate()<day) d.setDate(0);
  return d.toISOString().slice(0,10);
}
function toDateTime(v){
  if(v===null||v===undefined||v==='') return null;
  if(typeof v==='string'){
    const m=v.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if(m){ const z=x=>String(x).padStart(2,'0');
      return m[1]+'-'+z(m[2])+'-'+z(m[3])+' '+(m[4]?z(m[4])+':'+m[5]:'00:00'); }
  }
  const n=Number(v);
  if(isFinite(n) && n>20000){
    const days=Math.floor(n), mins=Math.round((n-days)*1440);
    const dt=new Date(Date.UTC(1899,11,30)+days*86400000);
    const z=x=>String(x).padStart(2,'0');
    return dt.getUTCFullYear()+'-'+z(dt.getUTCMonth()+1)+'-'+z(dt.getUTCDate())+' '+z(Math.floor(mins/60))+':'+z(mins%60);
  }
  return null;
}
function fmtToday(){ return TODAY.toISOString().slice(0,10); }
function addDays(dateStr,n){ if(!dateStr) return null; const d=new Date(dateStr+'T00:00:00'); return new Date(d.getTime()+n*86400000).toISOString().slice(0,10); }
function ageFrom(birth, ref){ if(!birth) return null; const b=new Date(birth+'T00:00:00'); const r=ref?new Date(ref+'T00:00:00'):TODAY;
  let a=r.getFullYear()-b.getFullYear(); const md=(r.getMonth()-b.getMonth())||(r.getDate()-b.getDate()); if(md<0)a--; return a; }

/* ---------- 等级映射 ---------- */
const STAGE_MAP = [
  {re:/学员/, key:'STU', label:'学员', kind:'STU', order:0},
  {re:/A1类副驾驶/, key:'CP_A1', label:'A1 类副驾驶', kind:'FO', order:1},
  {re:/A2类副驾驶/, key:'CP_A2', label:'A2 类副驾驶', kind:'FO', order:2},
  {re:/^B类副驾驶/, key:'CP_B', label:'B 类副驾驶', kind:'FO', order:3},
  {re:/^C类副驾驶/, key:'CP_C', label:'C 类副驾驶', kind:'FO', order:4},
  {re:/^D类副驾驶/, key:'CP_D', label:'D 类副驾驶', kind:'FO', order:5},
  {re:/^E类副驾驶/, key:'CP_E', label:'E 类副驾驶', kind:'FO', order:6},
  {re:/Z类机长/, key:'CAP_Z', label:'巡航机长（Z）', kind:'CAP', order:7},
  {re:/^A类机长/, key:'CAP_A', label:'A 类机长', kind:'CAP', order:8},
  {re:/^C类机长/, key:'CAP_C', label:'C 类机长', kind:'CAP', order:9},
  {re:/^D类机长/, key:'CAP_D', label:'D 类机长', kind:'CAP', order:10},
  {re:/^E类机长/, key:'CAP_E', label:'E 类机长', kind:'CAP', order:11},
  {re:/^F类机长/, key:'CAP_F', label:'F 类机长（高阶）', kind:'CAP', order:12},
  {re:/教员/, key:'INS', label:'教员', kind:'INS', order:13}
];
function stageOf(g){
  for(const s of STAGE_MAP) if(s.re.test(g)) return s;
  return {key:'UNK', label:g||'未填', kind:'UNK', order:99};
}
const NEXT = {
  STU:'A1 类副驾驶（初始训练后）',
  CP_A1:'A2 类副驾驶（自动晋级）',
  CP_A2:'B 类副驾驶（晋级检查）',
  CP_B:'C 类副驾驶（晋级检查）',
  CP_C:'D 类副驾驶（晋级检查）',
  CP_D:'E 类副驾驶（升级训练）',
  CP_E:'巡航机长（Z）',
  CAP_Z:'A 类机长（首聘聘任）',
  CAP_A:'C 类机长',
  CAP_C:'D 类机长',
  CAP_D:'E 类机长',
  CAP_E:'F 类机长 / 教员',
  CAP_F:'教员通道',
  INS:'—'
};

/* ---------- 读表 ---------- */
const base = table('人员基础信息').filter(r=>r['姓名']);
const A1M  = table('A1副驾驶资质监控');
const A2M  = table('A2副驾驶资质监控');
const BM   = table('B类副驾驶监控');
const CM   = table('C类副驾驶监控');
const A2C  = table('机长A转C');
const LZ   = table('左座人员监控');
const NJ   = table('拟升级人员监控');
const D2   = table('D类副驾驶');
const E2   = table('E类副驾驶');
const A1c  = table('A1类副驾驶');
const A2c  = table('A2类副驾驶');
const Bc   = table('B类副驾驶');
const Cc   = table('C类副驾驶');
const ZJ   = table('深圳基地总经历') || table('基地总经历');   // 云端表名可改，两个名字都认

function byId(arr){ const m=new Map(); arr.forEach(r=>{ const id=String(r['员工号']||'').trim(); if(id) m.set(id,r); }); return m; }
// C 类表的列名在云端有两个写法（转C/D积累起落数 / 转D积累起落数），都认
const cdLdg = r => r ? ((r['转C/D积累起落数']!==undefined && r['转C/D积累起落数']!=='') ? r['转C/D积累起落数'] : r['转D积累起落数']) : undefined;
const M = {
  A1:byId(A1M), A2:byId(A2M), B:byId(BM), C:byId(CM),
  A2C:byId(A2C), LZ:byId(LZ), NJ:byId(NJ), D:byId(D2), E:byId(E2),
  A1c:byId(A1c), A2c:byId(A2c), Bc:byId(Bc), Cc:byId(Cc), ZJ:byId(ZJ)
};

/* ---------- 组装 ---------- */
const people=[];
const dupCheck=new Map();
for(const r of base){
  const id=String(r['员工号']||'').trim();
  const gradeRaw=String(r['技术等级']||'').trim();
  if(!gradeRaw) continue;
  if(id && dupCheck.has(id)){ dupCheck.get(id).duplicate=true; }
  const st=stageOf(gradeRaw);
  const birth=toDate(r['出生日期']);
  const ageRaw=String(r['年龄']||'').trim();
  // 年龄只从出生日期算；表内年龄列有 60 人为公式失效值 125，不可用
  const age = birth ? ageFrom(birth) : null;
  const ageEst = false;
  const ageBroken = !birth && ageRaw !== '' && !(Number(ageRaw) > 15 && Number(ageRaw) < 70);
  const enLevel=String(r['英语等级']||'').replace('ICAO','').trim();
  const modBy = String(r['填表人']||r['修改人']||r['最后修改人']||'').trim();
  const modAt = toDateTime(r['填表时间']||r['修改时间']||r['更新时间']||'');
  const enExp=toDate(r['英语到期日期']);

  // 阶段生效日
  let stageSince=null, sinceSrc='';
  const pick=(obj,k)=>{ const v=obj?toDate(obj[k]):null; return v; };
  if(st.key==='CP_A1'){ stageSince=pick(M.A1.get(id),'A1资质生效日期')||toDate(r['A1日期']); sinceSrc='A1 生效日'; }
  if(st.key==='CP_A2'){ stageSince=pick(M.A2.get(id),'A2生效日期')||pick(M.A2c.get(id),'进入A2时间')||toDate(r['A2日期']); sinceSrc='A2 生效日'; }
  if(st.key==='CP_B'){ stageSince=pick(M.B.get(id),'B类生效日期')||pick(M.Bc.get(id),'进入B类时间')||toDate(r['B类日期']); sinceSrc='B 类生效日'; }
  if(st.key==='CP_C'){ stageSince=pick(M.C.get(id),'C类生效日期')||pick(M.Cc.get(id),'进入C类时间')||toDate(r['C类日期']); sinceSrc='C 类生效日'; }
  if(st.key==='CP_D'){ stageSince=pick(M.D.get(id),'进入D类时间')||toDate(r['D类日期']); sinceSrc='进入 D 类'; }
  if(st.key==='CP_E'){ stageSince=pick(M.E.get(id),'进入E类时间'); sinceSrc='进入 E 类'; }
  if(st.key==='CAP_A'){ stageSince=pick(M.A2C.get(id),'A类机长聘任日期')||toDate(r['A类机长日期']); sinceSrc='A 类聘任'; }
  if(st.key==='CAP_C'){ stageSince=toDate(r['C类机长日期']); sinceSrc='C 类机长'; }

  // 阶段数据
  const a1=M.A1.get(id), a2=M.A2.get(id), b=M.B.get(id), c=M.C.get(id),
        d=M.D.get(id), e=M.E.get(id), lz=M.LZ.get(id), nj=M.NJ.get(id), a2c=M.A2C.get(id), zj=M.ZJ.get(id);

  const p={ id, name:String(r['姓名']).trim(), gradeRaw, stage:st.key, stageLabel:st.label, kind:st.kind,
    order:st.order, unit:String(r['所属班组']||'').trim(), birth, age, ageEst, ageBroken,
    modifiedBy:modBy, modifiedAt:modAt,
    staleDays: modAt ? -daysTo(modAt.slice(0,10)) : null,
    enLevel, enExp, enLeft:daysTo(enExp), stageSince, sinceSrc,
    totalH: num(r['总经历时间']) ?? (zj?num(zj['总经历数时间']):null),
    totalLdg: num(r['总起落']) ?? (zj?num(zj['总起落数']):null),
    quals:{ rnp:r['RNP资质'], c3:r['三类资质'], km:r['昆明机场'], dl:r['大连机场'], fbop:r['FBOP'],
            enea:r['ENEA'], esea:r['ESEA'], rnea:r['RNEA'], rsea:r['RSEA'] },
    items:[], status:null, alerts:[], notes:[] };

  const item=(name,cur,need,unit,met,note)=>({name,cur,need,unit,met,note:note||''});
  const MISS='待回填';

  /* A1 */
  if(st.key==='CP_A1'){
    const h25=num(a1&&a1['航线25小时经历']);
    const h100=num(a1&&a1['100小时已积累时间']);
    const lg=num(a1&&a1['总起落数']);
    const seg=String((a1&&a1['跟班2个航段'])||'');
    p.items.push(item('航线运行经历 ≥25h', h25, 25, 'h', h25===null?null:h25>=25));
    p.items.push(item('100 小时航线经历', h100, 100, 'h', h100===null?null:h100>=100));
    p.items.push(item('跟班 2 个航段', seg||null, null, '', seg?seg==='完成':null));
    p.items.push(item('本阶段起落（A2 需 4 个）', lg, 4, '个', lg===null?null:lg>=4));
    const due100 = a1? toDate(a1['100小时到期日期']) : null;
    if(due100 && h100!==null && h100<100 && daysTo(due100)>-400){
      p.redline={name:'100 小时建经历期限', date:due100, days:daysTo(due100), text:'本场合格后 120 天内应建立 100 小时航线经历（3.4.4.3(3)）' };
    }
  }
  /* A2 */
  if(st.key==='CP_A2'){
    const lg=num(a2&&a2['转B积累起落数']);
    const hTot=num(a2&&a2['总经历时间']);
    const wx=String((a2&&a2['是否完成报务培训'])||'');
    const yt=String((a2&&a2['是否完成一体化培训'])||'');
    p.items.push(item('转 B 类积累起落（需 30）', lg, 30, '个', lg===null?null:lg>=30));
    p.items.push(item('本机型经历（需 300h，表中为总经历）', hTot, 300, 'h', hTot===null?null:hTot>=300, '需本阶段小时，总经历仅作参考'));
    p.items.push(item('报务培训', wx, null, '', wx?wx==='是':null));
    p.items.push(item('一体化培训', yt, null, '', yt?yt==='是':null));
  }
  /* B/C */
  if(st.key==='CP_B'||st.key==='CP_C'){
    const src = st.key==='CP_B'? b : c;
    const need = st.key==='CP_B'? 100 : 200;
    const lg=num(cdLdg(src));
    const hTot=num(src&&src['总经历时间']);
    const yt=String((src&&src['是否完成一体化培训'])||'');
    p.items.push(item(`转 ${st.key==='CP_B'?'C':'D'} 积累起落（需 ${need}）`, lg, need, '个', lg===null?null:lg>=need));
    p.items.push(item('本机型经历（表中为总经历）', hTot, st.key==='CP_B'?600:1500, 'h', hTot===null?null:hTot>=(st.key==='CP_B'?600:1500), '需本阶段小时'));
    p.items.push(item('一体化培训', yt, null, '', yt?yt==='是':null));
  }
  /* D */
  if(st.key==='CP_D'){
    const diff=num(d&&d['差起落数']);
    const up=num(d&&d['升级次数']);
    p.items.push(item('升级训练资格：起落缺口', diff, 0, '个', diff===null?null:diff<=0, '表中「差起落数」，≤0 为满足'));
    p.items.push(item('累计升级次数', up, 3, '次', up===null?null:up<3, '达 3 次转资深副驾驶'));
  }
  /* E */
  if(st.key==='CP_E'){
    const lh=num(e&&e['左坐累计时间']), ll=num(e&&e['左坐累计起落']);
    p.items.push(item('左座累计时间（250h）', lh, 250, 'h', lh===null?null:lh>=250));
    p.items.push(item('左座累计起落（80 个）', ll, 80, '个', ll===null?null:ll>=80));
  }
  /* 左座（CAP_Z / 建经历阶段） */
  if(lz){
    const lh=num(lz['左座累计时间']), ll=num(lz['左座累计起落']);
    if(lh!==null||ll!==null){
      p.items.push(item('左座累计时间（250h）', lh, 250, 'h', lh===null?null:lh>=250));
      p.items.push(item('左座累计起落（80 个）', ll, 80, '个', ll===null?null:ll>=80));
      p.notes.push(`左座开始 ${toDate(lz['左座开始日期'])||'—'}，模拟机 ${toDate(lz['模拟机通过日期'])||'—'}，本场 ${toDate(lz['本场通过日期'])||'—'}`);
    }
    p.seat={
      sim: toDate(lz['模拟机通过日期']), field: toDate(lz['本场通过日期']), start: toDate(lz['左座开始日期']),
      h: lh, ldg: ll, needH: 250, needLdg: 80,
      checkType: String(lz['检查类型']||'').trim(), checkDate: toDate(lz['检查日期']),
      checkResult: String(lz['检查结果']||'').trim(), defense: toDate(lz['机长答辩日期']),
      defenseResult: String(lz['答辩情况']||'').trim()
    };
  }
  /* 机长 A 转 C */
  if(a2c){
    let second = toDate(a2c['二检通过日期']);
    let secondSrc = second ? '二检日期' : '';
    if(!second){
      const note = String(a2c['情况备注']||'');
      const mm = note.match(/二检时间\s*(\d{1,2})[.月\/](\d{1,2})/);
      if(mm){
        const mo = parseInt(mm[1],10), dd = parseInt(mm[2],10);
        const yr = mo > (TODAY.getMonth()+1) ? TODAY.getFullYear()-1 : TODAY.getFullYear();
        second = `${yr}-${String(mo).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
        secondSrc = '从备注解析';
      }
    }
    const due210 = second ? addDays(second, 210) : null;
    const due180 = second ? addDays(second, 180) : null;
    p.toC={ second, secondSrc, due210, due180,
      left210: due210? daysTo(due210): null, left180: due180? daysTo(due180): null,
      appoint: toDate(a2c['A类机长聘任日期']), capH: num(a2c['A类机长时间']), capLdg: num(a2c['A类机长起落']),
      evalDate: toDate(a2c['A转C评估日期']), result: String(a2c['检查结论']||'').trim(), note: String(a2c['情况备注']||'').trim() };
    if(due210){
      p.redline={name:'A→C 转类期限', date:due210, days:daysTo(due210), text:'二检通过后 210 个日历日内完成转 C 类检查，逾期降为 D 类副驾驶并视为终止一次升级训练（3.4.4.8(4)e）' };
    }
  }
  /* 拟升级 */
  if(nj){
    const needH=num(nj['还需补充时间']), needL=num(nj['还需补充起落数']);
    const up=num(nj['升级次数']);
    if(needH!==null) p.items.push(item('升级补充时间', needH, 0, 'h', needH<=0));
    if(needL!==null) p.items.push(item('升级补充起落', needL, 0, '个', needL<=0));
    if(up!==null) p.items.push(item('升级次数', up, 3, '次', up<3));
    p.notes.push(`最近一次升级检查 ${toDate(nj['最近一次升级检查日期'])||'—'}；不通过情况：${nj['不通过情况']||'—'}`);
    p.upg={
      totalH: num(nj['总时间']), totalLdg: num(nj['总起落']),
      times: up, lastCheck: toDate(nj['最近一次升级检查日期']),
      fail: String(nj['不通过情况']||'').trim(),
      suppH: num(nj['已补充时间']), suppLdg: num(nj['已补充起落']),
      needH, needLdg: needL,
      sim: String(nj['模拟机']||'').trim(), simDate: toDate(nj['模拟机日期']),
      field: String(nj['本场训练']||'').trim(), fieldDate: toDate(nj['本场训练通过日期']),
      remark: String(nj['情况备注']||'').trim()
    };
  }
  /* 年龄红线（升级训练准入） */
  if(age!==null && ['CP_D','CP_E','CAP_Z'].includes(st.key)){
    p.items.push(item('年龄 <45（升级训练准入）', age, 45, '岁', age<45, ''));
  }
  /* 英语 */
  if(enLevel){
    const lv=parseInt(enLevel,10);
    p.items.push(item('ICAO 英语 ≥4 级', lv, 4, '级', lv>=4));
  }

  /* ---------- 副驾驶阶段晋升管道 ---------- */
  const PIPE = {
    CP_A1:{ctl:120, ctlName:'建 100 小时（本场后 120 天）'},
    CP_A2:{ctl:450, ctlName:'分部 15 个月分控线'},
    CP_B :{ctl:540, ctlName:'分部 18 个月分控线'},
    CP_C :{ctl:540, ctlName:'分部 18 个月分控线'},
    CP_D :{ctl:null, ctlName:'按升级通道节奏'},
    CP_E :{ctl:null, ctlName:'按左座 250h / 80 落'}
  };
  if(PIPE[st.key]){
    {
      const cfg=PIPE[st.key];
      const used = stageSince ? -daysTo(stageSince) : null;
      let gapLdg=null, needLdg=null, gapTxt='';
      if(st.key==='CP_A2'){ needLdg=30; gapLdg = num(a2&&a2['转B积累起落数'])!=null ? Math.max(0,30-num(a2['转B积累起落数'])) : null; }
      if(st.key==='CP_B'){ needLdg=100; gapLdg = num(b&&b['转C/D积累起落数'])!=null ? Math.max(0,100-num(b['转C/D积累起落数'])) : null; }
      if(st.key==='CP_C'){ needLdg=200; const cl=num(cdLdg(c)); gapLdg = cl!=null? Math.max(0,200-cl) : null; }
      if(st.key==='CP_D'){ gapLdg = num(d&&d['差起落数']); if(gapLdg===null) gapLdg = num(nj&&nj['还需补充起落数']); }
      if(st.key==='CP_E'){ const ll=num(e&&e['左坐累计起落']); gapLdg = ll!=null? Math.max(0,80-ll) : num(nj&&nj['还需补充起落数']); }
      if(st.key==='CP_A1'){ const h=num(a1&&a1['100小时已积累时间']); gapLdg = h!=null? Math.max(0,100-h):null; needLdg=100; }

      // 近月起落均增（用现有表里的月度列）
      const cls = st.key==='CP_A1'?M.A1c.get(id) : st.key==='CP_A2'?M.A2c.get(id) : st.key==='CP_B'?M.Bc.get(id) : st.key==='CP_C'?M.Cc.get(id) : st.key==='CP_D'?M.D.get(id) : M.E.get(id);
      let monthly=[];
      if(cls){ for(const k in cls){ if(/起落数|经历时间/.test(k)){ const v=num(cls[k]); if(v!==null&&v<200) monthly.push(v); } } }
      const recent = monthly.slice(-3);
      const avg = recent.length? recent.reduce((a,x)=>a+x,0)/recent.length : null;
      let eta=null;
      if(gapLdg!==null&&gapLdg>0&&avg&&avg>0){ const m=Math.ceil(gapLdg/avg); eta=addMonthStr(fmtToday(), m); }

      /* ---- 建经历判定：进入日 + 目标经历 + 时间窗口 ---- */
      const BUILD = {
        CP_A1:{h:100,  ldg:null, days:120, hName:'本场后 100 小时', src:'A1 100 小时累计'},
        CP_A2:{h:300,  ldg:30,   days:450, hName:'本机型 300 小时', src:'总经历参考'},
        CP_B :{h:600,  ldg:100,  days:540, hName:'本机型 600 小时', src:'总经历参考'},
        CP_C :{h:1500, ldg:200,  days:540, hName:'本机型 1500 小时', src:'总经历参考'},
        CP_D :{h:null, ldg:null, days:null, hName:'升级训练资格', src:'—'},
        CP_E :{h:250,  ldg:80,   days:null, hName:'左座 250 小时 / 80 起落', src:'左座监控'}
      };
      const bd = BUILD[st.key] || {};
      let curH = null, curLdg = null;
      if(st.key==='CP_A1'){ curH = num(a1&&a1['100小时已积累时间']); }
      else if(st.key==='CP_E'){ curH = num(e&&e['左坐累计时间']); curLdg = num(e&&e['左坐累计起落']); }
      else {
        curH = (p.totalH!=null)? p.totalH : num(st.key==='CP_A2'?a2&&a2['总经历时间']:st.key==='CP_B'?b&&b['总经历时间']:c&&c['总经历时间']);
        curLdg = num(st.key==='CP_A2'?a2&&a2['转B积累起落数']:st.key==='CP_B'?b&&b['转C/D积累起落数']:cdLdg(c));
      }
      const doneH = bd.h==null ? true : (curH!=null && curH>=bd.h);
      const doneL = bd.ldg==null ? true : (curLdg!=null && curLdg>=bd.ldg);
      const known = (bd.h==null || curH!=null) && (bd.ldg==null || curLdg!=null);
      const win = bd.days!=null? bd.days : null;
      const over = (win!=null && used!=null)? used-win : null;
      let bState='unknown', bText='待回填', bTag='t-slate';
      if(st.key==='CP_D'){ bState='na'; bText='按升级通道'; bTag='t-slate'; }
      else if(!known){ bState='unknown'; bText='待回填'; bTag='t-slate'; }
      else if(doneH && doneL){
        if(over!=null && over>0){ bState='late_done'; bText='超期完成（超 '+over+' 天）'; bTag='t-amber'; }
        else if(over!=null){ bState='on_time'; bText='按时完成（第 '+used+' 天）'; bTag='t-green'; }
        else { bState='done'; bText='已完成'; bTag='t-green'; }
      }
      else if(over!=null && over>0){ bState='overdue'; bText='超期未完成（超 '+over+' 天）'; bTag='t-red'; }
      else if(over!=null){ bState='on_track'; bText='期限内（剩 '+(-over)+' 天）'; bTag='t-brand'; }
      else { bState='running'; bText='积累中'; bTag='t-slate'; }
      const hGap = (bd.h!=null && curH!=null)? Math.max(0, Math.round((bd.h-curH)*10)/10) : null;
      const lGap = (bd.ldg!=null && curLdg!=null)? Math.max(0, bd.ldg-curLdg) : null;
      p.build = { state:bState, text:bText, tag:bTag, name:bd.hName||'—', src:bd.src,
        needH:bd.h, curH, needLdg:bd.ldg, curLdg, hGap, lGap, window:win, used, over };

      const rep = st.key==='CP_A1'?M.A1c.get(id) : st.key==='CP_A2'?M.A2c.get(id) : st.key==='CP_B'?M.Bc.get(id) : st.key==='CP_C'?M.Cc.get(id) : null;
      const flag=(v)=>{ const s=String(v||'').trim(); return (s==='是'||s==='已完成'||s==='已报备')?'是':(s==='否'?'否':(s||null)); };
      const dayNum=(v)=>{ const n=num(v); return (n!==null&&n>0&&n<2000)?n:null; };
      p.pipe={
        stage:st.key, ctl:cfg.ctl, ctlName:cfg.ctlName, used,
        ctlLeft: (cfg.ctl&&used!==null)? cfg.ctl-used : null,
        gap:gapLdg, need:needLdg, avg: avg? Math.round(avg*10)/10 : null, eta,
        report: rep? {
          ready: flag(rep['是否满足检查需求']),
          readyDate: toDate(rep['首次满足报检条件日期']),
          applied: toDate(rep['申请检查日期']),
          waitDays: dayNum(rep['等待检查天数']),
          checked: toDate(rep['检查日期']),
          teacher: String(rep['带飞教员']||'').trim()
        } : null
      };
    }
  }

  /* 去重（拟升级表与阶段表可能重复给同一条件） */
  const seenName=new Set();
  p.items=p.items.filter(i=>{ if(seenName.has(i.name)) return false; seenName.add(i.name); return true; });

  /* 综合完成度与状态 */
  const numItems=p.items.filter(i=>i.cur!==null&&i.need!==null&&typeof i.need==='number'&&i.need>0);
  const ratio = numItems.length ? Math.min(...numItems.map(i=>Math.min(1,(i.cur??0)/i.need))) : null;
  const allMet = p.items.length>0 && p.items.every(i=>i.met===true);
  const anyMissing = p.items.some(i=>i.met===null);
  const fullItems = p.items.filter(i=>i.need!==null&&i.need!==undefined&&typeof i.need==='number'&&i.need>0);
  const dataComplete = fullItems.length===0 || fullItems.every(i=>i.met!==null);

  /* 预警 */
  const push=(lv,name,due,days,action)=>p.alerts.push({lv,name,due,days,action});
  if(p.enLeft!==null){
    const lv = p.enLeft<0?'red':p.enLeft<=30?'red':p.enLeft<=60?'amber':p.enLeft<=90?'yellow':null;
    if(lv) push(lv,`ICAO 英语 ${enLevel} 级（表内到期日）`,p.enExp,p.enLeft, p.enLeft<0?'核实到期日是否已更新；若确已过期，暂停国际 / 特殊管理航线英语通信资格并安排复测':'安排英语等级复测（未持 4 级不得进入升级训练）');
  }
  if(p.redline && p.redline.days!==null){
    const lv = p.redline.days<0?'red':p.redline.days<=30?'red':p.redline.days<=60?'amber':p.redline.days<=90?'yellow':null;
    if(lv) push(lv,p.redline.name,p.redline.date,p.redline.days,(st.key==='CP_A1'?'优先排班建立航线经历，超期需模拟机熟练检查后重算':'安排转 C 类航线技术检查'));
  }
  if(st.key==='CP_A2' && stageSince){
    const law=addMonthStr(stageSince,24), ctl=addMonthStr(stageSince,15);
    const dLaw=daysTo(law), dCtl=daysTo(ctl);
    p.a2law={date:law,days:dLaw}; p.a2ctl={date:ctl,days:dCtl};
    if(dLaw<=90) push(dLaw<0?'red':dLaw<=30?'red':dLaw<=60?'amber':'yellow','A2→B 法定红线（24 个月）',law,dLaw,'立即安排转 B 类航线技术检查，逾期退出副驾驶岗位');
    else if(dCtl<0) push('red','A2→B 分部分控线（15 个月）已过',ctl,dCtl,'已过分部内控线，本周内报检并反馈分部');
    else if(dCtl<=60) push('amber','A2→B 分部分控线（15 个月）',ctl,dCtl,'进入重点带飞，确保按期报检');
  }
  if(age!==null && age>=45 && ['CP_D','CP_E'].includes(st.key)){
    push('yellow','升级训练年龄限制',null,null,'年满 45 周岁不再安排升级训练，转入能岗匹配评估');
  }
  if(anyMissing && st.kind==='FO' && p.items.length>2){
    push('yellow','条件数据不完整',null,null,`${p.items.filter(i=>i.met===null).length} 项条件缺数据，无法判定能否晋级`);
  }

  /* 状态 */
  const falseItems=p.items.filter(i=>i.met===false);
  const missItems=p.items.filter(i=>i.met===null);
  let status;
  if(st.key==='INS') status={key:'ins',label:'教员',tag:'t-brand'};
  else if(st.key==='STU') status={key:'stu',label:'学员',tag:'t-slate'};
  else if(p.redline&&p.redline.days<0) status={key:'red',label:'红线已逾期',tag:'t-red'};
  else if(p.alerts.some(a=>a.lv==='red')) status={key:'red',label:'红色预警',tag:'t-red'};
  else if(p.items.length<2) status={key:'unknown',label:'数据不足',tag:'t-slate'};
  else if(allMet) status={key:'ready',label:'条件已满足',tag:'t-green'};
  else if(!falseItems.length && missItems.length) status={key:'unknown',label:'待回填',tag:'t-slate'};
  else if(falseItems.length && ratio!==null && ratio>=0.85) status={key:'partial',label:'条件未齐',tag:'t-amber'};
  else if(ratio!==null && ratio>=0.85) status={key:'pool',label:'拟升级监控',tag:'t-amber'};
  else status={key:'grow',label:'培养中',tag:'t-slate'};
  p.status=status;

  people.push(p);
}

/* ---------- 教员资格（旁挂，不占技术等级） ---------- */
const DATE_LIKE = /^\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}$/;
const ZD = table('重点带飞名单');
const tMap = new Map();
ZD.forEach(r=>{
  const id = String(r['员工号']||'').trim();
  const nm = String(r['姓名']||'').trim();
  if(!nm) return;
  const key = id || ('name:'+nm);
  if(!tMap.has(key)) tMap.set(key, {id, name:nm, level:'', students:[]});
  const rec = tMap.get(key);
  const lv = String(r['教员等级']||'').trim();
  if(lv) rec.level = lv;
  ['固定带飞对象1','固定带飞对象2','固定带飞对象3'].forEach(k=>{
    const s = String(r[k]||'').trim();
    if(s && !DATE_LIKE.test(s) && !rec.students.includes(s)) rec.students.push(s);
  });
});

// 已在册人员挂上教员身份
people.forEach(p=>{
  const rec = tMap.get(p.id) || tMap.get('name:'+p.name);
  const byGrade = /教员/.test(p.gradeRaw);
  if(rec || byGrade){
    p.isTeacher = true;
    p.teacher = {
      level: (rec && rec.level) || p.gradeRaw,
      students: rec ? rec.students : [],
      source: rec ? (byGrade ? '技术等级 + 带飞名单' : '带飞名单') : '技术等级'
    };
  }
});

// 带飞名单里有、主档没有的人：单独成一条，标红待建档
tMap.forEach(rec=>{
  const hit = people.some(x=> (rec.id && x.id===rec.id) || x.name===rec.name);
  if(hit) return;
  const st = stageOf('教员');
  const p = {
    id: rec.id, name: rec.name, gradeRaw: '（主档无此人）', stage: st.key, stageLabel: st.label,
    kind: st.kind, order: st.order, unit: '', birth: null, age: null, ageEst: false, ageBroken: false,
    enLevel: '', enExp: null, enLeft: null, stageSince: null, sinceSrc: '',
    totalH: null, totalLdg: null, quals: {}, items: [], notes: ['带飞名单里有，人员基础信息里没有，需补档'],
    status: {key:'missing', label:'未建档', tag:'t-red'}, alerts: [], isTeacher: true,
    teacher: { level: rec.level, students: rec.students, source: '仅带飞名单', orphan: true }
  };
  p.alerts.push({lv:'red', name:'主档缺人', due:null, days:null, action:'在人员基础信息补录该教员，否则统计口径永远是缺的'});
  people.push(p);
});

/* 稳定性：按阶段序排 */
people.sort((a,b)=>a.order-b.order || (b.age||0)-(a.age||0));

/* 统计 */
const stageCount={};
people.forEach(p=>{ stageCount[p.stageLabel]=(stageCount[p.stageLabel]||0)+1; });
const alertsAll=[];
people.forEach(p=>p.alerts.forEach(a=>alertsAll.push(Object.assign({who:p.name,id:p.id,grade:p.stageLabel},a))));
alertsAll.sort((a,b)=>(a.days??9999)-(b.days??9999));

/* 阶段工作表与主表的阶段归属校对 */
const CLASS_SHEETS=[['A1类副驾驶','CP_A1',M.A1c],['A2类副驾驶','CP_A2',M.A2c],['B类副驾驶','CP_B',M.Bc],['C类副驾驶','CP_C',M.Cc],['D类副驾驶','CP_D',M.D],['E类副驾驶','CP_E',M.E]];
let staleRows=0, tableRows=0, staleList=[];
CLASS_SHEETS.forEach(([nm,key,map])=>{
  map.forEach((row,id)=>{
    tableRows++;
    const per=people.find(p=>p.id===id);
    if(per && per.stage!==key){ staleRows++; staleList.push(`${per.name}：主表已为 ${per.stageLabel}，仍挂在「${nm}」`); }
  });
});

const gaps=[
  {name:'出生日期',miss:base.filter(r=>!toDate(r['出生日期'])).length,total:base.length,
   why:'58 人无出生日期；而年龄列又有 60 人是公式失效值 125，两边一缺，45 周岁升级上限和退休边界都判不出'},
  {name:'年龄列（公式失效）',miss:base.filter(r=>{const a=Number(String(r['年龄']||'').trim());return String(r['年龄']||'')!=='' && !(a>15&&a<70);}).length,total:base.length,
   why:'显示为 125 或 5，说明引用已断；这一列现在不能用，也不能手改，应按出生日期重算'},
  {name:'英语到期日期',miss:base.filter(r=>!toDate(r['英语到期日期'])).length,total:base.length,
   why:'ICAO 4 级三年一测，到期不预警会直接卡住升级训练准入；有等级无到期日等同于没有台账'},
  {name:'各级生效日期（A1/A2/B/C/D）',miss:base.filter(r=>!['A1日期','A2日期','B类日期','C类日期','D类日期'].some(k=>toDate(r[k]))).length,total:base.length,
   why:'主表几乎全空，生效日只存在于当前阶段的监控表里；人一换阶段，上一段的起算日就没了，算不出 24 个月和 210 日'},
  {name:'总经历 / 总起落',miss:base.filter(r=>num(r['总经历时间'])===null).length,total:base.length,
   why:'主表 77 人无经历数，只有当前在阶段表里的二十几个人有数，其余人靠基地总经历表（112 人里只有 45 人有值）'},
  {name:'阶段工作表的阶段归属',miss:staleRows,total:tableRows,
   why:'报检表中仍挂着已晋级到下一阶段的人（如 A1 报检表里三人已升 A2），旧行不清，报检队列就永远是空的'},
  {name:'教员聘任日 / 等级有效期',miss:people.filter(x=>x.isTeacher&&!x.teacher.validFrom).length,total:people.filter(x=>x.isTeacher).length,
   why:'教员等级 36 个月、期满前 90 天更新（3.4.6），本场教员每半年复训（6.9.11）；现在一整列日期都没有，续聘和更新只能靠人记'},
  {name:'人员运行资质梳理表',miss:0,total:0,
   why:'表结构齐全（换季/应急/危险品/复训/安保/教员/机长年度/体检/CRM/近期经历）但一条数据没有'}
];

const out={
  meta:(function(){
    const now=new Date(); const z=x=>String(x).padStart(2,"0");
    const builtAt=now.getFullYear()+"-"+z(now.getMonth()+1)+"-"+z(now.getDate())+" "+z(now.getHours())+":"+z(now.getMinutes());
    const stamped=people.filter(x=>x.modifiedAt).sort((a,b)=> a.modifiedAt<b.modifiedAt?1:-1);
    const latest=stamped[0];
    const contributors=new Set(stamped.map(x=>x.modifiedBy).filter(Boolean));
    return { today:TODAY.toISOString().slice(0,10), total:people.length, builtAt,
      updatedAt: latest? latest.modifiedAt : builtAt,
      updatedBy: latest? (latest.modifiedBy||"未记录") : "脚本",
      updatedCount: contributors.size,
      updatedPeople: stamped.length,
      source:"填表人" };
  })(),
  people, alertsAll, stageCount, gaps, staleList,
  sheets:Object.keys(data).length
};
  return out;
}

/* ---------- 单表模式：一张「人员资质总表」还原成多表结构 ----------
   一张表一人一行，列名固定。这里把它拆回 computeEngine 认识的那十几张表，
   这样浏览器里只导一张表也能算出全部视图。 */
const M_HEAD = ['姓名','员工号','所属班组','技术等级','最后修改人','修改时间',
  '出生日期','年龄','英语等级','英语到期日期','总经历时间','总起落',
  'RNP资质','三类资质','昆明机场','大连机场','FBOP','ENEA','ESEA','RNEA','RSEA',
  'A1生效日','A2生效日','B类生效日','C类生效日','进入D类日','进入E类日','A类机长聘任日','C类机长日',
  '航线25小时经历','100小时已积累时间','阶段累计起落','阶段累计小时','跟班2个航段','100小时到期日期',
  '报务培训','一体化培训','差起落数','升级次数',
  '左座累计时间','左座累计起落','左座开始日','左座模拟机通过日','左座本场通过日',
  '左座检查类型','左座检查日期','左座检查结果','机长答辩日期','答辩情况',
  '二检通过日期','A类机长时间','A类机长起落','A转C评估日期','检查结论','机长情况备注',
  '是否满足检查需求','首次满足报检条件日期','申请检查日期','等待检查天数','报检检查日期','带飞教员',
  '升级-总时间','升级-总起落','升级-已补充时间','升级-已补充起落','升级-还需补充时间','升级-还需补充起落',
  '升级-最近检查日','升级-不通过情况','升级-模拟机','升级-模拟机日期','升级-本场训练','升级-本场通过日','升级-情况备注',
  '教员等级','带飞对象1','带飞对象2','带飞对象3','月均起落1','月均起落2','月均起落3'];

function stageKeyOf(grade){
  const g=String(grade||'');
  const map=[[/学员/,'STU'],[/A1类副驾驶/,'CP_A1'],[/A2类副驾驶/,'CP_A2'],[/^B类副驾驶/,'CP_B'],
    [/^C类副驾驶/,'CP_C'],[/^D类副驾驶/,'CP_D'],[/^E类副驾驶/,'CP_E'],[/Z类机长/,'CAP_Z'],
    [/^A类机长/,'CAP_A'],[/^C类机长/,'CAP_C'],[/^D类机长/,'CAP_D'],[/^E类机长/,'CAP_E'],
    [/^F类机长/,'CAP_F'],[/教员/,'INS']];
  for(const [re,k] of map) if(re.test(g)) return k;
  return 'UNK';
}

function masterToTables(rows){
  const head=(rows[0]||[]).map(h=>String(h==null?'':h).trim());
  const list=[];
  for(const r of rows.slice(1)){
    if(!r||!r.some(v=>v!==''&&v!==null&&v!==undefined)) continue;
    const o={}; head.forEach((h,i)=>{ if(h) o[h]=r[i]===undefined?'':r[i]; });
    if(String(o['姓名']||'').trim()) list.push(o);
  }
  const v=(o,k)=>{ const x=o[k]; return x===undefined||x===null?'':x; };
  const s=(o,k)=>String(v(o,k)).trim();
  const any=(o,ks)=>ks.some(k=>String(v(o,k)).trim()!=='');

  const T={};
  const put=(name,head_)=>{ T[name]=T[name]||[head_]; };
  const add=(name,head_,row)=>{ put(name,head_); T[name].push(row); };
  // 除了姓名/员工号以外一个字都没有的行就不写，避免凭空造出空行（会让「报检状态」从 null 变成空对象）
  const addN=(name,head_,row)=>{
    const has = row.some((v,i)=>{
      const h=String(head_[i]);
      if(h==='姓名'||h==='员工号') return false;
      return String(v==null?'':v).trim()!=='';
    });
    if(has) add(name,head_,row);
  };

  const BASE_H=['姓名','员工号','技术等级','所属班组','出生日期','年龄','总经历时间','总起落','英语等级','英语到期日期',
    'RNP资质','三类资质','昆明机场','大连机场','FBOP','ENEA','ESEA','RNEA','RSEA','最后修改人','修改时间',
    'A1日期','A2日期','B类日期','C类日期','D类日期','A类机长日期','C类机长日期'];
  const A1M_H=['姓名','员工号','A1资质生效日期','航线25小时经历','100小时已积累时间','总起落数','跟班2个航段','100小时到期日期'];
  const MON_H=['姓名','员工号','是否满足检查需求','首次满足报检条件日期','申请检查日期','等待检查天数','检查日期','带飞教员',
    '1月起落数','2月起落数','3月起落数'];

  list.forEach(o=>{
    const name=s(o,'姓名'), id=s(o,'员工号'), grade=s(o,'技术等级');
    const st=stageKeyOf(grade);
    add('人员基础信息',BASE_H,[name,id,grade,s(o,'所属班组'),s(o,'出生日期'),s(o,'年龄'),s(o,'总经历时间'),s(o,'总起落'),
      s(o,'英语等级'),s(o,'英语到期日期'),s(o,'RNP资质'),s(o,'三类资质'),s(o,'昆明机场'),s(o,'大连机场'),s(o,'FBOP'),
      s(o,'ENEA'),s(o,'ESEA'),s(o,'RNEA'),s(o,'RSEA'),s(o,'最后修改人'),s(o,'修改时间'),
      s(o,'A1生效日'),s(o,'A2生效日'),s(o,'B类生效日'),s(o,'C类生效日'),s(o,'进入D类日'),s(o,'A类机长聘任日'),s(o,'C类机长日')]);

    if(st==='CP_A1'){
      addN('A1副驾驶资质监控',A1M_H,[name,id,s(o,'A1生效日'),s(o,'航线25小时经历'),s(o,'100小时已积累时间'),
        s(o,'阶段累计起落'),s(o,'跟班2个航段'),s(o,'100小时到期日期')]);
      addN('A1类副驾驶',MON_H,[name,id,s(o,'是否满足检查需求'),s(o,'首次满足报检条件日期'),s(o,'申请检查日期'),
        s(o,'等待检查天数'),s(o,'报检检查日期'),s(o,'带飞教员'),s(o,'月均起落1'),s(o,'月均起落2'),s(o,'月均起落3')]);
    }
    if(st==='CP_A2'||st==='CP_B'||st==='CP_C'){
      const SRC={CP_A2:['A2副驾驶资质监控','A2类副驾驶','A2生效日','转B积累起落数'],
                 CP_B:['B类副驾驶监控','B类副驾驶','B类生效日','转C/D积累起落数'],
                 CP_C:['C类副驾驶监控','C类副驾驶','C类生效日','转D积累起落数']}[st];
      const monH=['姓名','员工号',SRC[2],SRC[3],'总经历时间','是否完成报务培训','是否完成一体化培训'];
      addN(SRC[0],monH,[name,id,s(o,SRC[2]),s(o,'阶段累计起落'),s(o,'阶段累计小时'),s(o,'报务培训'),s(o,'一体化培训')]);
      addN(SRC[1],MON_H,[name,id,s(o,'是否满足检查需求'),s(o,'首次满足报检条件日期'),s(o,'申请检查日期'),
        s(o,'等待检查天数'),s(o,'报检检查日期'),s(o,'带飞教员'),s(o,'月均起落1'),s(o,'月均起落2'),s(o,'月均起落3')]);
    }
    if(st==='CP_D'){
      addN('D类副驾驶',['姓名','员工号','进入D类时间','差起落数','升级次数'],
        [name,id,s(o,'进入D类日'),s(o,'差起落数'),s(o,'升级次数')]);
    }
    if(st==='CP_E'){
      addN('E类副驾驶',['姓名','员工号','进入E类时间','左坐累计时间','左坐累计起落'],
        [name,id,s(o,'进入E类日'),s(o,'左座累计时间'),s(o,'左座累计起落')]);
    }
    if(st==='CAP_A'||any(o,['二检通过日期','A类机长时间','检查结论','机长情况备注'])){
      addN('机长A转C',['员工号','姓名','二检通过日期','A类机长聘任日期','A转C评估日期','A类机长时间','A类机长起落','检查结论','情况备注'],
        [id,name,s(o,'二检通过日期'),s(o,'A类机长聘任日'),s(o,'A转C评估日期'),s(o,'A类机长时间'),s(o,'A类机长起落'),s(o,'检查结论'),s(o,'机长情况备注')]);
    }
    if(st==='CAP_Z'||any(o,['左座累计时间','左座累计起落','左座开始日'])){
      addN('左座人员监控',['员工号','姓名','模拟机通过日期','本场通过日期','左座开始日期','左座累计时间','左座累计起落',
        '检查类型','检查日期','检查结果','机长答辩日期','答辩情况'],
        [id,name,s(o,'左座模拟机通过日'),s(o,'左座本场通过日'),s(o,'左座开始日'),s(o,'左座累计时间'),s(o,'左座累计起落'),
         s(o,'左座检查类型'),s(o,'左座检查日期'),s(o,'左座检查结果'),s(o,'机长答辩日期'),s(o,'答辩情况')]);
    }
    if(any(o,['升级-总时间','升级-总起落','升级-还需补充时间','升级-还需补充起落','升级-最近检查日','升级次数'])){
      addN('拟升级人员监控',['员工号','姓名','技术等级','总时间','总起落','升级次数','最近一次升级检查日期','已补充时间','已补充起落',
        '还需补充时间','还需补充起落数','情况备注','模拟机','本场训练','模拟机日期','本场训练通过日期','不通过情况'],
        [id,name,grade,s(o,'升级-总时间'),s(o,'升级-总起落'),s(o,'升级次数'),s(o,'升级-最近检查日'),
         s(o,'升级-已补充时间'),s(o,'升级-已补充起落'),s(o,'升级-还需补充时间'),s(o,'升级-还需补充起落'),
         s(o,'升级-情况备注'),s(o,'升级-模拟机'),s(o,'升级-本场训练'),s(o,'升级-模拟机日期'),s(o,'升级-本场通过日'),s(o,'升级-不通过情况')]);
    }
    if(s(o,'教员等级')||any(o,['带飞对象1','带飞对象2','带飞对象3'])||/教员/.test(grade)){
      addN('重点带飞名单',['姓名','员工号','教员等级','固定带飞对象1','固定带飞对象2','固定带飞对象3'],
        [name,id,s(o,'教员等级')||grade,s(o,'带飞对象1'),s(o,'带飞对象2'),s(o,'带飞对象3')]);
    }
  });
  return T;
}

/* ---------- 反向：把多表压成一张「人员资质总表」 ----------
   给 tools/make-master.js 用：从现有的云端导出生成主表。
   与 masterToTables 互为逆运算，互相校验（见 tools/check-master.js）。 */
function tablesToMaster(data){
  const T = n => {
    const rows = (data && data[n]) || [];
    const head = (rows[0]||[]).map(x=>String(x==null?'':x).trim());
    const out = [];
    for(const r of rows.slice(1)){
      if(!r || !r.some(v=>v!=='' && v!==null && v!==undefined)) continue;
      const o = {}; head.forEach((h,i)=>{ if(h) o[h] = r[i]===undefined?'':r[i]; });
      out.push(o);
    }
    return out;
  };
  const S = (o,k)=> (o && o[k]!==undefined && o[k]!==null) ? String(o[k]).trim() : '';
  const first = (...vals)=> { for(const v of vals){ if(v!==undefined && v!==null && String(v).trim()!=='') return String(v).trim(); } return ''; };

  const map = rows => {
    const m = { id:{}, name:{} };
    rows.forEach(r=>{
      const id = String(r['员工号']||'').trim();
      if(id) m.id[id] = r;
      const nm = String(r['姓名']||'').trim();
      if(nm && !m.name[nm]) m.name[nm] = r;
    });
    return m;
  };
  const BASE = T('人员基础信息');
  const A1M = map(T('A1副驾驶资质监控')), A2M = map(T('A2副驾驶资质监控')),
        BM  = map(T('B类副驾驶监控')),    CM  = map(T('C类副驾驶监控')),
        DM  = map(T('D类副驾驶')),        EM  = map(T('E类副驾驶')),
        ZC  = map(T('机长A转C')),         ZUO = map(T('左座人员监控')),
        UPG = map(T('拟升级人员监控')),    TCH = map(T('重点带飞名单'));
  const C1 = map(T('A1类副驾驶')), C2 = map(T('A2类副驾驶')),
        CB = map(T('B类副驾驶')),  CC = map(T('C类副驾驶'));
  const find = (m, o) => m.id[String(o['员工号']||'').trim()] || m.name[String(o['姓名']||'').trim()] || null;

  // 月均：源表里每张表的月份列名都不一样（4月起落数 / 26年6月起落数 …），
  // 与引擎保持一致——取所有「起落数|经历时间」里数值 <200 的最后三个
  const MONTHLY = cls => {
    if(!cls) return [];
    const v = [];
    for(const k in cls){
      if(!/起落数|经历时间/.test(k)) continue;
      const n = Number(String(cls[k]==null?'':cls[k]).replace(/[^\d.\-]/g,''));
      if(String(cls[k]).trim()!=='' && isFinite(n) && n<200) v.push(n);
    }
    return v.slice(-3).map(n=>String(n));
  };

  const out = [M_HEAD.slice()];
  BASE.forEach(o=>{
    if(!String(o['姓名']||'').trim()) return;   // 只有考核积分之类的残行，跳过
    const stage = stageKeyOf(o['技术等级']);
    const c1=find(C1,o), c2=find(C2,o), cb=find(CB,o), cc=find(CC,o);
    const cls = stage==='CP_A1' ? (c1||c2||cb||cc)
              : stage==='CP_A2' ? (c2||cb||cc||c1)
              : stage==='CP_B'  ? (cb||cc||c2||c1)
              : stage==='CP_C'  ? (cc||cb||c2||c1)
              : (c1||c2||cb||cc);
    const a1=find(A1M,o), a2=find(A2M,o), bb=find(BM,o), ccM=find(CM,o);
    const dd=find(DM,o), ee=find(EM,o), zc=find(ZC,o), zuo=find(ZUO,o), up=find(UPG,o), tc=find(TCH,o);

    const row = {
      '姓名': S(o,'姓名'),
      '员工号': S(o,'员工号'),
      '所属班组': S(o,'所属班组'),
      '技术等级': S(o,'技术等级'),
      '最后修改人': S(o,'最后修改人'),
      '修改时间': S(o,'修改时间'),
      '出生日期': S(o,'出生日期'),
      '年龄': S(o,'年龄'),
      '英语等级': S(o,'英语等级'),
      '英语到期日期': S(o,'英语到期日期'),
      '总经历时间': S(o,'总经历时间'),
      '总起落': S(o,'总起落'),
      'RNP资质': S(o,'RNP资质'), '三类资质': S(o,'三类资质'),
      '昆明机场': S(o,'昆明机场'), '大连机场': S(o,'大连机场'),
      'FBOP': S(o,'FBOP'), 'ENEA': S(o,'ENEA'), 'ESEA': S(o,'ESEA'),
      'RNEA': S(o,'RNEA'), 'RSEA': S(o,'RSEA'),
      'A1生效日': first(a1&&a1['A1资质生效日期'], o['A1日期']),
      'A2生效日': first(a2&&a2['A2生效日期'], o['A2日期']),
      'B类生效日': first(bb&&bb['B类生效日期'], o['B类日期']),
      'C类生效日': first(ccM&&ccM['C类生效日期'], o['C类日期']),
      '进入D类日': first(dd&&dd['进入D类时间'], o['D类日期']),
      '进入E类日': first(ee&&ee['进入E类时间']),
      'A类机长聘任日': first(zc&&zc['A类机长聘任日期'], o['A类机长日期']),
      'C类机长日': S(o,'C类机长日期'),
      '航线25小时经历': S(a1,'航线25小时经历'),
      '100小时已积累时间': S(a1,'100小时已积累时间'),
      '阶段累计起落': first(a1&&a1['总起落数'], a2&&a2['转B积累起落数'],
                     bb&&bb['转C/D积累起落数'], ccM&&ccM['转D积累起落数']),
      '阶段累计小时': first(a2&&a2['总经历时间'], bb&&bb['总经历时间'], ccM&&ccM['总经历时间']),
      '跟班2个航段': S(a1,'跟班2个航段'),
      '100小时到期日期': S(a1,'100小时到期日期'),
      '报务培训': first(a2&&a2['是否完成报务培训']),
      '一体化培训': first(a2&&a2['是否完成一体化培训'], bb&&bb['是否完成一体化培训'], ccM&&ccM['是否完成一体化培训']),
      '差起落数': S(dd,'差起落数'),
      '升级次数': first(dd&&dd['升级次数'], up&&up['升级次数']),
      '左座累计时间': first(zuo&&zuo['左座累计时间'], ee&&ee['左坐累计时间']),
      '左座累计起落': first(zuo&&zuo['左座累计起落'], ee&&ee['左坐累计起落']),
      '左座开始日': S(zuo,'左座开始日期'),
      '左座模拟机通过日': S(zuo,'模拟机通过日期'),
      '左座本场通过日': S(zuo,'本场通过日期'),
      '左座检查类型': S(zuo,'检查类型'),
      '左座检查日期': S(zuo,'检查日期'),
      '左座检查结果': S(zuo,'检查结果'),
      '机长答辩日期': S(zuo,'机长答辩日期'),
      '答辩情况': S(zuo,'答辩情况'),
      '二检通过日期': S(zc,'二检通过日期'),
      'A类机长时间': S(zc,'A类机长时间'),
      'A类机长起落': S(zc,'A类机长起落'),
      'A转C评估日期': S(zc,'A转C评估日期'),
      '检查结论': S(zc,'检查结论'),
      '机长情况备注': S(zc,'情况备注'),
      '是否满足检查需求': S(cls,'是否满足检查需求'),
      '首次满足报检条件日期': S(cls,'首次满足报检条件日期'),
      '申请检查日期': S(cls,'申请检查日期'),
      '等待检查天数': S(cls,'等待检查天数'),
      '报检检查日期': S(cls,'检查日期'),
      '带飞教员': S(cls,'带飞教员'),
      '升级-总时间': S(up,'总时间'),
      '升级-总起落': S(up,'总起落'),
      '升级-已补充时间': S(up,'已补充时间'),
      '升级-已补充起落': S(up,'已补充起落'),
      '升级-还需补充时间': S(up,'还需补充时间'),
      '升级-还需补充起落': S(up,'还需补充起落数'),
      '升级-最近检查日': S(up,'最近一次升级检查日期'),
      '升级-不通过情况': S(up,'不通过情况'),
      '升级-模拟机': S(up,'模拟机'),
      '升级-模拟机日期': S(up,'模拟机日期'),
      '升级-本场训练': S(up,'本场训练'),
      '升级-本场通过日': S(up,'本场训练通过日期'),
      '升级-情况备注': S(up,'情况备注'),
      '教员等级': S(tc,'教员等级'),
      '带飞对象1': S(tc,'固定带飞对象1'),
      '带飞对象2': S(tc,'固定带飞对象2'),
      '带飞对象3': S(tc,'固定带飞对象3'),
      '月均起落1': (MONTHLY(cls)[0]||''), '月均起落2': (MONTHLY(cls)[1]||''), '月均起落3': (MONTHLY(cls)[2]||'')
    };
    out.push(M_HEAD.map(h => row[h]===undefined ? '' : row[h]));
  });

  // 只在「重点带飞名单」里出现、主档没有的人（例如还没建档的教员），也要收进主表，否则一进主表就消失
  const have = new Set(out.slice(1).map(r=>String(r[M_HEAD.indexOf('姓名')]||'').trim()));
  T('重点带飞名单').forEach(t=>{
    const nm = String(t['姓名']||'').trim();
    if(!nm || have.has(nm)) return;
    have.add(nm);
    const row = {};
    row['姓名'] = nm;
    row['员工号'] = String(t['员工号']||'').trim();
    row['技术等级'] = String(t['教员等级']||'').trim();
    row['教员等级'] = String(t['教员等级']||'').trim();
    row['带飞对象1'] = String(t['固定带飞对象1']||'').trim();
    row['带飞对象2'] = String(t['固定带飞对象2']||'').trim();
    row['带飞对象3'] = String(t['固定带飞对象3']||'').trim();
    out.push(M_HEAD.map(h => row[h]===undefined ? '' : row[h]));
  });
  return out;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { computeEngine: computeEngine, masterToTables: masterToTables,
    tablesToMaster: tablesToMaster, M_HEAD: M_HEAD };
}
if (typeof window !== "undefined") {
  window.SZEngine = { computeEngine: computeEngine, masterToTables: masterToTables,
    tablesToMaster: tablesToMaster, M_HEAD: M_HEAD };
}
})(typeof globalThis !== "undefined" ? globalThis : this);
