// 把云端拉下来的分页记录合并成 gen.js 认识的 dump.json
const fs = require('fs');
const path = require('path');

const work = path.join(__dirname, '..', 'data', 'work');
const cloudDir = path.join(work, 'cloud');
const schema = JSON.parse(fs.readFileSync(path.join(work, 'schema.json'), 'utf8'));
const sheets = schema.data.detail.sheets;

function cellVal(v){
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) {
    // 附件 / 多选 / 人员等结构：取可读文本
    const parts = v.map(x => {
      if (typeof x === 'string') return x;
      if (x && typeof x === 'object') return x.name || x.text || x.file_name || x.title || '';
      return '';
    }).filter(Boolean);
    return parts.join('、');
  }
  if (typeof v === 'object') return v.name || v.text || v.title || '';
  return '';
}

const out = { sheets: [], data: {} };
let totalRec = 0;

for (const s of sheets){
  const prefix = String(s.id) + '_';
  const files = fs.readdirSync(cloudDir)
    .filter(f => f.startsWith(prefix) && f.endsWith('.json') && !f.endsWith('.err'))
    .sort((a, b) => parseInt(a.split('_')[1]) - parseInt(b.split('_')[1]));

  const records = [];
  for (const f of files){
    try{
      const j = JSON.parse(fs.readFileSync(path.join(cloudDir, f), 'utf8'));
      const recs = (j.data && j.data.detail && j.data.detail.records) || [];
      records.push(...recs);
    }catch(e){
      console.error('解析失败:', f, e.message);
    }
  }

  const fieldNames = (s.fields || []).map(f => f.name);
  const extra = new Set();
  records.forEach(r => Object.keys(r.fields || {}).forEach(k => { if (!fieldNames.includes(k)) extra.add(k); }));
  const headers = fieldNames.concat([...extra]);

  const rows = [headers];
  for (const r of records){
    rows.push(headers.map(h => cellVal((r.fields || {})[h])));
  }

  out.data[s.name] = rows;
  out.sheets.push({ name: s.name, file: '' });
  totalRec += records.length;
}

fs.writeFileSync(path.join(work, 'dump.json'), JSON.stringify(out, null, 1), 'utf8');
console.log(`合并完成：${sheets.length} 张表，${totalRec} 条记录 -> data/work/dump.json`);
