"use strict";
if(!window.DATA){
  document.body.innerHTML = '<div style="max-width:560px;margin:14vh auto;padding:26px 28px;border:1px solid #e5ebf2;border-radius:14px;background:#fff;font:14px/1.8 \'PingFang SC\',\'Microsoft YaHei\',sans-serif;color:#0f1f2e;box-shadow:0 18px 40px -28px rgba(9,26,42,.5)">'+
    '<div style="font-size:17px;font-weight:700;margin-bottom:8px">没有读到数据文件</div>'+
    '<div style="color:#5b6f82"><b>data\build\data.js</b> 缺失或内容损坏，页面无法渲染。请在仓库根目录运行 <b>tools\更新台账.ps1</b> 重新生成，再刷新此页。</div></div>';
  throw new Error("data.js missing or broken");
}
const D = window.DATA;
const $ = s => document.querySelector(s);
const el = (t, cls, html) => { const e=document.createElement(t); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; };

const NEXT = {
  STU:"A1 类副驾驶（初始训练后）",
  CP_A1:"A2 类副驾驶（自动晋级）",
  CP_A2:"B 类副驾驶（晋级检查）",
  CP_B:"C 类副驾驶（晋级检查）",
  CP_C:"D 类副驾驶（晋级检查）",
  CP_D:"E 类副驾驶（升级训练）",
  CP_E:"巡航机长（Z）",
  CAP_Z:"A 类机长（首聘聘任）",
  CAP_A:"C 类机长",
  CAP_C:"D 类机长",
  CAP_D:"E 类机长",
  CAP_E:"F 类机长 / 教员",
  CAP_F:"教员通道",
  INS:"—",
  UNK:"—"
};
const STAGE_ORDER = ["STU","CP_A1","CP_A2","CP_B","CP_C","CP_D","CP_E","CAP_Z","CAP_A","CAP_C","CAP_D","CAP_E","CAP_F","INS","UNK"];
const STAGE_LABEL = {
  STU:"学员", CP_A1:"A1 类副驾驶", CP_A2:"A2 类副驾驶", CP_B:"B 类副驾驶", CP_C:"C 类副驾驶",
  CP_D:"D 类副驾驶", CP_E:"E 类副驾驶", CAP_Z:"巡航机长（Z）", CAP_A:"A 类机长", CAP_C:"C 类机长",
  CAP_D:"D 类机长", CAP_E:"E 类机长", CAP_F:"F 类机长", INS:"教员", UNK:"未填等级"
};
const byId = new Map(D.people.map(p=>[p.id || p.name, p]));

/* 表格外包一层滚动容器：表头吸附与操作列右侧吸附都在这一层生效 */
(function wrapTables(){
  [].forEach.call(document.querySelectorAll(".card > table"), function(t){
    const box=document.createElement("div");
    box.className="tbox";
    t.parentNode.insertBefore(box,t);
    box.appendChild(t);
  });
})();

/* ---------- 本地晋级演示（只改本页显示，不写云端） ---------- */
const OV_KEY = "szw5_stage_overrides_v1";
function loadOv(){ try{ return JSON.parse(localStorage.getItem(OV_KEY)||"{}"); }catch(e){ return {}; } }
function saveOv(o){ try{ localStorage.setItem(OV_KEY, JSON.stringify(o)); }catch(e){} }

/* 轻提示（替代 alert/confirm）：可带一个「撤销」按钮，跨刷新保留 */
const UNDO_KEY="szw5_undo_v1", SCROLL_KEY="szw5_scroll_v1";
function showToast(msg, actLabel, onAct, ms){
  let box=document.getElementById("toast");
  if(!box){ box=el("div",""); box.id="toast"; document.body.appendChild(box); }
  box.innerHTML="";
  const span=el("span","tmsg"); span.textContent=msg; box.appendChild(span);
  if(actLabel){
    const b=el("button","tact",actLabel);
    b.onclick=()=>{ box.classList.remove("on"); if(onAct) onAct(); };
    box.appendChild(b);
  }
  box.classList.add("on");
  clearTimeout(showToast._t);
  showToast._t=setTimeout(()=>box.classList.remove("on"), ms||9000);
}
/* 记下撤销信息并带着滚动位置刷新，回来后弹提示 */
function reloadWithUndo(undo, msg, actLabel){
  try{
    sessionStorage.setItem(UNDO_KEY, JSON.stringify(undo));
    sessionStorage.setItem(SCROLL_KEY, String(window.scrollY||0));
  }catch(e){}
  location.reload();
}
function restoreSession(){
  let sc=null, raw=null;
  try{ sc=sessionStorage.getItem(SCROLL_KEY); raw=sessionStorage.getItem(UNDO_KEY);
       sessionStorage.removeItem(SCROLL_KEY); sessionStorage.removeItem(UNDO_KEY); }catch(e){}
  if(sc!==null) setTimeout(()=>window.scrollTo(0, +sc||0), 60);
  if(!raw) return;
  let u=null; try{ u=JSON.parse(raw); }catch(e){ return; }
  showToast(u.msg||"已更新", "撤销", ()=>{
    if(u.all) saveOv(u.all);
    else {
      const ov=loadOv();
      if(u.prev) ov[u.id]=u.prev; else delete ov[u.id];
      saveOv(ov);
    }
    sessionStorage.setItem(SCROLL_KEY, String(window.scrollY||0));
    location.reload();
  });
}
const OV = loadOv();

const STAGE_LABEL_MAP = {
  CP_A1:"A1 类副驾驶", CP_A2:"A2 类副驾驶", CP_B:"B 类副驾驶", CP_C:"C 类副驾驶",
  CP_D:"D 类副驾驶", CP_E:"E 类副驾驶", CAP_Z:"巡航机长（Z）", CAP_A:"A 类机长",
  CAP_C:"C 类机长", CAP_D:"D 类机长", CAP_E:"E 类机长", CAP_F:"F 类机长（高阶）"
};
const AUTO_STAGES = { CP_A1:true };

/* 每个阶段的下一级门槛（用人员自身字段估算，进入新阶段后本阶段计数从 0 起） */
function reqOf(stage, p){
  const I = (n, cur, need, u) => ({n, cur, need, u});
  switch(stage){
    case "CP_A1": return {next:"CP_A2", auto:true, items:[
      I("本阶段起落", p.stageLdg, 4, "个"), I("人工飞行", p.stageMan, 24, "分钟"), I("本阶段经历", p.stageH, 25, "h")]};
    case "CP_A2": return {next:"CP_B", items:[
      I("本机型经历", p.totalH, 300, "h"), I("本阶段起落", p.stageLdg, 30, "个")]};
    case "CP_B": return {next:"CP_C", items:[
      I("本机型经历", p.totalH, 600, "h"), I("本阶段起落", p.stageLdg, 100, "个")]};
    case "CP_C": return {next:"CP_D", items:[
      I("本机型经历", p.totalH, 1500, "h"), I("本阶段起落", p.stageLdg, 200, "个")]};
    case "CP_D": return {next:"CP_E", items:[]};
    case "CP_E": return {next:"CAP_Z", items:[]};
    case "CAP_Z": return {next:"CAP_A", items:[
      I("左座 25 小时", p.capH, 25, "h"), I("左座 4 起落", p.capLdg, 4, "个")]};
    case "CAP_A": return {next:"CAP_C", items:[
      I("本机型机长经历", p.capH ?? p.stageH, 100, "h")]};
    case "CAP_C": return {next:"CAP_D", items:[
      I("本机型机长经历", p.capH ?? p.stageH, 500, "h")]};
    case "CAP_D": return {next:"CAP_E", items:[
      I("本机型机长经历", p.capH ?? p.stageH, 1000, "h"), I("本机型机长起落", p.capLdg ?? p.stageLdg, 500, "个")]};
    case "CAP_E": return {next:"CAP_F", items:[
      I("授权操纵起落", p.capLdg ?? p.stageLdg, 250, "个")]};
    default: return {next:null, items:[]};
  }
}

/* 进度：未晋级的人按表内 items 现算，晋级过的人按新阶段门槛重算 */
const NEXT_KEY = {
  CP_A1:"CP_A2", CP_A2:"CP_B", CP_B:"CP_C", CP_C:"CP_D", CP_D:"CP_E", CP_E:"CAP_Z",
  CAP_Z:"CAP_A", CAP_A:"CAP_C", CAP_C:"CAP_D", CAP_D:"CAP_E", CAP_E:"CAP_F"
};
const MIN_NUM = { CAP_C:2, CAP_D:2, CAP_E:2, CAP_F:2 };
function numRatio(items){
  const nums = (items||[]).filter(i=>typeof i.need==="number" && i.need>0 && i.cur!==null && i.cur!==undefined && !i.final);
  if(!nums.length) return null;
  return Math.min(...nums.map(i=>Math.min(1, Number(i.cur)/i.need)));
}
function progressOf(p){
  if(OV[p.id]){
    const r = reqOf(p.stage, p);
    const ratio = numRatio(r.items);
    return {next:r.next, auto:!!r.auto, ratio, blocked:false, items:r.items, isNew:true};
  }
  const items = p.items || [];
  const nonFinal = items.filter(i=>!i.final);
  const nums = nonFinal.filter(i=>typeof i.need==="number" && i.need>0 && i.cur!==null && i.cur!==undefined);
  const ratio = nums.length >= (MIN_NUM[p.stage]||2)
    ? Math.min(...nums.map(i=>Math.min(1, Number(i.cur)/i.need))) : null;
  const blocked = nonFinal.some(i=>i.met===false);
  return {next:NEXT_KEY[p.stage]||null, auto:AUTO_STAGES[p.stage]===true, ratio, blocked, items, isNew:false};
}

function pbarHTML(pr){
  const ratio = pr && pr.ratio;
  if(ratio===null||ratio===undefined) return '<span class="src">—</span>';
  const pct = Math.round(ratio*100);
  const cls = pct>=100 ? "full" : (pct>=70 ? "warn" : "");
  let extra = "";
  if(pr.auto) extra += ' <span class="tag t-brand" style="padding:0 6px">自动</span>';
  return '<span class="bar '+cls+'"><i style="width:'+Math.min(100,pct)+'%"></i></span>'+
         '<span class="bar-txt">'+pct+'%</span>'+extra;
}

/* 还差哪些条件：检查/课程未过（met===false）的那几项 */
function unmetOf(pr){ return (pr.items||[]).filter(i=>i.met===false && !i.final); }

function advanceBtnHTML(p){
  const pr = progressOf(p);
  if(!pr.next) return '<span class="src">—</span>';
  const full = pr.ratio!==null && pr.ratio>=1;
  if(!full) return '<button class="advbtn" disabled>未达标</button>';
  const un = unmetOf(pr);
  if(un.length){
    const tip = "还差："+un.map(i=>i.name).join("；");
    return '<button class="advbtn" disabled title="'+tip+'">待补 '+un.length+' 项</button>';
  }
  const label = pr.auto ? "晋级" : "确认晋级";
  return '<button class="advbtn on" onclick="event.stopPropagation();advancePerson(\''+ (p.id||p.name) +'\')">'+label+'</button>';
}

function advancePerson(key){
  const p = byId.get(key) || D.people.find(x=>x.name===key);
  if(!p) return;
  const pr = progressOf(p);
  if(!pr.next){ showToast("已经是最高阶段了"); return; }
  const nextLabel = STAGE_LABEL_MAP[pr.next] || pr.next;
  const ov = loadOv();
  const prev = ov[p.id] || null;
  ov[p.id] = {stage: pr.next, since: new Date().toISOString().slice(0,10)};
  saveOv(ov);
  /* 不再弹 confirm 打断，直接落盘并在刷新后用一条提示给出「撤销」 */
  reloadWithUndo({id:p.id, prev, msg:p.name+" → "+nextLabel+" 已记录（仅本页演示）"});
}

function resetOverrides(){
  const ov = loadOv();
  const n = Object.keys(ov).length;
  if(!n){ showToast("当前没有演示数据"); return; }
  saveOv({});
  reloadWithUndo({all:ov, msg:"已清除 "+n+" 条本地晋级演示"});
}

