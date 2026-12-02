# -*- coding: utf-8 -*-
import sys, re, json, os
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
s = open(os.path.join(ROOT, 'docs', 'kb', 'manual-raw.txt'), encoding='utf-8').read()
pages = {}
for p in s.split('<<<PAGE ')[1:]:
    num, body = p.split('>>>', 1)
    pages[int(num)] = body.strip()
toc = ''.join(pages[i] for i in (10, 11, 12))
toc = re.sub(r'CSN-FLT-02版本号：08修订号：282026-10-31[^\d]*', ' ', toc)
toc = toc.replace('0.4目录', '')
toc = re.sub(r'^\s*10\s*', '', toc)
pieces = re.split(r'\.{3,}', toc)

ID_RE = re.compile(r'^(\d{1,2}(?:\.\d{1,2})*)(\D.*)$')
entries = []
prev_page = 0
prev_id = '0'
def idkey(i):
    return [int(x) for x in i.split('.')]

for pc in pieces:
    pc = pc.strip()
    if not pc:
        continue
    best = None
    for n in (1, 2, 3):
        if len(pc) <= n: break
        head, rest = pc[:n], pc[n:]
        if not head.isdigit(): break
        page = int(head)
        rest = rest.strip()
        if not rest:
            continue
        m = ID_RE.match(rest)
        if not m:
            continue
        cid, title = m.group(1), m.group(2).strip()
        if not title or len(title) > 40:
            continue
        k = idkey(cid)
        ok = page >= prev_page and page <= 193
        seq = (k >= idkey(prev_id)) if k[0] == idkey(prev_id)[0] else (k[0] > idkey(prev_id)[0])
        if ok and seq:
            best = (page, cid, title); break
    if best:
        page, cid, title = best
        entries.append({'id': cid, 'title': title, 'page': page})
        prev_page, prev_id = page, cid
    else:
        print('SKIP', repr(pc[:60]))

print('entries', len(entries))
for e in entries:
    print('%-6s p%-4d %s' % (e['id'], e['page'], e['title']))
os.makedirs(os.path.join(ROOT, '_work'), exist_ok=True)
json.dump(entries, open(os.path.join(ROOT, '_work', 'toc.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
