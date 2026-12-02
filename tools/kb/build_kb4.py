# -*- coding: utf-8 -*-
"""最终 KB：章节 + 条款 + 规则表合并 + 覆盖率校验。"""
import sys, re, json, os
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + os.sep
KBD = ROOT + 'docs/kb/'
os.makedirs(ROOT + '_work', exist_ok=True)
full = open(KBD + 'manual.txt', encoding='utf-8').read()
anchors = json.load(open(ROOT + '_work/anchors.json', encoding='utf-8'))

def clean(t):
    t = re.sub(r'<<<PAGE \d+>>>', ' ', t)
    t = re.sub(r'\s+', ' ', t)
    return t.strip()

sections = []
for i, a in enumerate(anchors):
    end = anchors[i + 1]['idx'] if i + 1 < len(anchors) else len(full)
    body = clean(full[a['idx']:end])
    sec = {'id': a['id'], 'title': a['title'], 'page': a['page'], 'chars': len(body), 'text': body}
    sections.append(sec)

CL = re.compile(r'(\d{1,2}(?:\.\d{1,2}){1,3})\s*(?=[\u4e00-\u9fa5（(])')
for sec in sections:
    if '.' not in sec['id']:
        continue
    base = [int(x) for x in sec['id'].split('.')]
    found, last = [], None
    for m in CL.finditer(sec['text']):
        cid = m.group(1)
        parts = [int(x) for x in cid.split('.')]
        if parts[:len(base)] != base or len(parts) <= len(base):
            continue
        if last is not None and parts <= last:
            continue
        found.append((m.start(), cid)); last = parts
    cl = []
    for j, (st, cid) in enumerate(found):
        en = found[j + 1][0] if j + 1 < len(found) else len(sec['text'])
        txt = sec['text'][st:en].strip()
        if len(txt) >= 20:
            cl.append({'id': cid, 'text': txt})
    if cl:
        sec['clauses'] = cl

chapters = [s for s in sections if '.' not in s['id']]
json.dump({'manual': 'CSN-FLT-02 飞行技术管理手册 R08-28（生效 2026-10-31）',
           'source_pdf': 'docs/《飞行技术管理手册》 R08-28 正文.pdf',
           'extractor': 'ToUnicode CMap 流序抽取 → 目录锚点切分（tools/kb/extract_flat.py, tocparse.py, anchors2.py, build_kb4.py）',
           'chapters': chapters, 'sections': sections},
          open(KBD + 'clauses.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- 规则表合并 ----------
def parse_md(path, chapter):
    rules = []
    if not os.path.exists(path):
        return rules
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line.startswith('|'): continue
        cells = [c.strip() for c in line.strip('|').split('|')]
        if len(cells) < 6: continue
        cid = cells[0].replace('⚠', '').strip()
        if not re.match(r'^\d+(\.\d+)*', cid): continue
        rules.append({'clause': cid, 'topic': cells[1], 'cond': cells[2], 'threshold': cells[3],
                      'subject': cells[4], 'effect': cells[5], 'chapter': chapter,
                      'doubt': '⚠' in line})
    return rules

rules = parse_md(KBD + 'rules-train.md', '3') + parse_md(KBD + 'rules-qual.md', '4-7')

# 条款索引（用于覆盖率校验）
all_ids = []
for s in sections:
    all_ids.append(s['id'])
    all_ids += [c['id'] for c in s.get('clauses', [])]
all_ids_set = set(all_ids)
def covered(cid):
    base = re.sub(r'[（(].*$', '', cid).strip()
    if base in all_ids_set:
        return True
    return any(x.startswith(base + '.') for x in all_ids_set)

for r in rules:
    r['in_kb'] = covered(r['clause'])

json.dump({'source': 'R08-28（生效 2026-10-31）', 'count': len(rules),
           'covered': sum(1 for r in rules if r['in_kb']), 'rules': rules},
          open(KBD + 'rules.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

miss = sorted({r['clause'] for r in rules if not r['in_kb']})
print('sections', len(sections), 'clauses', sum(len(s.get('clauses', [])) for s in sections))
print('rules', len(rules), 'covered', sum(1 for r in rules if r['in_kb']), 'miss', len(miss))
print('missed sample', miss[:15])

# ---------- 索引 ----------
lines = ['# 手册条款索引（自动生成）', '',
         '- 源：`docs/《飞行技术管理手册》 R08-28 正文.pdf`（193 页，版本 08 修订 28，生效 2026-10-31）',
         '- 全文：`docs/kb/manual.txt`（`<<<PAGE n>>>` 页标记）',
         '- 结构化：`docs/kb/clauses.json`（%d 节 / %d 条款）' % (len(sections), sum(len(s.get('clauses', [])) for s in sections)),
         '- 规则库：`docs/kb/rules.json`（%d 条，%d 条可在正文定位）' % (len(rules), sum(1 for r in rules if r['in_kb'])),
         '- 查询：`python tools/kb.py 3.4.4.3`、`python tools/kb.py 90天`', '']
cur = None
for s in sections:
    ch = s['id'].split('.')[0]
    if ch != cur:
        c = [x for x in chapters if x['id'] == ch]
        lines.append('\n## 第 %s 章 %s（p%s）' % (ch, c[0]['title'] if c else '', s['page']))
        cur = ch
    n = len(s.get('clauses', []))
    lines.append('- **%s %s** — p%s，%d 字%s' % (s['id'], s['title'], s['page'], s['chars'], ('，%d 条' % n) if n else ''))
open(KBD + 'index.md', 'w', encoding='utf-8').write('\n'.join(lines))
print('wrote index.md')