/* 套用覆盖：晋级后本阶段计数归零，起算日改为今天 */
(function applyOv(){
  Object.keys(OV).forEach(id=>{
    const p = byId.get(id);
    if(!p) return;
    const o = OV[id];
    p.stage = o.stage;
    p.stageLabel = STAGE_LABEL_MAP[o.stage] || o.stage;
    p.stageSince = o.since;
    p.sinceSrc = "本地演示";
    p.stageH = 0; p.stageLdg = 0; p.stageMan = 0;
    p.capH = 0; p.capLdg = 0;
    p.advanced = true;
    p.order = STAGE_ORDER_ORDER(o.stage);
    const CTL = { CP_A1:120, CP_A2:450, CP_B:540, CP_C:540, CP_D:null, CP_E:null };
    p.pipe = { stage:o.stage, ctl:CTL[o.stage]??null, ctlName:(CTL[o.stage]?"分部内控线":"按升级通道节奏"),
      used:0, ctlLeft:(CTL[o.stage]??null), gap:0, need:null, avg:null, eta:null, report:null };
  });
  function STAGE_ORDER_ORDER(s){ return ["STU","CP_A1","CP_A2","CP_B","CP_C","CP_D","CP_E","CAP_Z","CAP_A","CAP_C","CAP_D","CAP_E","CAP_F","INS","UNK"].indexOf(s); }
})();


const _updAt = D.meta.updatedAt || D.meta.today;
const _updBy = D.meta.updatedBy || "脚本";
const _updCnt = D.meta.updatedCount || 0;
$("#updatedAt").textContent = _updAt;
$("#total").textContent = D.meta.total;
if($("#updatedBy")) $("#updatedBy").textContent = _updBy;
if($("#updatedCount")) $("#updatedCount").textContent = _updCnt;
if($("#updatedAt2")) $("#updatedAt2").textContent = _updAt;
if($("#total2")) $("#total2").textContent = D.meta.total;

/* ---------- 工具 ---------- */
function ratioOf(p){
  const nums = (p.items||[]).filter(i=>typeof i.need==="number" && i.need>0 && i.cur!==null && i.cur!==undefined);
  if(!nums.length) return null;
  return Math.min(...nums.map(i=>Math.min(1, (Number(i.cur)||0)/i.need)));
}
function nearestAlert(p){
  const a=(p.alerts||[]).slice().sort((x,y)=>(x.days??9999)-(y.days??9999));
  return a[0]||null;
}
function dayTxt(d){ if(d===null||d===undefined) return "—"; return d<0?`逾期 ${-d} 天`:`剩 ${d} 天`; }
function lvTag(lv){ const m={red:"t-red",amber:"t-amber",yellow:"t-yellow"}; return m[lv]||"t-slate"; }
function metCell(i){
  if(i.met===null||i.met===undefined) return `<span class="tag t-slate">待回填</span>`;
  if(i.met===true) return `<span class="tag t-green">满足</span>`;
  return `<span class="tag t-amber">未满足</span>`;
}


