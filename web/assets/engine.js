/* 规则引擎：把多张工作表算成看板要的 people / alertsAll / gaps / meta。
   同一份代码供 Node（tools/gen.js）和浏览器（web/assets/engine.js）共用：
   Node 端 require 本文件，浏览器端把它当普通脚本加载，挂到 window.SZEngine。
   输入 data = { 表名: [[表头...],[...]] }，与 data/work/dump.json 的 data 同构。 */
(function (root) {
"use strict";

/* 身份解析与引擎共用：Node 构建时 require，浏览器由 index.html 先行加载 identity.js。 */
const IDENT = (typeof module !== "undefined" && module.exports && typeof require === "function")
  ? require("./identity.js")
  : (root.SZIdentity || null);

/* 阶段模型与规划层：Node 构建时 require，浏览器由 index.html 在 engine 之前加载 lifecycle.js。 */
const LC = (typeof module !== "undefined" && module.exports && typeof require === "function")
  ? require("./lifecycle.js")
  : (root.SZLifecycle || null);
if(!LC) throw new Error("engine.js 需要 lifecycle.js 先加载");

/* 数据源里“最后一次更新时间”的识别：名册的更新时间 + 各工作表的最后修改/更新时间。
   页面底部“数据更新”取其中最新的一条，页面内与 Node 构建共用同一套规则。 */
const UPD_TIME_COL = /^(最后|最近)?(修改|更新)(时间|日期)$|^(填表|填报|填写|上报)时间$/;
const UPD_BY_COL = /^(最后)?(修改|更新)人$|^填表人$|^上报人$/;
function updTime(v){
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
function latestUpdate(people, raw){
  let best={at:null,by:'',src:''};
  const note=(at,by,src)=>{ if(at && (!best.at || at>best.at)) best={at,by:by||'',src:src||''}; };
  (people||[]).forEach(p=>note(p.modifiedAt, p.modifiedBy, '名册'));
  for(const name in (raw||{})){
    const sh=raw[name]; if(!sh) continue;
    let cols, body;
    if(Array.isArray(sh)){ if(sh.length<2) continue; cols=sh[0]||[]; body=sh.slice(1); }
    else { cols=sh.cols||(sh.rows&&sh.rows[0])||[]; body=sh.rows||[]; }
    if(!Array.isArray(cols)||!body.length) continue;
    const head=cols.map(x=>String(x===null||x===undefined?'':x).trim());
    const times=[], bys=[];
    head.forEach((h,i)=>{ if(UPD_TIME_COL.test(h)) times.push(i); if(UPD_BY_COL.test(h)) bys.push(i); });
    if(!times.length) continue;
    body.forEach(r=>{
      if(!r) return;
      let at=null, by='';
      times.forEach(i=>{ const t=updTime(r[i]); if(t && (!at || t>at)) at=t; });
      if(!at) return;
      for(const j of bys){
        const v=r[j];
        if(v===null||v===undefined) continue;
        const s=String(v).trim();
        if(s){ by=s; break; }
      }
      note(at,by,name);
    });
  }
  return best;
}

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
/* 本地日历日 → "YYYY-MM-DD"。不能用 toISOString：那是 UTC，
   在东八区 0–8 点会退回前一天（数据截至、24 个月年检、ETA 全跟着错一天）。 */
function ymd(d){ const z=x=>String(x).padStart(2,'0'); return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
function daysTo(dateStr){ if(!dateStr) return null; const t=new Date(dateStr+'T00:00:00'); return Math.round((t-TODAY)/86400000); }
function addMonthStr(dateStr,m){
  if(!dateStr) return null;
  const d=new Date(dateStr+'T00:00:00'); const day=d.getDate();
  d.setMonth(d.getMonth()+m); if(d.getDate()<day) d.setDate(0);
  return ymd(d);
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
function fmtToday(){ return ymd(TODAY); }
function addDays(dateStr,n){ if(!dateStr) return null; const d=new Date(dateStr+'T00:00:00'); return ymd(new Date(d.getTime()+n*86400000)); }
function ageFrom(birth, ref){ if(!birth) return null; const b=new Date(birth+'T00:00:00'); const r=ref?new Date(ref+'T00:00:00'):TODAY;
  let a=r.getFullYear()-b.getFullYear(); const md=(r.getMonth()-b.getMonth())||(r.getDate()-b.getDate()); if(md<0)a--; return a; }

/* ---------- 阶段映射：唯一来源 web/assets/lifecycle.js ---------- */
function stageOf(g){ return LC.stageOf(g); }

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

/* 资质梳理表：一行一人，列是各资质的“到期日”。这张表现在全空，但模型先接上，
   有数据即生效，没有数据就在页面上明确显示“缺哪一类”，不再用布尔值假装有资质。 */
const QUAL = table('人员运行资质梳理表');
const qualById = byId(QUAL);
const qualByName = new Map();
QUAL.forEach(r=>{ const n=String(r['姓名']||'').trim(); if(n) qualByName.set(n, r); });
const baseById = byId(base);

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
  const ageBroken = ageRaw !== '' && !(Number(ageRaw) > 15 && Number(ageRaw) < 70);
  const enLevel=String(r['英语等级']||'').replace('ICAO','').trim();
  const modBy = String(r['填表人']||r['修改人']||r['最后修改人']||'').trim();
  /* 同时出现多个时间列时取最新的那个（不能按列顺序取第一个非空） */
  const modAt = ['填表时间','修改时间','更新时间','最后修改时间']
    .map(k=>toDateTime(r[k])).filter(Boolean).sort().pop() || null;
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
    order:st.order, unit:String(r['所属班组']||'').trim(), birth, age, ageRaw, ageEst, ageBroken,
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

/* ---------- 资质长表（credential） ----------
   把“某人有某资质、何时到期、证据在哪”变成一行一条，而不是 9 个布尔。
   页面、规则、质量面板都读同一份 p.cred，避免三处各算一遍。 */
const CRED_DEFS = [
  { k:'MED',     label:'体检合格证',   col:'体检合格证有效期', clause:'5.2.2.2', months:12, kind:'expires', words:['体检'] },
  { k:'REC',     label:'复训',         col:'复训',             clause:'3.4.13.1', months:12, kind:'from', words:['定期复训','年度复训'] },
  { k:'EMERG',   label:'应急训练',     col:'应急训练',         clause:'3.4.10',   months:24, kind:'from', words:['应急','生存'] },
  { k:'DG',      label:'危险品训练',   col:'危险品',           clause:'训练大纲·危险品',  months:24, kind:'from', words:['危险品'] },
  { k:'SEASON',  label:'换季学习',     col:'换季学习',         clause:'公司换季要求', months:6, kind:'from', words:['换季'] },
  { k:'SEC',     label:'安保培训',     col:'安保培训',         clause:'训练大纲·安保',    months:24, kind:'from', words:['安保','保安'] },
  { k:'TRI',     label:'TRI 教员资格', col:'TRI（仅教员填写）', clause:'3.4.6.1',    months:36, kind:'from', words:['TRI','教员'] },
  { k:'CAPYEAR', label:'机长年度检查', col:'机长年度',         clause:'5.4.3.1',  months:12, kind:'from', words:['机长年度','航线检查'] },
  { k:'CRM',     label:'CRM 训练',     col:'CRM完成日期',      clause:'训练大纲·CRM',   months:24, kind:'from', words:['CRM','机组资源'] },
  { k:'PASS',    label:'护照',         col:'护照有效期',       clause:'证件管理',     months:120, kind:'expires', words:[] },
  { k:'PROF',    label:'熟练检查',     col:'熟练检查到期日',   clause:'3.4.13.2', months:6,  kind:'expires', words:['熟练检查'] },
  { k:'PBN',     label:'PBN 训练',     col:'PBN训练到期日',    clause:'训练大纲·PBN',   months:12, kind:'expires', words:['PBN','所需性能'] },
  { k:'LDG90',   label:'近期经历（90 天 3 起落）', col:'近期经历是否满足（90天3起落）', clause:'5.2.5.1', months:null, kind:'none', words:[] },
  { k:'TYPE',    label:'机型资格',     col:'机型资格（南航智行显示）', clause:'机型', months:null, kind:'none', words:[] }
];
function minusDay(dateStr){
  if(!dateStr) return null;
  const d=new Date(dateStr+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-1);
  return d.toISOString().slice(0,10);
}
function addMonthsDate(dateStr,months){
  if(!dateStr || !months) return null;
  const d=new Date(dateStr+'T00:00:00Z');
  const day=d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth()+months);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(day,last));
  return d.toISOString().slice(0,10);
}
function credState(days){
  if(days===null || days===undefined) return 'missing';
  if(days<0) return 'expired';
  if(days<=30) return 'red';
  if(days<=60) return 'amber';
  if(days<=90) return 'yellow';
  return 'valid';
}
function baseFor(p){
  if(!p) return null;
  if(p.id && baseById.get(p.id)) return baseById.get(p.id);
  for(const r of base){ if(String(r['姓名']||'').trim()===p.name) return r; }
  return null;
}
function qualFor(p){
  if(!p) return null;
  if(p.id && qualById.get(p.id)) return qualById.get(p.id);
  return qualByName.get(p.name) || null;
}
function buildCred(p){
  const q=qualFor(p), out=[], idx={};
  function put(it){ out.push(it); idx[it.k]=it; }
  function add(def, date, note, evidence, opt){
    const raw = date || null;
    let from=null, stated=null, calc=null, expires=null, basis='none', conflict=false;
    if(def.kind==='from'){
      from = raw;
      if(from && def.months){ calc = minusDay(addMonthsDate(from, def.months)); expires = calc; basis='computed'; }
    } else if(def.kind==='expires'){
      stated = raw; expires = raw; basis = raw ? 'stated' : 'none';
      if(raw && opt && opt.from){ from=opt.from; calc=minusDay(addMonthsDate(from, def.months)); if(calc && Math.abs(daysTo(calc)-daysTo(raw))>7) conflict=true; }
    } else {
      expires = raw; basis = raw ? 'stated' : 'none';
    }
    const days = expires ? daysTo(expires) : null;
    put({ k:def.k, label:def.label, clause:def.clause||'', months:def.months||null,
      from, stated, calc, expires, days, state:credState(days), applicable:true, basis, conflict,
      source:(opt&&opt.source)||def.source||'', evidence:evidence||'', note:note||'',
      confidence:(opt&&opt.confidence)||'high' });
  }
  function missing(def, why, source){
    put({ k:def.k, label:def.label, clause:def.clause||'', months:def.months||null,
      from:null, stated:null, calc:null, expires:null, days:null, state:'missing', applicable:true,
      basis:'none', conflict:false, source:source||def.source||'',
      evidence:why||'', note:'', confidence:'none' });
  }
  function notApplicable(def, why, source){
    put({ k:def.k, label:def.label, clause:def.clause||'', months:def.months||null,
      from:null, stated:null, calc:null, expires:null, days:null, state:'na', applicable:false,
      basis:'none', conflict:false, source:source||def.source||'',
      evidence:why||'', note:'未登记该资质，不产生到期预警', confidence:'none' });
  }
  function unverified(def, ev){
    put({ k:def.k, label:def.label, clause:def.clause||'', months:def.months||null,
      from:ev.date||null, stated:null, calc:null, expires:null, days:null, state:'unverified',
      basis:'unverified', conflict:false,
      source:'学习/检查记录·'+ev.source, evidence:(ev.title||'').slice(0,120),
      note:'课程/检查记录，需核对正式训练完成与有效期', confidence:'low' });
  }
  function courseHit(def){
    if(!def.words || !def.words.length) return null;
    const list=(p.events||[]).filter(function(e){
      if(e.type!=='study' && e.type!=='check') return false;
      const s=(e.title||'')+' '+(e.detail||'');
      return def.words.some(function(w){ return s.indexOf(w)>=0; });
    }).filter(function(e){ return !!e.date; });
    list.sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
    return list[0]||null;
  }
  // 英语：资质表 ICAO4有效期优先（补录模板回填后以它为准）；主档到期日作为回退
  const qEn = q ? toDate(q['ICAO4有效期']) : null;
  const enExp = qEn || p.enExp;
  if(enExp){
    add({k:'EN', label:'ICAO 英语'+(p.enLevel?' '+p.enLevel+' 级':''), clause:'CCAR-61部·语言能力', months:36,
      source:qEn?'人员运行资质梳理表·ICAO4有效期':'人员基础信息·英语到期日期'}, enExp, '', String(p.enLevel||''));
  } else if(p.enLevel){
    missing({k:'EN', label:'ICAO 英语 '+p.enLevel+' 级', clause:'CCAR-61部·语言能力', months:36,
      source:'人员基础信息·英语到期日期 / 资质表·ICAO4有效期'}, '有英语等级但到期日期为空');
  } else {
    notApplicable({k:'EN', label:'ICAO 英语', clause:'CCAR-61部·语言能力', months:36,
      source:'人员基础信息·英语等级/英语到期日期'}, '未登记 ICAO 英语等级');
  }
  CRED_DEFS.forEach(function(def){
    if(def.k==='TRI' && !p.isTeacher) return; // 非教员不建 TRI 记录，避免把“不涉及”误报成缺数据
    const src='人员运行资质梳理表·'+def.col;
    const v=q ? q[def.col] : undefined;

    // 1) 资质梳理表有值：最高置信
    if(def.col==='近期经历是否满足（90天3起落）'){
      const s=String(v||'').trim();
      if(/是|满足|Y/i.test(s)) put({k:'LDG90',label:def.label,clause:def.clause,months:null,
        from:null,expires:null,days:null,state:'valid',source:src,evidence:s,note:'',confidence:'high'});
      else if(/否|不满足|N/i.test(s)) put({k:'LDG90',label:def.label,clause:def.clause,months:null,
        from:null,expires:null,days:null,state:'expired',source:src,evidence:s,note:'表中标记为不满足',confidence:'high'});
      else missing(def, '资质表未填“是/否”；需最近 90 天起落明细', src);
      return;
    }
    if(def.col==='机型资格（南航智行显示）'){
      const s=String(v||'').trim();
      if(s) put({k:'TYPE',label:def.label,clause:def.clause,months:null,from:null,expires:null,days:null,
        state:'valid',source:src,evidence:s,note:'文本记录，无到期日',confidence:'high'});
      else {
        const zj=M.ZJ.get(p.id), actual=String((zj&&zj['实际机型'])||'').trim();
        if(actual) put({k:'TYPE',label:def.label,clause:def.clause,months:null,from:null,expires:null,days:null,
          state:'valid',source:'深圳基地总经历·实际机型',evidence:actual,note:'由基地总经历表回退，需与资质表核对',confidence:'medium'});
        else missing(def, '资质表与基地总经历都没有机型', src);
      }
      return;
    }

    const d=toDate(v);
    if(d){ add(def, d, '', '', {source:src}); return; }

    // 2) 跨表回退：学习记录/检查计划里能找到课程关键词，只作“待核”证据，不伪造到期日
    const ev=courseHit(def);
    if(ev){ unverified(def, ev); return; }

    // 3) 复训基准月：只能给出计划月份，不能当完成日期
    if(def.k==='REC'){
      const b=baseFor(p)||{};
      const m1=String(b['复训基准月1']||'').trim(), m2=String(b['复训基准月2']||'').trim();
      if(m1||m2){ missing(def, '未录实际完成日；主档基准月 '+[m1,m2].filter(Boolean).join(' / ')+'，应按基准月前后 1 个月安排', '人员基础信息·复训基准月'); return; }
    }
    missing(def, (q ? def.col+' 为空' : '人员运行资质梳理表无此人') + '；其他表无可核记录', src);
  });
  // 资质表没有“英语”列时，主档英语仍然进长表；ICAO4有效期作为补充证据
  p.cred=out;
  p.credIndex=idx;
  p.credMissing=out.filter(function(x){ return x.state==='missing'; }).map(function(x){ return x.k; });
  p.credUrgent=out.filter(function(x){ return x.state==='expired'||x.state==='red'; }).length;
  p.cred.sort(function(a,b){
    const an=a.days===null?1:0, bn=b.days===null?1:0;
    return an-bn || ((a.days===null?0:a.days)-(b.days===null?0:b.days)) || a.label.localeCompare(b.label,'zh');
  });
}

/* ---------- 风险/事件旁挂 ---------- */
function keyOf(p){ return p && (p.id ? String(p.id) : 'name:'+p.name); }
function openText(v){
  const s=String(v||'').trim();
  if(!s) return true;
  if(/未完成|未检查|未开展|未做|未关闭/.test(s)) return true;
  return !/完成|已检查|已做|是|√/.test(s);
}
function eventText(r, pairs){
  const out=[];
  (pairs||[]).forEach(function(pair){
    const v=String(r[pair[0]]||'').trim();
    if(v) out.push((pair[1]?pair[1]+'：':'')+v);
  });
  return out.join('；').slice(0,300);
}
const EVENT_DEFS = [
  { type:'check', label:'检查', table:'检查计划', cols:['涉及人员'],
    text:['检查内容','发现问题','好的方面','工作提示'], date:'检查日期',
    title:function(r){ return [r['检查形式'],r['检查组']].filter(Boolean).join(' / ') || '检查计划'; },
    detail:function(r){ return eventText(r,[['发现问题','发现问题'],['好的方面','好的方面'],['检查内容','检查内容']]); } },
  { type:'talk', label:'谈心', table:'谈心谈话记录', cols:['谈话对象','对象'],
    text:[], date:'日期',
    title:function(r){ return String(r['谈话具体原因']||r['谈话适用情形']||'谈心谈话'); },
    detail:function(r){ return eventText(r,[['谈话内容','谈话内容'],['谈话对象表态','对象表态']]); } },
  { type:'study', label:'学习', table:'学习记录', cols:['参加人员'],
    text:[], date:'日期',
    title:function(r){ return String(r['学习内容']||r['材料准备']||'学习记录'); },
    detail:function(r){ return eventText(r,[['材料准备','材料'],['学习形式','形式']]); } },
  { type:'incident', label:'事件', table:'事件复盘', cols:['左座','右座','观察员'],
    text:[], date:'日期',
    title:function(r){ return [r['事件'],r['航班号']].filter(Boolean).join(' / ') || '事件复盘'; },
    detail:function(r){ return eventText(r,[['事件概述','概述'],['总结复盘（个人）','个人复盘'],['总结复盘（分部）','分部复盘']]); } },
  { type:'assess', label:'考核', table:'分部考核记录', cols:['姓名'],
    text:[], date:'发生日期',
    title:function(r){ return String(r['事件描述']||r['考核依据']||'考核'); },
    detail:function(r){ return eventText(r,[['考核依据','依据'],['分类','分类'],['分值','分值'],['加减分','加减分']]); } },
  { type:'fnpt', label:'FNPT', table:'FNPT训练验证统计', cols:['姓名'],
    text:[], date:'验证日期', only:function(r){ return !!(String(r['完成情况']||r['完成情况1']||r['验证日期']||r['验证日期1']||'').trim()); },
    title:function(r){ return [r['记忆项目'],r['重大场景演练']].filter(Boolean).join(' / ') || 'FNPT 训练'; },
    detail:function(r){ return eventText(r,[['完成情况','完成'],['验证人','验证人']]); } },
  { type:'focus', label:'重点管控', table:'重点人员管控', cols:['姓名'],
    text:[], date:'进入时间',
    title:function(r){ return String(r['关注类别']||'重点人员管控'); },
    detail:function(r){ return eventText(r,[['关注级别','级别'],['具体原因','原因'],['管控措施','措施']]); } },
  { type:'mentor', label:'拜师', table:'副驾驶拜师', cols:['姓名'],
    text:[], date:null,
    title:function(r){ return '拜师：'+(String(r['师父姓名']||'').trim()||'未填'); },
    detail:function(r){ return eventText(r,[['技术等级','技术等级']]); } }
];

function attachEvents(people){
  const ident = IDENT ? IDENT.build(people) : null;
  const byKey = new Map();
  people.forEach(function(p){ byKey.set(keyOf(p), []); });
  const joinOut = [];
  if(!ident){ return joinOut; }

  EVENT_DEFS.forEach(function(def){
    const rows = table(def.table);
    let considered=0, matchedRows=0, ambiguousRows=0;
    const peopleSet=new Set(), methods={}, samples=[];
    rows.forEach(function(r){
      if(def.only && !def.only(r)) return;
      considered++;
      const all = ident.resolveRow(r, def.cols);
      let hits = all.filter(function(h){ return !h.ambiguous; });
      // 检查计划的“涉及人员”大多空着，正文里却写了人名：只对检查计划做正文补扫
      if(!hits.length && def.text && def.text.length){
        let scanned=[];
        def.text.forEach(function(c){
          if(!r[c]) return;
          scanned = scanned.concat(ident.scan(r[c]).filter(function(h){ return !h.ambiguous; }));
        });
        if(scanned.length) hits = scanned;
      }
      if(!hits.length){
        if(all.some(function(h){ return h.ambiguous; })) ambiguousRows++;
        if(samples.length<3){
          const s=def.cols.map(function(c){ return String(r[c]||'').trim(); }).filter(Boolean).join(' / ');
          if(s) samples.push(s.slice(0,80));
        }
        return;
      }
      matchedRows++;
      const seen=new Set();
      hits.forEach(function(h){
        const key=keyOf(h.person);
        if(seen.has(key)) return;
        seen.add(key);
        peopleSet.add(key);
        methods[h.method]=(methods[h.method]||0)+1;
        const list=byKey.get(key); if(!list) return;
        const date = def.date ? toDate(r[def.date]) : null;
        list.push({ type:def.type, label:def.label, date:date||'',
          title:def.title(r), detail:def.detail(r), source:def.table, method:h.method });
      });
    });
    joinOut.push({ table:def.table, column:def.cols.join(' / '), rows:considered,
      matched:matchedRows, unmatched:considered-matchedRows, people:peopleSet.size,
      ambiguous:ambiguousRows, byMethod:methods, samples:samples });
  });

  people.forEach(function(p){
    const list=byKey.get(keyOf(p))||[];
    list.sort(function(a,b){ return (b.date||'').localeCompare(a.date||'') || a.label.localeCompare(b.label,'zh'); });
    p.events=list.slice(0,60);
    p.eventCount=list.length;
  });
  return joinOut;
}

function attachRisk(people){
  const ident = IDENT ? IDENT.build(people) : null;
  const rectify=new Map(), focus=new Map(), check=new Map();
  function push(map, h, obj){
    const k=keyOf(h.person); if(!map.has(k)) map.set(k,[]);
    map.get(k).push(obj);
  }
  if(ident){
    table('分部整改帮扶记录').forEach(function(r){
      const due=toDate(r['整改期限']); if(!due || due<'2000-01-01') return;
      if(!openText(r['是否关闭'])) return;
      ident.resolveRow(r,['人员']).filter(function(h){return !h.ambiguous;}).forEach(function(h){
        push(rectify,h,{due:due,text:String(r['问题']||r['整改措施']||'').slice(0,120)});
      });
    });
    table('重点人员管控').forEach(function(r){
      const exit=toDate(r['最早退出时间']); if(!exit || exit<'2000-01-01') return;
      ident.resolveRow(r,['姓名']).filter(function(h){return !h.ambiguous;}).forEach(function(h){
        push(focus,h,{due:exit,level:String(r['关注级别']||''),category:String(r['关注类别']||''),text:String(r['具体原因']||'').slice(0,120)});
      });
    });
    table('检查计划').forEach(function(r){
      const due=toDate(r['检查日期']); if(!due || due<'2000-01-01') return;
      if(!openText(r['完成情况'])) return;
      let hits=ident.resolveRow(r,['涉及人员']).filter(function(h){return !h.ambiguous;});
      if(!hits.length){
        let scanned=[];
        ['检查内容','发现问题','好的方面','工作提示'].forEach(function(c){
          if(r[c]) scanned=scanned.concat(ident.scan(r[c]).filter(function(h){return !h.ambiguous;}));
        });
        hits=scanned;
      }
      const seen=new Set();
      hits.forEach(function(h){
        const k=keyOf(h.person); if(seen.has(k)) return; seen.add(k);
        push(check,h,{due:due,text:String(r['检查形式']||'检查计划')});
      });
    });
  }
  function first(map,k){
    const list=(map.get(k)||[]).filter(function(x){return x.due;}).sort(function(a,b){return a.due<b.due?-1:1;});
    return list[0]||null;
  }
  people.forEach(function(p){
    const k=keyOf(p);
    const rf=first(rectify,k), fo=first(focus,k), ck=first(check,k);
    p.risk={
      rectifyDue:rf?rf.due:null, rectifyOpen:!!rf, rectifyText:rf?rf.text:'',
      focusExit:fo?fo.due:null, focusLevel:fo?fo.level:'', focusCategory:fo?fo.category:'', focusText:fo?fo.text:'',
      checkPlanDue:ck?ck.due:null, checkPlanOpen:!!ck, checkPlanText:ck?ck.text:''
    };
  });
}

/* 飞行经历：近期经历、180 天未执行航线、A1 每月 10 小时。
   这些是“时间段内有没有飞”的要求，和资质监控不是一回事，单独放 p.exp。
   当前表里没有“最近一次飞行日期”列时，不猜，直接标 null 让页面提示缺哪张表。 */
function attachExp(p){
  const b=baseFor(p)||{};
  const zj=M.ZJ.get(p.id)||{};
  const keys=['最近飞行日期','最后飞行日期','上次飞行日期','最近一次飞行日期','近期经历日期'];
  let last=null;
  keys.forEach(function(k){
    const d=toDate(b[k])||toDate(zj[k]);
    if(d && (!last || d>last)) last=d;
  });
  const days=last?-daysTo(last):null;
  const lc=p.credIndex&&p.credIndex.LDG90;
  const ldg90=lc?lc.state:null;
  const monthly=num(b['本月飞行时间']) ?? num(b['当月飞行时间']) ?? num(b['近30天飞行时间']);
  const isCap=!!(p.stage && p.stage.indexOf('CAP_')===0);
  const route180=isCap ? (days===null?null:days>=180) : null;
  p.exp={
    lastFlight:last, daysSinceFlight:days,
    ldg90:ldg90, ldg90Met:ldg90==='valid'?true:(ldg90==='expired'?false:null),
    monthly10h:monthly, monthly10hMet:monthly===null?null:monthly>=10,
    totalH:p.totalH, totalLdg:p.totalLdg,
    route180:route180, route180Met:route180===null?null:!route180,
    source:last?'人员基础信息/基地总经历·最近飞行日期':'表内无最近一次飞行日期'
  };
}


/* 顺序很重要：先把事件挂到人，资质回退才能读 p.events；
   再把事件/主档里的飞行日期整理成 p.exp；最后才让规划层解释。 */
attachRisk(people);
const joins = attachEvents(people);
people.forEach(function(p){ buildCred(p); attachExp(p); });

/* 规划层：把已经算好的事实（items/cred/exp/risk/pipe）解释成“下一站、卡点、下一动作”。
   这一段只读不写，规则层仍然只看事实，避免“规划结论”反过来影响预警。 */
const todayStr = fmtToday();
people.forEach(function(p){ p.plan = LC.plan(p, { today: todayStr }); });
const planStats = LC.portfolio(people);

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
    const contributors=new Set(stamped.map(x=>x.modifiedBy).filter(Boolean));
    /* “数据更新”取数据源里所有“最后修改/更新时间”中最新的那一条：
       名册里的更新时间，加上其它工作表里的最后修改时间/更新时间/填表时间，
       谁最新用谁（同一行有多个时间列时取该行较新的值）。 */
    const upd=latestUpdate(people, data);
    return { today:fmtToday(), total:people.length, builtAt,
      updatedAt: upd.at || builtAt,
      updatedBy: upd.at ? (upd.by || "未记录") : "脚本",
      updatedSource: upd.at ? upd.src : "",
      updatedCount: contributors.size,
      updatedPeople: stamped.length,
      source:"填表人" };
  })(),
  people, alertsAll, stageCount, gaps, staleList, joins, planStats,
  sheets:Object.keys(data).length
};
  return out;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { computeEngine: computeEngine, latestUpdate: latestUpdate };
}
if (typeof window !== "undefined") {
  window.SZEngine = { computeEngine: computeEngine, latestUpdate: latestUpdate };
}
})(typeof globalThis !== "undefined" ? globalThis : this);
