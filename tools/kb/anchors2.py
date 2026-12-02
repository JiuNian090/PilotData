# -*- coding: utf-8 -*-
"""在去空白归一化文本上定位标题锚点（容忍排版插入的空格）。"""
import sys, re, json, os
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + os.sep
full = open(ROOT + 'docs/kb/manual.txt', encoding='utf-8').read()
page_starts = [(m.start(), int(m.group(1))) for m in re.finditer(r'<<<PAGE (\d+)>>>', full)]

# 归一化（去空白）并记录映射
norm_chars = []
norm2orig = []
for i, ch in enumerate(full):
    if not ch.isspace():
        norm_chars.append(ch)
        norm2orig.append(i)
norm = ''.join(norm_chars)

def page_of(idx):
    lo, hi = 0, len(page_starts) - 1
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if page_starts[mid][0] <= idx: lo = mid
        else: hi = mid - 1
    return page_starts[lo][1], idx - page_starts[lo][0]

toc = [e for e in json.load(open(ROOT + '_work/toc.json', encoding='utf-8')) if e['id'] != '0']

def locate(pat):
    out = []
    start = 0
    while True:
        j = norm.find(pat, start)
        if j < 0: break
        o = norm2orig[j]
        pg, off = page_of(o)
        out.append((o, pg, off))
        start = j + 1
    return out

anchors = []
prev = -1
for e in toc:
    cands = []
    for pat in (e['id'] + e['title'], e['title']):
        cands = [c for c in locate(pat) if 1 <= c[1] <= 193 and not (10 <= c[1] <= 12)]
        if cands: break
    if not cands:
        print('MISS', e['id'], e['title']); continue
    near = [c for c in cands if abs(c[1] - e['page']) <= 4]
    pool = near or cands
    forward = [c for c in pool if c[0] > prev]
    pick = min(forward or pool, key=lambda c: (abs(c[1] - e['page']), c[2]))
    anchors.append({'id': e['id'], 'title': e['title'], 'idx': pick[0], 'page': pick[1],
                    'off': pick[2], 'toc_page': e['page']})
    prev = max(prev, pick[0])

# 按位置排序（同页内按 off）
anchors.sort(key=lambda a: a['idx'])
print('anchors', len(anchors), '/', len(toc))
json.dump(anchors, open(ROOT + '_work/anchors.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
bad = [a for a in anchors if a['id'].count('.') == 0]
print('chapters:', [(a['id'], a['page']) for a in bad])
for a in anchors:
    if a['id'].startswith('3.') or a['id'].startswith('5.'):
        print('%-6s p%-4s off%-5d %s' % (a['id'], a['page'], a['off'], a['title']))