/* ---------- 图标 ---------- */
const SV = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(extra||"")+d+'</svg>';
const ICON = {
  grid:  SV('<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>'),
  users: SV('<path d="M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H6.4A3.4 3.4 0 0 0 3 18.4V20"/><circle cx="9.5" cy="8" r="3.4"/><path d="M21 20v-1.6a3.4 3.4 0 0 0-2.6-3.3"/><path d="M15.6 4.7a3.4 3.4 0 0 1 0 6.6"/>'),
  rocket:SV('<path d="M13.5 3.6c3.2 1 5 3.9 5.3 7.2.2 2-.4 4-1.4 5.6l-4.6-1.2-3.4-3.4-1.2-4.6c1.7-1 3.6-1.6 5.3-1.6z"/><path d="M8.6 15.4 4 20"/><circle cx="14.4" cy="9.6" r="1.5"/>'),
  shield:SV('<path d="M12 3.2 5 6v5.4c0 4.2 2.9 7.6 7 9.4 4.1-1.8 7-5.2 7-9.4V6l-7-2.8z"/><path d="m9.2 12 2 2 3.6-4"/>'),
  cap:   SV('<path d="M3 9.6 12 5l9 4.6-9 4.6-9-4.6z"/><path d="M7 11.8V16c0 1.6 2.2 3 5 3s5-1.4 5-3v-4.2"/>'),
  list:  SV('<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
  pulse: SV('<path d="M3 12h4l2.5-6 4 13 3-7h4.5"/>'),
  alert: SV('<path d="M12 4.5 3.8 19h16.4L12 4.5z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".9"/>'),
  clock: SV('<circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.8"/>'),
  check: SV('<circle cx="12" cy="12" r="8.2"/><path d="m8.4 12.2 2.4 2.4 4.6-5"/>'),
  file:  SV('<path d="M14 3.5H7.5A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V7.5L14 3.5z"/><path d="M14 3.8V8h4"/>'),
  gear:  SV('<circle cx="12" cy="12" r="3.1"/><path d="M12 2.4v2.6M12 19v2.6M4.2 4.2l1.9 1.9M17.9 17.9l1.9 1.9M2.4 12H5M19 12h2.6M4.2 19.8l1.9-1.9M17.9 6.1l1.9-1.9"/>')
};

/* ---------- 导航与路由 ---------- */
const VIEWS = [
  {k:"overview", g:"总览",     t:"概览",       icon:"grid",   s:"预警与总体分布"},
  {k:"fo",       g:"晋升监控", t:"副驾驶晋升", icon:"users",  s:"A1 → A2 → B → C → D，内控线、起落缺口与报检"},
  {k:"upg",      g:"晋升监控", t:"拟升级机长", icon:"rocket", s:"D 类 → 升级训练 → E 类左座 → 巡航机长 → 待首聘"},
  {k:"cap",      g:"晋升监控", t:"机长晋升",   icon:"shield", s:"A 类 → C → D → E → F，含转类期限与经历门槛"},
  {k:"ins",      g:"晋升监控", t:"教员资格",   icon:"cap",    s:"资格链、带飞对象与资格期限"},
  {k:"roster",   g:"人员",     t:"全员台账",   icon:"list",   s:"筛选任意人员，点开看条件清单与原始字段"},
  {k:"audit",    g:"数据",     t:"数据体检",   icon:"pulse",  s:"缺哪些字段，影响哪些判断"},
  {k:"config",   g:"数据",     t:"配置",       icon:"gear",   s:"绑定数据源、导入表格、调整字段映射"}
];
function labelCells(){
  document.querySelectorAll("table").forEach(tb=>{
    const hs=[].slice.call(tb.querySelectorAll("thead th")).map(th=>th.textContent.replace(/\s+/g," ").trim());
    tb.querySelectorAll("tbody tr").forEach(tr=>{
      [].slice.call(tr.children).forEach((td,i)=>{
        if(hs[i] && !td.getAttribute("data-label")) td.setAttribute("data-label", hs[i]);
      });
    });
    // 操作列标记出来，供 CSS 吸附到右侧
    const act = hs.indexOf("操作");
    if(act > -1){
      const th = tb.querySelectorAll("thead th")[act];
      if(th) th.classList.add("actcol");
      tb.querySelectorAll("tbody tr").forEach(tr=>{
        const td = tr.children[act];
        if(td) td.classList.add("actcol");
      });
    }
    // 表头可排序标记 + 恢复上次排序（表是重新渲染的，排序状态放在 SORTS 里）
    [].forEach.call(tb.querySelectorAll("thead th"), (th,i)=>{
      th.dataset.idx = i;
      if(!/操作|展开/.test(th.textContent||"")) th.classList.add("sortable");
    });
    if(tb.id) applySort(tb);
    cardTrim();
  });
}
function navCount(k){
  if(k==="overview") return {v:D.alertsAll.filter(a=>a.lv==="red").length, hot:true};
  if(k==="fo")   return {v:D.people.filter(p=>["CP_A1","CP_A2","CP_B","CP_C","CP_D"].includes(p.stage)).length};
  if(k==="upg")  return {v:D.people.filter(p=>["CP_D","CP_E","CAP_Z"].includes(p.stage)).length};
  if(k==="cap")  return {v:D.people.filter(p=>["CAP_A","CAP_C","CAP_D","CAP_E","CAP_F"].includes(p.stage)).length};
  if(k==="ins")  return {v:D.people.filter(p=>p.isTeacher).length, hot:D.people.some(p=>p.isTeacher&&p.status.key==="missing")};
  if(k==="roster")return {v:D.meta.total};
  if(k==="audit") return {v:D.gaps.length};
  if(k==="config") return null;
  return null;
}
function buildNav(){
  const nav=document.querySelector("#nav");
  let lastG = null;
  VIEWS.forEach(v=>{
    if(v.g && v.g !== lastG){
      nav.appendChild(el("div","ngroup", v.g));
      lastG = v.g;
    }
    const c=navCount(v.k);
    const btn=el("button","navi", '<span class="ic">'+(ICON[v.icon]||ICON.grid)+'</span><span class="tx">'+v.t+'</span>'+
      (c? '<span class="b'+(c.hot&&c.v>0?" hot":"")+'">'+c.v+'</span>':""));
    btn.onclick=()=>{ location.hash="#/"+v.k; };
    btn.dataset.k=v.k;
    nav.appendChild(btn);
  });
}
function route(){
  let k=(location.hash||"").replace(/^#\/?/,"");
  if(!VIEWS.some(v=>v.k===k)) k="overview";
  VIEWS.forEach(v=>{
    const sec=document.querySelector("#v-"+v.k);
    if(sec) sec.classList.toggle("on", v.k===k);
    [].forEach.call(document.querySelectorAll('.navi[data-k="'+v.k+'"]'), b=>b.classList.toggle("on", v.k===k));
  });
  const cur=VIEWS.filter(v=>v.k===k)[0];
  document.querySelector("#viewTitle").textContent=cur.t;
  document.querySelector("#viewSub").textContent=cur.s;
  const gk = PROMO_KEYS.indexOf(k)>=0 ? "promo" : (k==="audit" ? "data" : k);
  [].forEach.call(document.querySelectorAll('#mnav .navi'), b=>b.classList.toggle("on", b.dataset.g===gk));
  closeMore();
  labelCells();
  window.scrollTo({top:0});
  document.title=cur.t+" · 飞行员资质台账";
}
/* ---------- 手机端底部导航：概览 / 晋升 / 全员台账 / 数据 ---------- */
const PROMO_KEYS=["fo","upg","cap","ins"];
const MNAV=[
  {k:"overview", t:"概览",     icon:"grid",   go:"overview"},
  {k:"promo",    t:"晋升",     icon:"rocket", items:PROMO_KEYS},
  {k:"roster",   t:"全员台账", icon:"list",   go:"roster"},
  {k:"data",     t:"数据",     icon:"pulse",  items:["audit","config"]}
];
function promoAlert(){
  const P=D.people;
  const foOver=P.filter(p=>["CP_A1","CP_A2","CP_B","CP_C","CP_D"].includes(p.stage)&&p.pipe&&p.pipe.ctlLeft!==null&&p.pipe.ctlLeft<0).length;
  const upgHot =P.filter(p=>["CP_D","CP_E","CAP_Z"].includes(p.stage)&&p.upg&&(p.upg.times??0)>=2).length;
  const capHot =P.filter(p=>["CAP_A","CAP_C","CAP_D","CAP_E","CAP_F"].includes(p.stage)&&p.toC&&p.toC.left180!==null&&p.toC.left180<=90).length;
  const insMiss=P.filter(p=>p.isTeacher&&p.status.key==="missing").length;
  return foOver+upgHot+capHot+insMiss;
}
function buildMNav(){
  const bar=document.querySelector("#mnav");
  if(!bar||bar.children.length) return;
  MNAV.forEach(g=>{
    let cnt=null, hot=false;
    if(g.go){ const c=navCount(g.go); if(c){ cnt=c.v; hot=!!c.hot; } }
    else if(g.k==="promo"){ cnt=promoAlert(); hot=true; }
    else if(g.k==="data"){ cnt=D.gaps.filter(x=>x.total>0).length; }
    const b=el("button","navi",
      '<span class="ic">'+(ICON[g.icon]||ICON.grid)+'</span>'+
      '<span class="tx">'+g.t+'</span>'+
      (cnt?'<span class="b'+(hot&&cnt>0?" hot":"")+'">'+cnt+'</span>':""));
    b.dataset.g=g.k;
    b.onclick=()=>{ if(g.go) location.hash="#/"+g.go; else openSheet(g); };
    bar.appendChild(b);
  });
}
function openSheet(g){
  let sh=document.querySelector("#moreSheet");
  if(!sh){ sh=el("div",""); sh.id="moreSheet"; document.body.appendChild(sh); }
  const list=g.items.map(k=>VIEWS.filter(v=>v.k===k)[0]).filter(Boolean);
  sh.innerHTML='<div class="msmask"></div><div class="msp"><div class="msh">'+g.t+'</div>'+
    list.map(v=>{
      const c=navCount(v.k);
      return '<button class="msi" data-k="'+v.k+'">'+
        '<span class="ic">'+(ICON[v.icon]||ICON.grid)+'</span>'+
        '<span class="mt"><b>'+v.t+'</b><i>'+v.s+'</i></span>'+
        (c&&c.v?'<span class="mc'+(c.hot&&c.v>0?" hot":"")+'">'+c.v+'</span>':"")+
      '</button>';
    }).join("")+'</div>';
  sh.classList.add("on");
  const mask=sh.querySelector(".msmask"); if(mask) mask.onclick=closeMore;
  [].forEach.call(sh.querySelectorAll(".msi"),b=>{
    b.onclick=()=>{ location.hash="#/"+b.dataset.k; closeMore(); };
  });
}
function closeMore(){ const sh=document.querySelector("#moreSheet"); if(sh) sh.classList.remove("on"); }

/* ---------- 手机端卡片瘦身：只留与状态有关的四条（表头一并隐藏，宽屏自动还原） ---------- */
function isCardMode(){
  return !!(window.matchMedia && window.matchMedia("(max-width:760px)").matches);
}
function cardTrim(){
  document.querySelectorAll(".card table").forEach(tb=>{
    const ths=[].slice.call(tb.querySelectorAll("thead th"));
    if(ths.length<5) return;
    if(!isCardMode()){
      tb.querySelectorAll(".m-hide").forEach(e=>e.classList.remove("m-hide"));
      tb.querySelectorAll(".m-prog").forEach(e=>e.classList.remove("m-prog"));
      return;
    }
    const rank=l=>{
      if(/晋级进度|完成度|进度条/.test(l)) return -1;
      if(/操作|展开/.test(l)) return -0.5;
      if(/状态|预警等级/.test(l)) return 0;
      if(/期限|剩余|缺口|到期|超期|内控线/.test(l)) return 1;
      if(/下一阶段|建经历|下一步|预计达标|已用天数/.test(l)) return 2;
      if(/等级|阶段|职务|机型|升级次数|不通过/.test(l)) return 3;
      return 9;
    };
    const keep={};
    ths.map((th,i)=>({i, r: rank((th.textContent||"").replace(/\s+/g,"").trim())}))
      .filter(x=>x.i>0)
      .sort((a,b)=> a.r-b.r || a.i-b.i)
      .slice(0,4).forEach(x=>{ keep[x.i]=1; });
    // 表头必须跟着一起隐藏，否则表格态下表头与数据错位
    ths.forEach((th,i)=>{ if(i>0) th.classList.toggle("m-hide", !keep[i]); });
    tb.querySelectorAll("tbody tr").forEach(tr=>{
      [].slice.call(tr.children).forEach((td,i)=>{
        if(i===0) return;
        td.classList.toggle("m-hide", !keep[i]);
        td.classList.toggle("m-prog", !!keep[i] && /晋级进度|完成度|进度/.test(ths[i].textContent||""));
      });
    });
  });
}
let trimTimer=null, lastCardMode=isCardMode(), lastRenderCard=null;
function syncCardMode(){
  cardTrim();
  // 首帧、旋转屏幕或浏览器模拟器切换宽度时，媒体查询可能晚一拍才生效：
  // 只要“上次画台账时的模式”和现在的宽度对不上，就按当前宽度重画一次
  const m=isCardMode();
  lastCardMode=m;
  if(lastRenderCard!==null && lastRenderCard!==m && document.querySelector("#v-roster tbody tr")) renderRoster();
}
window.addEventListener("resize",()=>{
  clearTimeout(trimTimer);
  trimTimer=setTimeout(syncCardMode,160);
});

/* ---------- 表头排序：点一下就按该列排，再点反向 ---------- */
const SORTS = {};
function sortKey(v){
  if(/^\d{4}-\d{2}-\d{2}/.test(v)) return {n:false, v:v};
  const m = v.match(/-?\d[\d,]*(\.\d+)?/);
  if(m){
    const rest = v.replace(m[0], "").replace(/[\s%h个天年级项人士·/／]/g, "");
    if(rest.length <= 6) return {n:true, v:parseFloat(m[0].replace(/,/g, ""))};
  }
  return {n:false, v:v};
}
function applySort(tb){
  const s = SORTS[tb.id];
  if(!s) return;
  const tbody = tb.querySelector("tbody");
  if(!tbody) return;
  const rows = [].slice.call(tbody.children).filter(r=>r.tagName==="TR" && !r.classList.contains("more-row") && !r.querySelector(".empty"));
  if(rows.length < 2) return;
  const rowsSorted = rows.slice().sort((a,b)=>{
    const ca = a.children[s.idx], cb = b.children[s.idx];
    const x = ca ? (ca.textContent||"").replace(/\s+/g," ").trim() : "";
    const y = cb ? (cb.textContent||"").replace(/\s+/g," ").trim() : "";
    const ex = (x===""||x==="—"), ey = (y===""||y==="—");
    if(ex !== ey) return ex ? 1 : -1;
    if(ex && ey) return 0;
    const kx = sortKey(x), ky = sortKey(y);
    let d;
    if(kx.n && ky.n) d = kx.v - ky.v;
    else d = String(kx.v).localeCompare(String(ky.v), "zh");
    return s.dir === "asc" ? d : -d;
  });
  const tails = [].slice.call(tbody.children).filter(r=>r.classList.contains("more-row"));
  rowsSorted.forEach(r=>tbody.appendChild(r));
  tails.forEach(r=>tbody.appendChild(r));
  const ths = [].slice.call(tb.querySelectorAll("thead th"));
  ths.forEach(th=>th.removeAttribute("aria-sort"));
  if(ths[s.idx]) ths[s.idx].setAttribute("aria-sort", s.dir === "asc" ? "ascending" : "descending");
}
(function initSort(){
  document.addEventListener("click", e=>{
    const th = e.target.closest && e.target.closest("th.sortable");
    if(!th) return;
    const tb = th.closest("table");
    if(!tb || !tb.id) return;
    const idx = +th.dataset.idx;
    const cur = SORTS[tb.id];
    SORTS[tb.id] = {idx:idx, dir: (cur && cur.idx===idx && cur.dir==="asc") ? "desc" : "asc"};
    applySort(tb);
  });
})();

/* ---------- 导出当前页表格为 CSV ---------- */
function csvCell(v){ const s=String(v==null?"":v).replace(/\s+/g," ").trim(); return /[",\n\r]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; }
function downloadText(name, text){
  const blob = new Blob(["\ufeff"+text], {type:"text/csv;charset=utf-8"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 0);
}
function exportView(){
  const sec = document.querySelector(".view.on");
  const tb = sec && sec.querySelector(".card table");
  if(!tb){ showToast("这一页没有可导出的表格"); return; }
  const ths = [].slice.call(tb.querySelectorAll("thead th"));
  const head = ths.map(th=>(th.textContent||"").replace(/\s+/g," ").trim());
  const rows = [].slice.call(tb.querySelectorAll("tbody tr")).filter(r=>r.children.length && !r.querySelector(".empty"));
  const lines = [head.map(csvCell).join(",")];
  rows.forEach(tr=>{
    lines.push(ths.map((_,i)=>{
      const td = tr.children[i];
      return csvCell(td ? (td.textContent||"") : "");
    }).join(","));
  });
  const title = ((document.querySelector("#viewTitle")||{}).textContent||"台账").trim();
  const d = new Date(), p = n => String(n).padStart(2,"0");
  downloadText("飞行分部-"+title+"-"+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+".csv", lines.join("\r\n"));
  showToast("已导出 "+rows.length+" 行");
}

/* ---------- 配置：数据源绑定、表格导入、字段映射 ---------- */
const CFG_KEY="szw5_config_v1", IMP_KEY="szw5_import_v1";
const FIELDS=[
  ["id","员工号"],["name","姓名"],["unit","班组"],["grade","技术等级"],["birth","出生日期"],
  ["enLevel","英语等级"],["enExp","英语到期日期"],["totalH","总经历时间"],["totalL","总起落"],
  ["a1","A1生效日"],["a2","A2生效日"],["b","B类生效日"],["c","C类生效日"],["d","进入D类日"],
  ["tLevel","教员等级"],["tDate","教员聘任日期"],["run","运行情况"],["rnp","RNP资质"],
  ["three","三类资质"],["km","昆明机场"],["dl","大连机场"],["radio","国际报务资格"],
  ["modBy","填表人"],["modAt","修改时间"]
];
const FIELDLABEL={id:"员工号",name:"姓名",unit:"班组",grade:"技术等级",birth:"出生日期",enLevel:"英语等级",
  enExp:"英语到期",totalH:"总经历",totalL:"总起落",a1:"A1 生效日",a2:"A2 生效日",b:"B 类生效日",
  c:"C 类生效日",d:"进入 D 类日",tLevel:"教员等级",tDate:"教员聘任日",run:"运行情况",rnp:"RNP",
  three:"三类",km:"昆明",dl:"大连",radio:"国际报务",modBy:"填表人",modAt:"修改时间"};

function cfgLoad(){ try{ return JSON.parse(localStorage.getItem(CFG_KEY)||"{}"); }catch(e){ return {}; } }
function cfgStore(o){ try{ localStorage.setItem(CFG_KEY, JSON.stringify(o)); }catch(e){} }
function impLoad(){ try{ return JSON.parse(localStorage.getItem(IMP_KEY)||"null"); }catch(e){ return null; } }

/* --- 极简 xlsx 读取：拆 zip + 解压 + 解析工作表 --- */
async function inflateRaw(u8){
  const ds=new DecompressionStream("deflate-raw");
  const st=new Blob([u8]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function unzip(u8){
  const dv=new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd=-1;
  for(let i=u8.length-22; i>=0 && i>u8.length-66000; i--){
    if(dv.getUint32(i,true)===0x06054b50){ eocd=i; break; }
  }
  if(eocd<0) throw new Error("不是有效的 xlsx");
  const cnt=dv.getUint16(eocd+10,true), off=dv.getUint32(eocd+16,true);
  const out={}; let p=off;
  const dec=new TextDecoder();
  for(let i=0;i<cnt;i++){
    if(dv.getUint32(p,true)!==0x02014b50) break;
    const method=dv.getUint16(p+10,true), csize=dv.getUint32(p+20,true);
    const nlen=dv.getUint16(p+28,true), elen=dv.getUint16(p+30,true), clen=dv.getUint16(p+32,true);
    const lho=dv.getUint32(p+42,true);
    const name=dec.decode(u8.subarray(p+46,p+46+nlen));
    const lnlen=dv.getUint16(lho+26,true), lelen=dv.getUint16(lho+28,true);
    const start=lho+30+lnlen+lelen;
    const raw=u8.subarray(start,start+csize);
    out[name]= method===0 ? raw : await inflateRaw(raw);
    p+=46+nlen+elen+clen;
  }
  return out;
}
function unescapeXml(s){ return String(s).replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"')
  .replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,d)=>String.fromCharCode(+d)).replace(/&amp;/g,"&"); }
function parseSharedXml(xml){
  const out=[]; const re=/<si>([\s\S]*?)<\/si>/g; let m;
  while((m=re.exec(xml))){
    const parts=[]; const t=/<t[^>]*>([\s\S]*?)<\/t>/g; let q;
    while((q=t.exec(m[1]))) parts.push(unescapeXml(q[1]));
    out.push(parts.join(""));
  }
  return out;
}
function parseSheetXml(xml, shared){
  const rows=[]; const rowRe=/<row[^>]*>([\s\S]*?)<\/row>/g; let rm;
  while((rm=rowRe.exec(xml))){
    const arr=[];
    const cellRe=/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let cm;
    while((cm=cellRe.exec(rm[1]))){
      const attrs=cm[1], body=cm[2]||"";
      const refM=/r="([A-Z]+)\d+"/.exec(attrs);
      let ci=0;
      if(refM){ for(const ch of refM[1]) ci=ci*26+(ch.charCodeAt(0)-64); ci--; }
      const tM=/t="([^"]+)"/.exec(attrs); const t=tM?tM[1]:"";
      let v="";
      if(t==="inlineStr"){ const im=/<t[^>]*>([\s\S]*?)<\/t>/.exec(body); v=im?unescapeXml(im[1]):""; }
      else {
        const vm=/<v[^>]*>([\s\S]*?)<\/v>/.exec(body); v=vm?vm[1]:"";
        if(t==="s") v=shared[+v]||""; else v=unescapeXml(v);
      }
      arr[ci]=v;
    }
    rows.push(arr);
  }
  return rows;
}
async function readWorkbook(file){
  const u8=new Uint8Array(await file.arrayBuffer());
  const files=await unzip(u8);
  const dec=new TextDecoder();
  let shared=[];
  if(files["xl/sharedStrings.xml"]) shared=parseSharedXml(dec.decode(files["xl/sharedStrings.xml"]));
  return Object.keys(files).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
    .map(k=>({file:k, rows:parseSheetXml(dec.decode(files[k]), shared)}));
}
function parseCsv(text){
  const out=[]; let row=[], cell="", q=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){ if(ch==='"'){ if(text[i+1]==='"'){ cell+='"'; i++; } else q=false; } else cell+=ch; }
    else if(ch==='"') q=true;
    else if(ch===","){ row.push(cell); cell=""; }
    else if(ch==="\n"){ row.push(cell); out.push(row); row=[]; cell=""; }
    else if(ch!=="\r") cell+=ch;
  }
  if(cell||row.length){ row.push(cell); out.push(row); }
  return out;
}
function pickTable(rows){
  let best=null, bestHit=-1;
  for(const r of rows){
    let hit=0;
    for(const c of r) if(String(c).trim()==="员工号") hit++;
    for(const c of r) if(String(c).trim()==="姓名") hit++;
    if(hit>bestHit){ bestHit=hit; best=r; }
  }
  return best||[];
}

/* --- 导入结果摘要 --- */
function impSummary(imp){
  if(!imp) return "还没有导入过文件。";
  const miss=imp.missing||[];
  return '<div><span class="ok">已解析</span> ' + imp.rows + ' 行 · 识别 ' + imp.people + ' 人 · 匹配字段 ' +
    imp.matched + '/' + FIELDS.length + '</div>' +
    (miss.length? '<div><span class="warn">这些字段没匹配上：</span>'+miss.map(k=>FIELDLABEL[k]||k).join("、")+'</div>' : '<div>字段全部匹配。</div>') +
    '<div class="cfgbtns" style="margin-top:8px">' +
      '<button class="btn" id="impDown">下载导入结果 JSON</button>' +
      '<button class="btn" id="impDrop">清除</button>' +
      '<span class="srcstate">文件名：'+ (imp.file||"—") +'</span>' +
    '</div>';
}

function renderConfig(){
  const box=$("#cfgwrap"); if(!box) return;
  const c=cfgLoad(), m=D.meta||{}, imp=impLoad();
  const stale=D.people.filter(p=>p.staleDays!==null&&p.staleDays>90).length;
  const mp=c.map||{};
  box.innerHTML=
  `<div class="cfg">
    <div class="cfgh"><h3>数据源</h3><span class="hint">网页只认这里绑定的来源</span></div>
    <div class="cfgb">
      <div class="srcgrid">
        <div class="it"><span>当前来源</span><b>${c.url?"在线表格":"本地生成文件"}</b></div>
        <div class="it"><span>在册人数</span><b>${m.total||D.people.length} 人</b></div>
        <div class="it"><span>数据更新</span><b>${m.updatedAt||"—"}</b></div>
        <div class="it"><span>更新人</span><b>${m.updatedBy||"—"}</b></div>
        <div class="it"><span>维护人</span><b>${m.updatedCount||0} 人</b></div>
        <div class="it"><span>超 90 天未更新</span><b style="color:${stale?'var(--amber)':'inherit'}">${stale} 人</b></div>
      </div>
      <div class="cfgrow"><label>在线表格链接</label>
        <input id="cfgUrl" type="url" placeholder="https://www.kdocs.cn/l/..." value="${c.url||""}"></div>
      <div class="cfgrow"><label>表格类型</label>
        <select id="cfgType">
          <option value="kdocs"${c.type==="kdocs"?" selected":""}>金山文档 · 多维表格</option>
          <option value="sheet"${c.type==="sheet"?" selected":""}>金山文档 · 表格</option>
          <option value="local"${c.type==="local"?" selected":""}>本地文件</option>
        </select></div>
      <div class="cfgbtns">
        <button class="btn primary" id="cfgSave">保存绑定</button>
        <button class="btn" id="cfgClear">解除</button>
        <span class="srcstate ${c.url?"ok":""}">${c.url?"已绑定":"未绑定，读本地生成文件"}</span>
      </div>
    </div>
  </div>

  <div class="cfg">
    <div class="cfgh"><h3>导入表格</h3><span class="hint">先在本机核对列名，再交给脚本生成</span></div>
    <div class="drop" id="cfgDrop">
      <div class="big">拖入 <b>.xlsx</b> 或 <b>.csv</b>，或点这里选择</div>
      <div>只在本机解析，不会上传到任何服务器</div>
    </div>
    <input type="file" id="cfgFile" accept=".xlsx,.csv" style="display:none">
    <div class="impbox" id="cfgImp">${impSummary(imp)}</div>
  </div>

  <div class="cfg">
    <div class="cfgh"><h3>字段映射</h3><span class="hint">左边是台账内部字段，右边改成在线表里的实际列名</span></div>
    <div class="cfgl">
      ${FIELDS.map(([k,def])=>'<div class="cfgitem"><span class="from">'+(FIELDLABEL[k]||k)+
        '</span><input data-k="'+k+'" value="'+(mp[k]!==undefined?mp[k]:def)+'"></div>').join("")}
    </div>
    <div class="cfgb" style="padding-top:10px">
      <div class="cfgbtns">
        <button class="btn" id="mapSave">保存映射</button>
        <button class="btn" id="mapReset">恢复默认</button>
        <span class="srcstate" id="mapState"></span>
      </div>
    </div>
  </div>

  <div class="cfg">
    <div class="cfgh"><h3>更新数据</h3><span class="hint">网页不会自己改云端，生成这一步在电脑上跑</span></div>
    <div class="cfgb">
      <ol class="cfgsteps">
        <li>把汇总好的表格放进 <code>data\raw</code> 目录</li>
        <li>在仓库根目录运行 <code>tools\更新台账.ps1</code></li>
        <li>刷新这一页，页脚的数据更新时间和更新人会跟着变</li>
      </ol>
      <div class="cfgbtns">
        <button class="btn primary" id="cmdCopy">复制更新命令</button>
        <button class="btn" id="ovClear">清空本地演示</button>
        <span class="srcstate" id="cmdState"></span>
      </div>
    </div>
  </div>`;

  /* 事件 */
  $("#cfgSave").onclick=()=>{
    const o=cfgLoad();
    o.url=$("#cfgUrl").value.trim(); o.type=$("#cfgType").value; o.savedAt=fmtNow();
    cfgStore(o); renderConfig();
  };
  $("#cfgClear").onclick=()=>{
    const o=cfgLoad(); delete o.url; delete o.type; cfgStore(o); renderConfig();
  };
  $("#mapSave").onclick=()=>{
    const o=cfgLoad(); o.map={};
    [].forEach.call(box.querySelectorAll(".cfgitem input"), i=>{ o.map[i.dataset.k]=i.value.trim(); });
    cfgStore(o);
    const s=$("#mapState"); if(s){ s.textContent="已保存 "+fmtNow(); s.className="srcstate ok"; }
  };
  $("#mapReset").onclick=()=>{
    const o=cfgLoad(); delete o.map; cfgStore(o); renderConfig();
  };
  $("#cmdCopy").onclick=async()=>{
    const txt="cd "+'"'+location.pathname.replace(/\/web\/?$/,"")+'"'+"\npowershell -ExecutionPolicy Bypass -File .\\tools\\更新台账.ps1";
    try{ await navigator.clipboard.writeText(txt); $("#cmdState").textContent="命令已复制"; }
    catch(e){ $("#cmdState").textContent="浏览器不允许复制，手动执行更新台账.ps1 即可"; }
  };
  $("#ovClear").onclick=()=>{
    if(typeof resetOverrides==="function"){ resetOverrides(); }
    $("#cmdState").textContent="演示推进已清空";
  };

  const drop=$("#cfgDrop"), file=$("#cfgFile");
  drop.onclick=()=>file.click();
  drop.ondragover=e=>{ e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave=()=>drop.classList.remove("over");
  drop.ondrop=e=>{ e.preventDefault(); drop.classList.remove("over");
    if(e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]); };
  file.onchange=()=>{ if(file.files[0]) importFile(file.files[0]); };

  bindImpButtons();
}

function bindImpButtons(){
  const d=$("#impDown");
  if(d) d.onclick=()=>{
    const imp=impLoad(); if(!imp) return;
    const blob=new Blob([JSON.stringify({source:imp.file,importedAt:imp.at,records:imp.data},null,1)],{type:"application/json"});
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download="总表导入_"+(imp.at||"").replace(/[^0-9]/g,"").slice(0,12)+".json";
    a.click();
  };
  const x=$("#impDrop");
  if(x) x.onclick=()=>{ localStorage.removeItem(IMP_KEY); renderConfig(); };
}

function fmtNow(){
  const n=new Date(), z=v=>String(v).padStart(2,"0");
  return n.getFullYear()+"-"+z(n.getMonth()+1)+"-"+z(n.getDate())+" "+z(n.getHours())+":"+z(n.getMinutes());
}

async function importFile(f){
  const box=$("#cfgImp");
  if(box) box.innerHTML="正在解析 "+f.name+" …";
  try{
    let rows;
    if(/\.csv$/i.test(f.name)) rows=parseCsv(await f.text());
    else {
      const sheets=await readWorkbook(f);
      let best=null, bestHit=0;
      for(const s of sheets){
        const head=pickTable(s.rows);
        const hit=head.filter(c=>String(c).trim()).length;
        if(hit>bestHit){ bestHit=hit; best=s; }
      }
      if(!best) throw new Error("表里没找到工作表");
      rows=best.rows;
    }
    const c=cfgLoad(), mp=c.map||{};
    if(!rows.length) throw new Error("表是空的");
    let hi=0;
    for(let i=0;i<Math.min(6,rows.length);i++){
      const line=rows[i].map(x=>String(x).trim());
      if(line.indexOf("员工号")>=0 || line.indexOf("姓名")>=0){ hi=i; break; }
    }
    const head=rows[hi].map(x=>String(x||"").trim());
    const ALIAS={enLevel:["ICAO等级","ICAO 等级","英语等级"],modBy:["填表人","修改人","最后修改人"],
      modAt:["修改时间","填表时间","更新时间"],tDate:["教员聘任日期","聘任日期"],tLevel:["教员等级"],
      a1:["A1生效日","A1 生效日"],a2:["A2生效日","A2 生效日"],b:["B类生效日","B 类生效日"],
      c:["C类生效日","C 类生效日"],d:["进入D类日","进入 D 类日","进入D类"],
      unit:["班组","所属班组"],grade:["技术等级","等级"]};
    const colOf={}; const missing=[];
    FIELDS.forEach(([k,def])=>{
      const want=(mp[k]!==undefined? mp[k]:def);
      const cands=[want].concat(ALIAS[k]||[]);
      let ci=-1;
      for(const w of cands){
        ci=head.indexOf(w);
        if(ci<0) ci=head.findIndex(h=>h && (h.indexOf(w)>=0 || w.indexOf(h)>=0));
        if(ci>=0) break;
      }
      if(ci<0) missing.push(k); else colOf[k]=ci;
    });
    const data=[];
    for(let i=hi+1;i<rows.length;i++){
      const r=rows[i]; if(!r) continue;
      const rec={};
      for(const k in colOf){ const v=r[colOf[k]]; rec[k]= v===undefined||v===null? "": String(v).trim(); }
      if(!rec.id && !rec.name) continue;
      data.push(rec);
    }
    const imp={file:f.name, at:fmtNow(), rows:rows.length-hi-1, people:data.length,
      matched:FIELDS.length-missing.length, missing, data};
    localStorage.setItem(IMP_KEY, JSON.stringify(imp));
    renderConfig();
  }catch(err){
    if(box) box.innerHTML='<span class="warn">解析失败：</span>'+err.message;
  }
}

renderConfig();
buildMNav();
buildNav();
route();
if(window.addEventListener) window.addEventListener("hashchange", route);

/* ---------- KPI ---------- */
(function(){
  const red = new Set(), amber = new Set();
  D.alertsAll.forEach(a=>{ if(a.lv==="red") red.add(a.who); if(a.lv==="amber") amber.add(a.who); });
  const pool = D.people.filter(p=>p.status.key==="pool").length;
  const ready = D.people.filter(p=>p.status.key==="ready").length;
  const gaps = D.gaps.filter(g=>g.total>0).length;
  const boxes=[
    {cls:"k-red", icon:"alert", lab:"红色预警人员", num:red.size, note:"30 天内到期或已逾期"},
    {cls:"k-amber", icon:"clock", lab:"橙色预警人员", num:amber.size, note:"31–60 天内到期"},
    {cls:"k-amber", icon:"rocket", lab:"拟升级监控", num:pool, note:"最弱项完成度 ≥85%"},
    {cls:"k-green", icon:"check", lab:"条件已满足", num:ready, note:"可直接报检 / 申报"},
    {cls:"k-slate", icon:"file", lab:"数据缺口项", num:gaps, note:"见数据体检"}
  ];
  boxes.forEach(k=>$("#kpis").appendChild(el("div","kpi "+k.cls,
    '<div class="ico">'+(ICON[k.icon]||ICON.grid)+'</div>'+
    '<div class="body"><div class="lab">'+k.lab+'</div><div class="num">'+k.num+'</div>'+
    '<div class="note">'+k.note+'</div></div>')));
})();

/* ---------- 演示模式提示 ---------- */
(function(){
  const bar = document.querySelector("#demobar");
  if(!bar) return;
  const ids = Object.keys(loadOv());
  if(!ids.length){ bar.classList.remove("on"); return; }
  const names = ids.map(id=>{ const x=byId.get(id); return x? x.name : id; }).slice(0,6).join("、");
  bar.classList.add("on");
  bar.innerHTML = '<span>演示模式：本地已推进 '+ids.length+' 人（'+names+(ids.length>6?" 等":"")+'），只改这一页的显示，没有写回云端。</span>'+
    '<button onclick="resetOverrides()">还原到云端等级</button>';
})();

/* ---------- 概览快捷入口 ---------- */
(function(){
  const bar=$("#quick");
  if(!bar) return;
  const P=D.people;
  const fo = P.filter(p=>["CP_A1","CP_A2","CP_B","CP_C","CP_D"].includes(p.stage));
  const upg= P.filter(p=>["CP_D","CP_E","CAP_Z"].includes(p.stage));
  const cap= P.filter(p=>["CAP_A","CAP_C","CAP_D","CAP_E","CAP_F"].includes(p.stage));
  const ins= P.filter(p=>p.isTeacher);
  const foOver = fo.filter(p=>p.pipe&&p.pipe.ctlLeft!==null&&p.pipe.ctlLeft<0).length;
  const upgHot = upg.filter(p=>p.upg&&(p.upg.times??0)>=2).length;
  const capHot = cap.filter(p=>p.toC&&p.toC.left180!==null&&p.toC.left180<=90).length;
  const insMiss= ins.filter(p=>p.status.key==="missing").length;
  const cards=[
    {k:"fo",  icon:"users",  t:"副驾驶阶段晋升", v:fo.length,  s:foOver?("超内控 "+foOver+" 人"):"全部在本阶段节奏内"},
    {k:"upg", icon:"rocket", t:"拟升级机长",     v:upg.length, s:upgHot?("升级≥2 次 "+upgHot+" 人"):"无二次未过人员"},
    {k:"cap", icon:"shield", t:"机长晋升",       v:cap.length, s:capHot?("转类期限在即 "+capHot+" 人"):"暂无临近期限"},
    {k:"ins", icon:"cap",    t:"教员",           v:ins.length, s:insMiss?("主档缺人 "+insMiss+" 人"):"档案齐全"}
  ];
  cards.forEach(c=>{
    const d=el("div","qcard",
      '<div class="qt">'+(ICON[c.icon]||"")+c.t+'</div>'+
      '<div class="qv">'+c.v+'</div>'+
      '<div class="qs">'+c.s+'</div>');
    d.onclick=()=>{ location.hash="#/"+c.k; };
    bar.appendChild(d);
  });
})();

/* ---------- 预警台 ---------- */
(function(){
  const cols=[
    {lv:"red",title:"红色 · 30 天内 / 已逾期",cls:"c-red"},
    {lv:"amber",title:"橙色 · 31–60 天",cls:"c-amber"},
    {lv:"yellow",title:"黄色 · 61–90 天",cls:"c-yellow"}
  ];
  cols.forEach(c=>{
    const list=D.alertsAll.filter(a=>a.lv===c.lv);
    const col=el("div","acol "+c.cls);
    col.appendChild(el("div","head",`<span>${c.title}</span><span class="n">${list.length} 项</span>`));
    const body=el("div","body");
    if(!list.length) body.appendChild(el("div","empty","暂无"));
    list.forEach(a=>{
      const it=el("div","a-item");
      it.className="a-item a-"+a.lv;
      it.innerHTML=`<div class="l1"><span class="who">${a.who}</span><span class="days">${dayTxt(a.days)}</span></div>
        <div class="l2">${a.name}${a.due?` · 到期 ${a.due}`:""}</div>
        <div class="act">→ ${a.action}</div>`;
      it.onclick=()=>openPerson(a.id||a.who);
      body.appendChild(it);
    });
    col.appendChild(body);
    if(list.length>6){
      const more=el("button","amore","展开全部 "+list.length+" 项");
      more.onclick=()=>{
        col.classList.toggle("open");
        more.textContent = col.classList.contains("open") ? "收起" : "展开全部 "+list.length+" 项";
      };
      col.appendChild(more);
    }
    $("#alerts").appendChild(col);
  });
})();

/* ---------- 拟升级机长监控 ---------- */
(function(){
  // 升级通道：D 类待训、E 类左座、Z 巡航、待首聘，以及拟升级表里登记过的人
  const pool = D.people.filter(p=>["CP_D","CP_E","CAP_Z"].includes(p.stage));
  const sum = $("#upg-sum");
  const hasNeed = p => p.upg && (((p.upg.needH??0) > 0) || ((p.upg.needLdg??0) > 0));
  const chips = [
    {n:"在监控人数", v:pool.length, s:"D / E / Z 及拟升级表"},
    {n:"待补经历", v:pool.filter(hasNeed).length, s:"还需补时间或起落"},
    {n:"升级次数≥2", v:pool.filter(p=>p.upg && (p.upg.times??0)>=2).length, s:"再来一次即终止", hot:true},
    {n:"左座建经历", v:pool.filter(p=>p.seat).length, s:"250h / 80 落"},
    {n:"待首聘", v:pool.filter(p=>p.stage==="CAP_Z").length, s:"二检已过、未下聘书"},
    {n:"模拟机/本场已过", v:pool.filter(p=>p.upg && (p.upg.sim==="通过"||p.upg.field==="通过")).length, s:"等安排航线检查"}
  ];
  chips.forEach(c=>sum.appendChild(el("div","pchip"+(c.hot&&c.v>0?" hot":""),
    '<div class="n">'+c.n+'</div><div class="v">'+c.v+'</div><div class="s">'+c.s+'</div>')));

  const t=$("#upg");
  t.innerHTML='<thead><tr><th>姓名</th><th>当前等级</th><th>总经历 / 总起落</th><th>升级次数</th><th>上次升级检查</th><th>不通过原因</th><th>已补 / 还需补</th><th>模拟机 · 本场</th><th>左座建经历</th><th>下一步</th><th>经历完成度</th><th>操作</th></tr></thead>';
  const tb=el("tbody");
  const pv = x => { const r = progressOf(x).ratio; return r===null||r===undefined ? -1 : r; };
  const list=pool.slice().sort((a,b)=>
    pv(b)-pv(a) || STAGE_ORDER.indexOf(a.stage)-STAGE_ORDER.indexOf(b.stage) || a.name.localeCompare(b.name,"zh"));
  if(!list.length) tb.appendChild(el("tr","",'<td colspan="12" class="empty">暂无</td>'));
  list.forEach(p=>{
    const u=p.upg, s=p.seat;
    const total = u ? (u.totalH??"—")+" h / "+(u.totalLdg??"—")+" 个"
      : (p.totalH ? p.totalH+" h / "+(p.totalLdg??"—")+" 个" : "—");
    let supp="—";
    if(p.seat){ supp='<span class="tag t-slate">见左座</span>'; }
    else if(u){
      const nh=u.needH, nl=u.needLdg;
      if(nh==null && nl==null) supp='<span class="tag t-slate">待回填</span>';
      else {
        const done = (nh==null||nh<=0) && (nl==null||nl<=0);
        supp = done ? '<span class="tag t-green">已补齐</span>'
          : "还差 " + (nh>0? nh+" h":"") + (nh>0&&nl>0?" / ":"") + (nl>0? nl+" 个":"");
      }
    }
    const sim = u ? [u.sim?("模拟机 "+u.sim):"", u.field?("本场 "+u.field):""].filter(Boolean).join(" · ") : "";
    const seatTxt = s ? (s.h??"—")+" / "+s.needH+" h，"+(s.ldg??"—")+" / "+s.needLdg+" 个"
      + (s.checkType? '<div class="src">'+s.checkType+" "+(s.checkResult||"")+(s.checkDate?" "+s.checkDate:"")+'</div>' : "")
      : "—";
    let step="—", stepCls="t-slate";
    if(s && (s.h??0)>=s.needH && (s.ldg??0)>=s.needLdg){ step="可首聘报检"; stepCls="t-green"; }
    else if(s){ step="继续左座建经历"; stepCls="t-amber"; }
    else if(u && (u.times??0)>=2){ step="下次不过即终止，优先排检"; stepCls="t-red"; }
    else if(u && (u.needH!=null||u.needLdg!=null) && (u.needH==null||u.needH<=0) && (u.needLdg==null||u.needLdg<=0)){ step="可报升级检查"; stepCls="t-green"; }
    else if(u && u.needH==null && u.needLdg==null){ step="补充数据待回填"; stepCls="t-slate"; }
    else if(u){ step="补经历后报检"; stepCls="t-amber"; }
    else if(p.stage==="CP_D"){ step="待技术委员会选拔"; }
    const times = u ? (u.times??"—") : "—";
    const tr=el("tr","click",
      "<td><b>"+p.name+"</b></td>"+
      "<td>"+p.stageLabel+"</td>"+
      '<td class="num-cell">'+total+"</td>"+
      '<td class="num-cell">'+(u && (u.times??0)>=2 ? '<span class="tag t-red">'+times+"</span>" : times)+"</td>"+
      '<td class="src">'+((u&&u.lastCheck)?u.lastCheck:"—")+"</td>"+
      '<td class="src">'+((u&&u.fail&&u.fail!=="0")?u.fail:"—")+"</td>"+
      "<td>"+supp+"</td>"+
      '<td class="src">'+(sim||"—")+"</td>"+
      "<td>"+seatTxt+"</td>"+
      '<td><span class="tag '+stepCls+'">'+step+"</span></td>"+
      "<td>"+pbarHTML(progressOf(p))+"</td>"+
      "<td>"+advanceBtnHTML(p)+"</td>");
    tr.onclick=()=>openPerson(p.id||p.name);
    tb.appendChild(tr);
  });
  t.appendChild(tb);
})();

/* ---------- 机长晋升 ---------- */
let capStage = "";
const CAP_STAGES = ["CAP_A","CAP_C","CAP_D","CAP_E","CAP_F"];
const CAP_NEED = {
  CAP_A:"本机型机长经历 ≥100h；二检后 210 天内转 C 类",
  CAP_C:"本机型机长经历 ≥500h，且任机长满 1 年",
  CAP_D:"大型机 1000h / 500 落；重型机 3000h / 200 落",
  CAP_E:"大型机 250 起落；重型机 100 起落（授权操纵）",
  CAP_F:"已是高阶，按教员 / 考试员通道管理"
};
function renderCap(){
  const all = D.people.filter(p=>CAP_STAGES.includes(p.stage));
  const pv = x => { const r = progressOf(x).ratio; return r===null||r===undefined ? -1 : r; };
  const list = (capStage ? all.filter(p=>p.stage===capStage) : all).slice()
    .sort((a,b)=>{
      if(!capStage){
        const s = STAGE_ORDER.indexOf(a.stage)-STAGE_ORDER.indexOf(b.stage);
        if(s) return s;
      }
      return pv(b)-pv(a) || a.name.localeCompare(b.name,"zh");
    });

  const t=$("#cap");
  t.innerHTML='<thead><tr><th>姓名</th><th>当前等级</th><th>等级日期</th><th>下一级</th><th>关键门槛</th><th>关键期限</th><th>总经历（参考）</th><th>状态</th><th>经历完成度</th><th>操作</th></tr></thead>';
  const tb=el("tbody");
  if(!list.length) tb.appendChild(el("tr","",'<td colspan="10" class="empty">该分类下暂无人员</td>'));
  list.forEach(p=>{
    const pr = progressOf(p);
    let gate='<span class="tag t-slate">待回填</span>';
    let deadline="—";
    if(p.stage==="CAP_A" && p.toC){
      const h=p.toC.capH;
      gate = (h==null) ? '<span class="tag t-slate">机长经历待回填</span>' : (h+" / 100 h");
      if(p.toC.left180!==null){
        const lv = p.toC.left180<0?"t-red":p.toC.left180<=30?"t-red":p.toC.left180<=90?"t-amber":"t-green";
        deadline = '<span class="tag '+lv+'">180 内控 '+p.toC.due180+"</span>"
          + '<div class="src">210 法定 '+p.toC.due210+"（剩 "+p.toC.left210+" 天）</div>";
      }
      if(p.toC.second) deadline += '<div class="src">二检 '+p.toC.second+(p.toC.secondSrc==="从备注解析"?"（备注解析）":"")+"</div>";
    } else if(p.stage==="CAP_C"){
      gate = '<span class="tag t-slate">机长经历 / 满 1 年待回填</span>';
    } else if(["CAP_D","CAP_E"].includes(p.stage)){
      gate = '<span class="tag t-slate">授权起落待回填</span>';
    }
    const stCell = (p.stage==="CAP_A" && p.toC)
      ? '<span class="tag t-brand">转 C 类中</span>'
      : '<span class="tag '+p.status.tag+'">'+p.status.label+"</span>";
    const tr=el("tr","click",
      "<td><b>"+p.name+"</b></td>"+
      '<td class="nw">'+p.stageLabel+"</td>"+
      '<td class="src nw">'+(p.stageSince||"—")+"</td>"+
      '<td class="nw">'+(NEXT[p.stage]||"—")+"</td>"+
      "<td>"+gate+'<div class="src">'+(CAP_NEED[p.stage]||"—")+"</div></td>"+
      "<td>"+deadline+"</td>"+
      '<td class="num-cell">'+(p.totalH? p.totalH+" h":"—")+"</td>"+
      "<td>"+stCell+"</td>"+
      "<td>"+pbarHTML(pr)+"</td>"+
      "<td>"+advanceBtnHTML(p)+"</td>");
    tr.onclick=()=>openPerson(p.id||p.name);
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  $("#cap-count").textContent = "显示 "+list.length+" / "+all.length+" 人";
  labelCells();
}
(function(){
  const all = D.people.filter(p=>CAP_STAGES.includes(p.stage));
  const sum=$("#cap-sum");
  const chips=[
    {n:"在岗机长", v:all.length, s:"A / C / D / E / F"},
    {n:"A 类机长", v:all.filter(p=>p.stage==="CAP_A").length, s:"100h 内须转 C 类"},
    {n:"转类期限在即", v:all.filter(p=>p.toC&&p.toC.left180!==null&&p.toC.left180<=90).length, s:"180 天内需完成", hot:true},
    {n:"机长经历待回填", v:all.filter(p=>p.stage!=="CAP_A").length, s:"C/D/E 类缺本机型机长小时"},
    {n:"高阶（E/F）", v:all.filter(p=>["CAP_E","CAP_F"].includes(p.stage)).length, s:"可授权副驾驶起降"}
  ];
  chips.forEach(c=>sum.appendChild(el("div","pchip"+(c.hot&&c.v>0?" hot":""),
    '<div class="n">'+c.n+'</div><div class="v">'+c.v+'</div><div class="s">'+c.s+'</div>')));

  const bar=$("#cap-filter");
  const cnt=$("#cap-count");
  const mk=(label,val,count)=>{
    const b=el("button","segbtn"+(val===""?" on":""), label+" <span style='opacity:.65'>"+count+"</span>");
    b.onclick=()=>{
      capStage=val;
      bar.querySelectorAll(".segbtn").forEach(x=>x.classList.remove("on"));
      b.classList.add("on");
      renderCap();
    };
    return b;
  };
  bar.insertBefore(mk("全部","",all.length), cnt);
  CAP_STAGES.forEach(k=>{
    const c=all.filter(p=>p.stage===k).length;
    if(!c) return;
    bar.insertBefore(mk(k.replace("CAP_","")+" 类", k, c), cnt);
  });
  renderCap();
})();

/* ---------- 副驾驶阶段晋升 ---------- */
let pipeStage = "";
function renderPipe(){
  const all = D.people.filter(p=>p.pipe && ["CP_A1","CP_A2","CP_B","CP_C","CP_D"].includes(p.stage));
  const pv = x => { const r = progressOf(x).ratio; return r===null||r===undefined ? -1 : r; };
  const list = (pipeStage? all.filter(p=>p.stage===pipeStage) : all).slice()
    .sort((a,b)=> pv(b)-pv(a) || STAGE_ORDER.indexOf(a.stage)-STAGE_ORDER.indexOf(b.stage) || a.name.localeCompare(b.name,"zh"));

  const t=$("#pipe");
  t.innerHTML=`<thead><tr>
    <th>姓名</th><th>阶段</th><th>进入日</th><th>已用天数</th><th>内控线</th>
    <th>建经历</th><th>起落缺口</th><th class="opt">近三月均</th><th class="opt">预计达标</th><th>报检状态</th><th class="opt">带飞教员</th>
    <th>经历完成度</th><th>操作</th>
  </tr></thead>`;
  const tb=el("tbody");
  list.forEach(p=>{
    const q=p.pipe;
    let ctlTxt="—", ctlCls="t-slate";
    if(q.ctlLeft!==null){
      if(q.ctlLeft<0){ ctlTxt=`超 ${-q.ctlLeft} 天`; ctlCls="t-red"; }
      else if(q.ctlLeft<=60){ ctlTxt=`剩 ${q.ctlLeft} 天`; ctlCls="t-amber"; }
      else { ctlTxt=`剩 ${q.ctlLeft} 天`; ctlCls="t-green"; }
    }
    const gapTxt = q.gap===null ? `<span class="tag t-slate">待回填</span>`
      : (q.gap<=0 ? `<span class="tag t-green">已够</span>` : `差 ${Math.round(q.gap)} ${q.stage==="CP_A1"?"h":"个"}`);
    const repTxt = q.report
      ? (q.report.checked ? `<span class="tag t-green">已检查 ${q.report.checked}</span>`
        : q.report.applied ? `<span class="tag t-amber">已申请${q.report.waitDays?`，等 ${q.report.waitDays} 天`:''}</span>`
        : q.report.ready==='是' ? `<span class="tag t-amber">可报检未申请</span>`
        : q.report.ready==='否' ? `<span class="tag t-slate">未达报检条件</span>`
        : `<span class="tag t-slate">未填</span>`)
      : `<span class="tag t-slate">无记录</span>`;
    const tr=el("tr","click",`
      <td><b>${p.name}</b>${p.upg&&(p.upg.times??0)>0?` <span class="tag ${p.upg.times>=2?"t-red":"t-amber"}" style="padding:0 5px">升级${p.upg.times}次</span>`:""}</td>
      <td>${p.stageLabel.replace(" 类副驾驶","")}</td>
      <td class="src nw">${p.stageSince||"—"}</td>
      <td class="num-cell">${q.used??"—"}</td>
      <td><span class="tag ${ctlCls}">${ctlTxt}</span></td>
      <td>${(p.build&&p.build.state!=="na")?'<span class="tag '+p.build.tag+'">'+p.build.text+'</span>'+(p.build.window?'<div class="src">窗口 '+p.build.window+' 天</div>':""):'<span class="src">—</span>'}</td>
      <td>${gapTxt}</td>
      <td class="num-cell opt">${q.avg??"—"}</td>
      <td class="src opt">${q.eta||"—"}</td>
      <td>${repTxt}</td>
      <td class="src opt">${q.report&&q.report.teacher?q.report.teacher:"—"}</td>
      <td>${pbarHTML(progressOf(p))}</td>
      <td>${advanceBtnHTML(p)}</td>`);
    tr.onclick=()=>openPerson(p.id||p.name);
    tb.appendChild(tr);
  });
  if(!list.length) tb.appendChild(el("tr","",`<td colspan="13" class="empty">暂无</td>`));
  t.appendChild(tb);
  $("#pipe-count").textContent = `显示 ${list.length} / ${all.length} 人`;
  labelCells();
}
(function(){
  const stages=["CP_A1","CP_A2","CP_B","CP_C","CP_D"];
  const all=D.people.filter(p=>p.pipe);
  stages.forEach(k=>{
    const list=all.filter(p=>p.stage===k);
    const over=list.filter(p=>p.pipe.ctlLeft!==null&&p.pipe.ctlLeft<0).length;
    const miss=list.filter(p=>p.pipe.gap===null).length;
    const chip=el("div","pchip"+(over>0?" hot":""),`
      <div class="n">${STAGE_LABEL[k].replace(" 类副驾驶","")} → ${NEXT[k].split("（")[0]}</div>
      <div class="v">${list.length}</div>
      <div class="s">${over?`<span style="color:var(--red)">超内控 ${over}</span> · `:""}缺口待回填 ${miss}</div>`);
    $("#pipe-sum").appendChild(chip);
  });
  // 分段按钮
  const bar=$("#pipe-filter");
  const cnt=$("#pipe-count");
  const mk=(label,val)=>{ const b=el("button","segbtn"+(val===""?" on":""),label); b.onclick=()=>{ pipeStage=val; bar.querySelectorAll(".segbtn").forEach(x=>x.classList.remove("on")); b.classList.add("on"); renderPipe(); }; return b; };
  bar.insertBefore(mk("全部",""), cnt);
  stages.forEach(k=>bar.insertBefore(mk(STAGE_LABEL[k].replace(" 类副驾驶",""),k), cnt));
  renderPipe();
})();

/* ---------- 阶段分布 ---------- */
(function(){
  const counts={};
  D.people.forEach(p=>{ counts[p.stage]=(counts[p.stage]||0)+1; });
  const max=Math.max(...Object.values(counts),1);
  STAGE_ORDER.forEach(k=>{
    const n=counts[k]; if(!n) return;
    $("#dist").appendChild(el("div","distrow",`
      <div>${STAGE_LABEL[k]}</div>
      <div class="distbar"><i style="width:${(n/max*100).toFixed(1)}%"></i></div>
      <div class="cnt">${n} 人</div>`));
  });
  $("#stageTotal").textContent = D.people.length;
})();

/* ---------- 教员 ---------- */
const TEACHER_CHAIN = [
  {key:"A",  name:"A 类教员",             ref:"6.9.1–6.9.4",
   conds:["完成转飞行教员训练","持相应型别教员等级签注","持有效体检合格证","飞行单位技术委员会推荐"]},
  {key:"B",  name:"B 类教员",             ref:"6.9.5–6.9.7",
   conds:["已聘 A 类教员并有教学实绩","型别教员名额（人机比 1.5:1 / 宽体 3:1）","聘期 3 年，期满综合考评续聘"]},
  {key:"EX", name:"考试员 / 通信检查员",   ref:"6.10 / 6.11",
   conds:["高阶机长资格（E / F 类）","近两年高阶机长通信经历","近两年无一类事件或事故征候","通过考试员培训（检查员按 20:1 比例）"]},
  {key:"DR", name:"飞行检查委任代表",       ref:"6.12",
   conds:["持教员资格","近五年有教员教学经历","近三年无个人原因征候或事故","局方或地区管理局培训合格"]}
];
function teacherNext(p){
  const lv = (p.teacher && p.teacher.level) || "";
  const cap = ["CAP_E","CAP_F"].includes(p.stage);
  if(/A类/.test(lv)) return {t:"B 类教员", miss:["型别教员名额","聘期考评"]};
  if(/B类/.test(lv)){
    if(cap) return {t:"考试员 / 通信检查员", miss:["近两年经历","考试员培训"]};
    if(p.stage==="INS") return {t:"待核实高阶机长", miss:["机长等级未记录"]};
    return {t:"需先取得高阶机长", miss:["高阶机长（E/F）"]};
  }
  return {t:"—", miss:[]};
}
(function(){
  const list = D.people.filter(p=>p.isTeacher).slice().sort((a,b)=>{
    const la=(a.teacher.level||""), lb=(b.teacher.level||"");
    if(la!==lb) return la.localeCompare(lb,"zh");
    return a.name.localeCompare(b.name,"zh");
  });

  /* 汇总卡 */
  const sum=$("#ins-sum");
  const caps = D.people.filter(p=>["CAP_E","CAP_F"].includes(p.stage)&&p.isTeacher).length;
  const chips=[
    {n:"教员总数", v:list.length, s:"含机长兼教员"},
    {n:"A 类教员", v:list.filter(p=>/A类/.test(p.teacher.level||"")).length, s:"待评聘 B 类"},
    {n:"B 类教员", v:list.filter(p=>/B类/.test(p.teacher.level||"")).length, s:"可申报考试员 / 检查员"},
    {n:"高阶机长兼教员", v:caps, s:"考试员前置条件已具备"},
    {n:"主档缺人", v:list.filter(p=>p.status.key==="missing").length, s:"带飞名单有、主档无", hot:true}
  ];
  chips.forEach(c=>sum.appendChild(el("div","pchip"+(c.hot&&c.v>0?" hot":""),
    '<div class="n">'+c.n+'</div><div class="v">'+c.v+'</div><div class="s">'+c.s+'</div>')));

  /* 资格链 */
  const chain = $("#ins-chain");
  if(chain){
    const count = {
      A: list.filter(p=>/A类/.test(p.teacher.level||"")).length,
      B: list.filter(p=>/B类/.test(p.teacher.level||"")).length,
      EX: 0, DR: 0
    };
    TEACHER_CHAIN.forEach((node,i)=>{
      const n = count[node.key];
      const box = el("div","cnode",
        '<div class="ch">'+
          '<span class="cn">'+node.name+'</span>'+
          '<span class="cb">'+(n? n+" 人":"未登记")+'</span>'+
        '</div>'+
        '<ul class="cl">'+node.conds.map(c=>"<li>"+c+"</li>").join("")+'</ul>'+
        '<div class="cf">依据 '+node.ref+'</div>');
      chain.appendChild(box);
      if(i<TEACHER_CHAIN.length-1) chain.appendChild(el("div","carrow","→"));
    });
  }

  /* 明细表 */
  const t=$("#ins");
  t.innerHTML='<thead><tr><th>姓名</th><th>技术等级</th><th>教员等级</th><th>固定带飞对象</th><th>带飞人数</th><th>资格期限</th><th>下一步</th><th>状态</th></tr></thead>';
  const tb=el("tbody");
  if(!list.length) tb.appendChild(el("tr","",'<td colspan="8" class="empty">暂无</td>'));
  list.forEach(p=>{
    const stu=(p.teacher.students||[]);
    const stuTxt = stu.length? stu.join("、") : '<span class="src">未指定</span>';
    const stTag = p.status.key==="missing"
      ? '<span class="tag t-red">未建档</span>'
      : '<span class="tag t-slate">在册</span>';
    const nx = teacherNext(p);
    const nxTxt = nx.t==="—" ? "—"
      : '<span class="tag '+(nx.miss.length?"t-amber":"t-green")+'">'+nx.t+'</span>'+
        '<div class="src">缺：'+nx.miss.join("、")+'</div>';
    const tr=el("tr","click",
      "<td><b>"+p.name+"</b>"+(p.teacher.orphan?' <span class="tag t-red" style="padding:0 5px">缺档</span>':"")+"</td>"+
      "<td>"+(p.gradeRaw||"—")+"</td>"+
      "<td>"+(p.teacher.level||"—")+(p.teacher.source?'<div class="src">'+p.teacher.source+"</div>":"")+"</td>"+
      '<td class="src">'+stuTxt+"</td>"+
      '<td class="num-cell">'+stu.length+"</td>"+
      '<td><span class="tag t-slate">待回填</span><div class="src">等级 36 个月，期满前 90 天更新</div></td>'+
      "<td>"+nxTxt+"</td>"+
      "<td>"+stTag+"</td>");
    tr.onclick=()=>openPerson(p.id||p.name);
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  labelCells();
})();

/* ---------- 全员台账 ---------- */
let rosterShown = 20;   // 手机卡片模式下一屏先渲染多少人，点「显示更多」再加
function renderRoster(){
  const st=$("#f-stage").value, un=$("#f-unit").value, sta=$("#f-status").value, q=$("#f-q").value.trim();
  const upd=$("#f-update").value;
  let list=D.people.slice();
  if(st) list=list.filter(p=>p.stage===st);
  if(un) list=list.filter(p=>p.unit===un);
  if(sta) list=list.filter(p=>p.status.key===sta);
  if(q) list=list.filter(p=>p.name.includes(q)||String(p.id||"").includes(q));
  if(upd==="stale") list=list.filter(p=>p.staleDays!==null && p.staleDays>90);
  else if(upd==="never") list=list.filter(p=>!p.modifiedAt);
  else if(upd==="recent") list=list.filter(p=>p.staleDays!==null && p.staleDays<=30);
  // 阶段高的在前：教员 → F 类机长 → … → 学员
  const ORD = {red:0, amber:1, yellow:2};
  const rank = x => {
    const al = (x.alerts||[]).filter(a=>ORD[a.lv]!==undefined);
    if(!al.length) return {r:3, d:1e9};
    const r = Math.min(...al.map(a=>ORD[a.lv]));
    const same = al.filter(a=>ORD[a.lv]===r);
    const d = Math.min(...same.map(a=> (a.days===null||a.days===undefined) ? 1e8 : a.days));
    return {r, d};
  };
  list.sort((a,b)=>{
    const ra=rank(a), rb=rank(b);
    if(ra.r!==rb.r) return ra.r-rb.r;
    if(ra.d!==rb.d) return ra.d-rb.d;
    return STAGE_ORDER.indexOf(a.stage)-STAGE_ORDER.indexOf(b.stage) || a.name.localeCompare(b.name,"zh");
  });

  const t=$("#roster");
  t.innerHTML=`<thead><tr>
    <th>姓名</th><th>员工号</th><th>班组</th><th>技术等级</th><th>阶段起算</th><th>年龄</th>
    <th>英语</th><th>下一阶段</th><th>完成度</th><th>状态</th><th>最近期限</th><th>最后更新</th>
  </tr></thead>`;
  const tb=el("tbody");
  const card = isCardMode();
  lastRenderCard = card;
  list.forEach((p,i)=>{
    const r=ratioOf(p);
    const pct=r===null?null:Math.round(r*100);
    const na=nearestAlert(p);
    const en = p.enLevel ? `ICAO${p.enLevel}${p.enExp?`<div class="src">${p.enExp}</div>`:""}` : `<span class="src">未填</span>`;
    const tr=el("tr","click",`
      <td><b>${p.name}</b>${p.isTeacher?' <span class="tag t-brand" style="padding:0 5px">教员</span>':""}${na&&na.lv==="red"?` <span class="tag t-red" style="padding:0 5px">!</span>`:""}</td>
      <td class="src nw">${p.id||"—"}</td>
      <td class="nw">${p.unit||"—"}</td>
      <td class="nw">${p.stageLabel}</td>
      <td class="src nw">${p.stageSince||"—"}</td>
      <td class="num-cell">${p.age??"—"}${p.ageEst?"<span class='src'>*</span>":""}</td>
      <td class="nw">${en}</td>
      <td class="nw">${NEXT[p.stage]||"—"}</td>
      <td>${pct===null?"—":`<span class="bar ${pct>=100?"full":pct>=85?"warn":""}"><i style="width:${Math.min(100,pct)}%"></i></span><span class="bar-txt">${pct}%</span>`}</td>
      <td><span class="tag ${p.status.tag}">${p.status.label}</span></td>
      <td class="src">${na? na.name.replace(/（表内到期日）/g,"")+'<div><span class="tag '+lvTag(na.lv)+'" style="padding:0 6px">'+(na.days===null?"—":dayTxt(na.days))+'</span>'+(na.due?' <span class="src">'+na.due+'</span>':"")+'</div>' : "—"}</td>
      <td class="src">${(function(){
        if(!p.modifiedAt) return '<span class="tag t-red">从未更新</span>';
        const d=p.staleDays;
        const cls = d>90?'t-amber':(d<=30?'t-green':'t-slate');
        return p.modifiedBy+'<div><span class="tag '+cls+'" style="padding:0 6px">'+(d===0?'今天':(d===null?'—':d+' 天前'))+'</span></div>';
      })()}</td>`);
    tr.onclick=()=>openPerson(p.id||p.name);
    if(card && i>=rosterShown) tr.classList.add("tr-paged");
    tb.appendChild(tr);
  });
  if(!list.length) tb.appendChild(el("tr","",`<td colspan="12" class="empty">无符合条件人员</td>`));
  // 手机上一次渲染 123 张卡会把页面拉到两万多像素，先给 20 个，其余按需追加
  if(card && list.length>rosterShown){
    const rest = list.length - rosterShown;
    const more = el("tr","more-row",`<td colspan="12"><button class="morebtn">显示更多 ${Math.min(20,rest)} 人<span class="src">（还有 ${rest} 人）</span></button></td>`);
    more.querySelector("button").onclick=()=>{ rosterShown += 20; renderRoster(); };
    tb.appendChild(more);
  }
  t.appendChild(tb);
  $("#fcount").textContent=`显示 ${list.length} / ${D.people.length} 人`;
  labelCells();
}
(function initFilters(){
  STAGE_ORDER.filter(k=>D.people.some(p=>p.stage===k)).forEach(k=>{
    const o=el("option",null,STAGE_LABEL[k]); o.value=k; $("#f-stage").appendChild(o);
  });
  [...new Set(D.people.map(p=>p.unit).filter(Boolean))].sort().forEach(u=>{
    const o=el("option",null,u); o.value=u; $("#f-unit").appendChild(o);
  });
  ["#f-stage","#f-unit","#f-status","#f-update","#f-q"].forEach(s=>$(s).addEventListener("input",()=>{ rosterShown=20; renderRoster(); }));
})();
renderRoster();

/* ---------- 数据体检 ---------- */
(function(){
  D.gaps.forEach(g=>{
    const val = g.total ? `${g.miss} / ${g.total}` : "表为空";
    $("#gaps").appendChild(el("div","gaprow",`
      <div class="gname">${g.name}</div>
      <div class="gval"><span class="tag ${g.total===0||g.miss>g.total*0.5?"t-red":"t-amber"}">${val}</span></div>
      <div class="gwhy">${g.why}</div>`));
  });
})();

/* ---------- 单人详情 ---------- */
function openPerson(idOrName){
  const p=byId.get(idOrName) || D.people.find(x=>x.name===idOrName);
  if(!p) return;
  const r=ratioOf(p);
  const pct=r===null?null:Math.round(r*100);
  const items=(p.items||[]).map(i=>{
    const cur = i.cur===null||i.cur===undefined ? "—" : (typeof i.cur==="number"? i.cur : i.cur);
    const need = i.need===null||i.need===undefined ? "—" : i.need;
    return `<tr><td>${i.name}${i.note?`<div class="src">${i.note}</div>`:""}</td>
      <td class="num-cell">${cur}</td><td class="num-cell">${need}</td><td>${metCell(i)}</td></tr>`;
  }).join("");

  const alerts=(p.alerts||[]).map(a=>`
    <tr><td>${a.name}</td><td class="num-cell">${a.due||"—"}</td>
    <td><span class="tag ${lvTag(a.lv)}">${dayTxt(a.days)}</span></td>
    <td class="src">${a.action}</td></tr>`).join("");

  const q=p.quals||{};
  const qTxt=[
    ["RNP 资质",q.rnp],["三类资质",q.c3],["昆明机场",q.km],["大连机场",q.dl],
    ["FBOP",q.fbop],["ENEA",q.enea],["ESEA",q.esea],["RNEA",q.rnea],["RSEA",q.rsea]
  ].filter(([k,v])=>v&&v!=="").map(([k,v])=>`
     <div><div class="k">${k}</div><div class="v" style="color:${v==="具备"?"var(--green)":v==="无"?"var(--muted)":"var(--ink)"}">${v}</div></div>`).join("");

  $("#sheet").innerHTML=`
    <div class="top">
      <div>
        <h3>${p.name} <span class="src">${p.id||""}</span></h3>
        <div class="meta">${p.gradeRaw} · ${p.unit||"未填班组"} · ${p.age??"?"}${p.ageEst?"（估算）":""} 岁 · 阶段起算 ${p.stageSince||"未记录"}</div>
        <div class="meta" style="margin-top:2px">最后更新：${p.modifiedBy||"—"} ${(p.modifiedAt||"").slice(0,16)||""}</div>
      </div>
      <button class="x" onclick="closeModal()">✕</button>
    </div>
    <div class="in">
      <div class="kv">
        <div><div class="k">下一阶段</div><div class="v">${NEXT[p.stage]||"—"}</div></div>
        <div><div class="k">最弱项完成度</div><div class="v">${pct===null?"—":pct+"%"}</div></div>
        <div><div class="k">英语</div><div class="v">${p.enLevel?`ICAO${p.enLevel}`:"未填"}${p.enExp?` <span class="src">${p.enExp}</span>`:""}</div></div>
        <div><div class="k">状态</div><div class="v"><span class="tag ${p.status.tag}">${p.status.label}</span></div></div>
      </div>

      ${(p.items&&p.items.length)?`
      <div class="block">
        <h4>晋级条件清单（按表内数据）</h4>
        <table>
          <thead><tr><th>条件</th><th>当前</th><th>要求</th><th>结论</th></tr></thead>
          <tbody>${items}</tbody>
        </table>
        <div class="note">「待回填」表示表中该字段为空，不是不满足。补上数据后这一栏会自动变成判定结果。</div>
      </div>`:`<div class="block"><div class="note">此人当前阶段没有对应的监控表数据（学员、机长、教员阶段暂未纳入条件测算）。</div></div>`}

      ${p.build && p.build.state!=="na"?`
      <div class="block">
        <h4>建经历判定</h4>
        <div class="kv">
          <div><div class="k">目标</div><div class="v">${p.build.name}</div></div>
          <div><div class="k">时间窗口</div><div class="v">${p.build.window? p.build.window+" 天":"—"}</div></div>
          <div><div class="k">已用天数</div><div class="v">${p.build.used??"—"}</div></div>
          <div><div class="k">判定</div><div class="v"><span class="tag ${p.build.tag}">${p.build.text}</span></div></div>
          <div><div class="k">当前小时</div><div class="v">${p.build.curH??"—"}${p.build.needH? " / "+p.build.needH+" h":""}</div></div>
          <div><div class="k">当前起落</div><div class="v">${p.build.curLdg??"—"}${p.build.needLdg? " / "+p.build.needLdg+" 个":""}</div></div>
          <div><div class="k">数据口径</div><div class="v">${p.build.src}</div></div>
          <div><div class="k">剩余缺口</div><div class="v">${(p.build.hGap!=null&&p.build.hGap>0)? p.build.hGap+" h":""}${(p.build.lGap!=null&&p.build.lGap>0)? " "+p.build.lGap+" 个":""}${(p.build.hGap===0&&p.build.lGap===0)||(p.build.hGap===null&&p.build.lGap===null)?"—":""}</div></div>
        </div>
        <div class="note">判定规则：从进入本阶段算起，在时间窗口内把目标经历建满即为按时；超过窗口才算满记“超期完成”；超过窗口仍未建满记“超期未完成”。</div>
      </div>`:""}

      ${p.pipe?`
      <div class="block">
        <h4>阶段晋升进度</h4>
        <div class="kv">
          <div><div class="k">进入本阶段</div><div class="v">${p.pipe.stage?p.stageSince||"未记录":""}</div></div>
          <div><div class="k">已用天数</div><div class="v">${p.pipe.used??"—"}</div></div>
          <div><div class="k">${p.pipe.ctlName}</div><div class="v" style="color:${p.pipe.ctlLeft!==null&&p.pipe.ctlLeft<0?'var(--red)':'inherit'}">${p.pipe.ctlLeft===null?"—":(p.pipe.ctlLeft<0?"超 "+-p.pipe.ctlLeft+" 天":"剩 "+p.pipe.ctlLeft+" 天")}</div></div>
          <div><div class="k">起落缺口</div><div class="v">${p.pipe.gap===null?"待回填":(p.pipe.gap<=0?"已够":Math.round(p.pipe.gap)+(p.pipe.stage==="CP_A1"?" h":" 个"))}</div></div>
          <div><div class="k">近三月月起落</div><div class="v">${p.pipe.avg??"—"}</div></div>
          <div><div class="k">预计达标</div><div class="v">${p.pipe.eta||"—"}</div></div>
          <div><div class="k">报检状态</div><div class="v">${p.pipe.report?(p.pipe.report.checked?"已检查 "+p.pipe.report.checked:p.pipe.report.applied?"已申请"+ (p.pipe.report.waitDays?"，等 "+p.pipe.report.waitDays+" 天":""):p.pipe.report.ready==="是"?"可报检未申请":p.pipe.report.ready==="否"?"未达报检条件":"未填"):"无记录"}</div></div>
          <div><div class="k">带飞教员</div><div class="v">${(p.pipe.report&&p.pipe.report.teacher)||"—"}</div></div>
        </div>
      </div>`:""}

      ${p.upg?`
      <div class="block">
        <h4>升级训练记录</h4>
        <div class="kv">
          <div><div class="k">总经历 / 起落</div><div class="v">${p.upg.totalH??"—"} h / ${p.upg.totalLdg??"—"} 个</div></div>
          <div><div class="k">累计升级次数</div><div class="v" style="color:${(p.upg.times??0)>=2?'var(--red)':'inherit'}">${p.upg.times??"—"} / 3</div></div>
          <div><div class="k">上次升级检查</div><div class="v">${p.upg.lastCheck||"—"}</div></div>
          <div><div class="k">不通过原因</div><div class="v">${p.upg.fail||"—"}</div></div>
          <div><div class="k">已补时间 / 起落</div><div class="v">${p.upg.suppH??"—"} h / ${p.upg.suppLdg??"—"} 个</div></div>
          <div><div class="k">还需补充</div><div class="v">${p.upg.needH==null?"—":p.upg.needH+" h"} / ${p.upg.needLdg==null?"—":p.upg.needLdg+" 个"}</div></div>
          <div><div class="k">模拟机</div><div class="v">${p.upg.sim||"—"} ${p.upg.simDate||""}</div></div>
          <div><div class="k">本场训练</div><div class="v">${p.upg.field||"—"} ${p.upg.fieldDate||""}</div></div>
        </div>
        ${p.upg.remark?`<div class="note">${p.upg.remark}</div>`:""}
      </div>`:""}

      ${p.seat?`
      <div class="block">
        <h4>左座建立机长经历</h4>
        <div class="kv">
          <div><div class="k">模拟机通过</div><div class="v">${p.seat.sim||"—"}</div></div>
          <div><div class="k">本场通过</div><div class="v">${p.seat.field||"—"}</div></div>
          <div><div class="k">左座开始</div><div class="v">${p.seat.start||"—"}</div></div>
          <div><div class="k">累计</div><div class="v">${p.seat.h??"—"} / 250 h，${p.seat.ldg??"—"} / 80 个</div></div>
          <div><div class="k">检查</div><div class="v">${p.seat.checkType||"—"} ${p.seat.checkResult||""} ${p.seat.checkDate||""}</div></div>
          <div><div class="k">机长答辩</div><div class="v">${p.seat.defense||"—"} ${p.seat.defenseResult||""}</div></div>
        </div>
      </div>`:""}

      ${p.toC?`
      <div class="block">
        <h4>转 C 类机长</h4>
        <div class="kv">
          <div><div class="k">二检通过</div><div class="v">${p.toC.second||"—"}<div class="src">${p.toC.secondSrc}</div></div></div>
          <div><div class="k">180 日内控</div><div class="v">${p.toC.due180||"—"}</div></div>
          <div><div class="k">210 日法定</div><div class="v">${p.toC.due210||"—"}</div></div>
          <div><div class="k">聘任日期</div><div class="v">${p.toC.appoint||"—"}</div></div>
          <div><div class="k">A 类机长经历</div><div class="v">${p.toC.capH??"—"} h / ${p.toC.capLdg??"—"} 个</div></div>
          <div><div class="k">检查结论</div><div class="v">${p.toC.result||"未开展"}</div></div>
        </div>
      </div>`:""}

      ${p.teacher?`
      <div class="block">
        <h4>教员资格</h4>
        <div class="kv">
          <div><div class="k">教员等级</div><div class="v">${p.teacher.level||"—"}</div></div>
          <div><div class="k">来源</div><div class="v">${p.teacher.source}</div></div>
          <div><div class="k">固定带飞对象</div><div class="v">${(p.teacher.students||[]).length? p.teacher.students.join("、"):"未指定"}</div></div>
          <div><div class="k">教员等级有效期</div><div class="v" style="color:var(--muted)">待回填（36 个月）</div></div>
        </div>
      </div>`:""}

      ${p.a2law?`
      <div class="block">
        <h4>A2 双红线</h4>
        <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:center; font-size:13px">
          <span class="tag ${(p.a2ctl.days<=60)?"t-amber":"t-slate"}">分部分控线 15 个月：${p.a2ctl.date} · ${dayTxt(p.a2ctl.days)}</span>
          <span class="tag ${(p.a2law.days<=90)?"t-red":"t-slate"}">手册法定红线 24 个月：${p.a2law.date} · ${dayTxt(p.a2law.days)}</span>
        </div>
        <div class="note">分控线来自现有表内的 450 天基准，法定红线来自《飞行技术管理手册》3.4.4.3(5)e 的 24 个日历月。两者并存：分控线管“该动身了”，红线管“已经晚了”。</div>
      </div>`:""}

      ${p.redline?`
      <div class="block">
        <h4>${p.redline.name}</h4>
        <div style="display:flex; gap:14px; align-items:center; flex-wrap:wrap; font-size:13px">
          <span class="tag ${p.redline.days<0?"t-red":"t-amber"}">${p.redline.date} · ${dayTxt(p.redline.days)}</span>
          <span>${p.redline.text}</span>
        </div>
      </div>`:""}

      ${alerts?`
      <div class="block">
        <h4>预警</h4>
        <table><thead><tr><th>项目</th><th>到期</th><th>剩余</th><th>动作</th></tr></thead><tbody>${alerts}</tbody></table>
      </div>`:""}

      ${qTxt?`<div class="block"><h4>运行资质（表内值）</h4><div class="kv">${qTxt}</div></div>`:""}

      ${(p.notes&&p.notes.length)?`<div class="block"><h4>备注</h4><div class="note">${p.notes.join("<br>")}</div></div>`:""}
    </div>`;
  $("#modal").classList.add("on");
  document.body.classList.add("lock");
}
function closeModal(){
  $("#modal").classList.remove("on");
  document.body.classList.remove("lock");
}
$("#modal").addEventListener("click",e=>{ if(e.target.id==="modal") closeModal(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape") closeModal(); });

if (document.querySelector("#v-overview") && document.querySelector("#v-overview").classList.contains("on")) labelCells();

/* ---------- 页脚 ---------- */
$("#foot").innerHTML=`  <div>规则来源：《飞行技术管理手册》R08-28 —— 3.4.4 晋级与训练、3.4.4.3 起落与期限、3.4.4.8 机长等级、5.4 航线资格、6.7-6.9 聘任、6.14 资质监控。</div>
  <div style="margin-top:6px">本页只做三件事：把表内数据算成阶段与缺口、把期限算成剩余天数、把缺失字段列出来。不做推断填充。</div>
  <div style="margin-top:6px">年龄带 * 为按“年龄列 + 表内最后修改时间”估算，出生日期为空时无法精确到 45 周岁边界。</div>`;

/* ---------- 刷新后恢复滚动位置 + 弹出可撤销提示 ---------- */
restoreSession();
$("#exportBtn").onclick = exportView;
setTimeout(syncCardMode, 250);   // 首帧宽度可能还没稳定，补一次卡片模式校正
