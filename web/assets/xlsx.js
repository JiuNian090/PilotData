/* 极简 xlsx / csv 读取：拆 zip + DecompressionStream 解压 + 解析工作表。
   纯浏览器实现，文件不会离开本机。读出来的每一张表都带工作表名。 */
(function (root) {
"use strict";

/* --- 极简 xlsx 读取：拆 zip + 解压 + 解析工作表 --- */
async function inflateRaw(u8, maxBytes){
  const ds=new DecompressionStream("deflate-raw");
  const reader=new Blob([u8]).stream().pipeThrough(ds).getReader();
  const chunks=[]; let total=0;
  while(true){
    const r=await reader.read();
    if(r.done) break;
    chunks.push(r.value); total+=r.value.length;
    if(maxBytes && total>=maxBytes){
      try{ await reader.cancel(); }catch(e){}
      break;
    }
  }
  const out=new Uint8Array(total); let p=0;
  for(const c of chunks){ out.set(c,p); p+=c.length; }
  return out;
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
    const method=dv.getUint16(p+10,true), csize=dv.getUint32(p+20,true), usize=dv.getUint32(p+24,true);
    const nlen=dv.getUint16(p+28,true), elen=dv.getUint16(p+30,true), clen=dv.getUint16(p+32,true);
    const lho=dv.getUint32(p+42,true);
    const name=dec.decode(u8.subarray(p+46,p+46+nlen));
    const lnlen=dv.getUint16(lho+26,true), lelen=dv.getUint16(lho+28,true);
    const start=lho+30+lnlen+lelen;
    const raw=u8.subarray(start,start+csize);
    /* 大工作表（常见于“格式刷到 1048576 行”的任务表）只解压头部，
       避免为了前几百行把几十 MB 全解出来、卡住主线程。 */
    out[name]= method===0 ? raw : await inflateRaw(raw, usize > 8*1024*1024 ? 2*1024*1024 : 0);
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
function parseSheetXml(xml, shared, maxRows){
  const rows=[]; const rowRe=/<row[^>]*>([\s\S]*?)<\/row>/g; let rm;
  const cap = maxRows || 20000;
  let seen = 0;
  while((rm=rowRe.exec(xml))){
    /* 有些工作簿会把空行/格式行写到 1048576 行，整表 XML 可达几十 MB。
       只取前 cap 行，并跳过没有单元格的空行，避免无意义的解析。 */
    if(++seen > cap) break;
    if(rm[1].indexOf("<c") < 0) continue;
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

function sheetNumber(name){ const m = /sheet(\d+)\.xml$/.exec(name); return m ? +m[1] : 0; }

// 从 workbook.xml + rels 还原「sheetN.xml -> 工作表名」
// 注意：Excel / openpyxl 写出的 Rel 属性顺序不固定（Target 可能在 Id 之前），必须逐个取属性
function tagAttrs(tag) {
  const o = {}; let m;
  const re = /([\w:.-]+)\s*=\s*"([^"]*)"/g;
  while ((m = re.exec(tag))) o[m[1]] = m[2];
  return o;
}

function sheetNameMap(files, dec) {
  const wb = files["xl/workbook.xml"]; if (!wb) return {};
  const relsXml = files["xl/_rels/workbook.xml.rels"] ? dec.decode(files["xl/_rels/workbook.xml.rels"]) : "";
  const rel = {};
  (relsXml.match(/<Relationship\b[^>]*>/g) || []).forEach(t => {
    const a = tagAttrs(t);
    if (a.Id && a.Target) rel[a.Id] = a.Target;
  });
  const map = {};
  (dec.decode(wb).match(/<sheet\b[^>]*>/g) || []).forEach(t => {
    const a = tagAttrs(t);
    const rid = a["r:id"];
    if (!a.name || !rid || !rel[rid]) return;
    let p = rel[rid].replace(/^\/+/, "").replace(/^\.\//, "");
    if (p.indexOf("xl/") !== 0) p = "xl/" + p;
    map[p] = unescapeXml(a.name);
  });
  return map;
}

async function readWorkbook(file, opts) {
  opts = opts || {};
  const u8 = new Uint8Array(await file.arrayBuffer());
  const files = await unzip(u8);
  const dec = new TextDecoder();
  let shared = [];
  if (files["xl/sharedStrings.xml"]) shared = parseSharedXml(dec.decode(files["xl/sharedStrings.xml"]));
  const names = sheetNameMap(files, dec);
  const keys = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
    .sort((a, b) => sheetNumber(a) - sheetNumber(b));
  return keys.map((k, i) => ({ name: names[k] || ("工作表" + (i + 1)), file: k, rows: parseSheetXml(dec.decode(files[k]), shared, opts.maxRows) }));
}

// 多表工作簿 -> { 表名: rows[][] }，喂给规则引擎
async function readSheets(file, opts) {
  const list = await readWorkbook(file, opts);
  const out = {};
  list.forEach(s => { out[s.name] = s.rows; });
  return { list: list, data: out };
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

const api = { readWorkbook: readWorkbook, readSheets: readSheets, parseCsv: parseCsv, pickTable: pickTable };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.SZXlsx = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
