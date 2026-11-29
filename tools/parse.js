const fs = require('fs');
const path = require('path');
const W = require('path').join(__dirname,'..','data','work','unz');

function readF(p){ return fs.readFileSync(path.join(W, p), 'utf8'); }
function decodeEntities(s){
  return s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
          .replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,d)=>String.fromCharCode(+d))
          .replace(/&amp;/g,'&');
}
// sharedStrings
const ssXml = readF('xl/sharedStrings.xml');
const shared = [];
{
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>/g; let m;
  while((m = re.exec(ssXml))){
    const inner = m[1];
    let txt = '';
    const tre = /<t\b[^>]*>([\s\S]*?)<\/t>/g; let t;
    while((t = tre.exec(inner))) txt += decodeEntities(t[1]);
    shared.push(txt);
  }
}
// workbook sheets
const wb = readF('xl/workbook.xml');
const rels = readF('xl/_rels/workbook.xml.rels');
const relMap = {};
{
  const re = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g; let m;
  while((m = re.exec(rels))) relMap[m[1]] = m[2].replace(/^\/?xl\//,'').replace(/^\.\.\//,'');
}
const sheets = [];
{
  const re = /<sheet\b[^>]*name="([^"]+)"[^>]*sheetId="([^"]*)"[^>]*r:id="([^"]+)"/g; let m;
  while((m = re.exec(wb))) sheets.push({name: decodeEntities(m[1]), file: relMap[m[3]]});
}
// also handle r:id before sheetId ordering
if(!sheets.length){
  const re2 = /<sheet\b([^>]*)\/>/g; let m2;
  while((m2 = re2.exec(wb))){
    const attrs = m2[1];
    const name = /name="([^"]*)"/.exec(attrs);
    const rid = /r:id="([^"]*)"/.exec(attrs);
    if(name && rid) sheets.push({name: decodeEntities(name[1]), file: relMap[rid[1]]});
  }
}

function colToIdx(ref){
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for(const ch of letters) n = n*26 + (ch.charCodeAt(0)-64);
  return n-1;
}
function readSheet(file){
  const xml = readF('xl/' + file.replace(/^xl\//,''));
  const rows = [];
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g; let rm;
  while((rm = rowRe.exec(xml))){
    const cells = [];
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let cm;
    while((cm = cRe.exec(rm[2]))){
      const attrs = cm[1] || '';
      const body = cm[2] || '';
      const refM = /r="([A-Z]+\d+)"/.exec(attrs);
      if(!refM) continue;
      const idx = colToIdx(refM[1]);
      const tM = /t="([^"]+)"/.exec(attrs);
      const type = tM ? tM[1] : 'n';
      let val = '';
      if(type === 's'){
        const v = /<v>([\s\S]*?)<\/v>/.exec(body); if(v) val = shared[+v[1]] ?? '';
      } else if(type === 'inlineStr'){
        const t = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body); if(t) val = decodeEntities(t[1]);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body); if(v) val = v[1];
      }
      cells[idx] = val;
    }
    rows.push(cells);
  }
  return rows;
}

const out = {};
sheets.forEach(s=>{
  try{
    if(s.file) out[s.name] = readSheet(s.file);
  }catch(e){ out[s.name] = {error: String(e)}; }
});
fs.writeFileSync(require('path').join(__dirname,'..','data','work','dump.json'), JSON.stringify({sheets, data: out}, null, 1), 'utf8');
console.log('sheets:', sheets.map(s=>s.name).join(' | '));

