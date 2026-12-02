# -*- coding: utf-8 -*-
"""手册知识库查询（无需读 PDF）。

用法：
  python tools/kb.py 3.4.4.3        # 按条款号，打印该条全文 + 上下文
  python tools/kb.py 90天            # 按关键词全文检索
  python tools/kb.py --list          # 列出章节
  python tools/kb.py 3.4.4.3 --json  # 机器可读
"""
import sys, json, re, os
try:
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, 'docs', 'kb', 'clauses.json')

def load():
    with open(KB, encoding='utf-8') as f:
        return json.load(f)

def fmt(sec, clause=None):
    head = '%s %s（p%s）' % (sec['id'], sec['title'], sec['page'])
    if clause:
        return '%s\n  ▶ %s %s' % (head, clause['id'], clause['text'][len(clause['id']):].strip())
    return '%s\n%s' % (head, sec['text'])

def main(argv):
    db = load()
    args = [a for a in argv if not a.startswith('--')]
    as_json = '--json' in argv
    if not args or '--list' in argv:
        for sec in db['sections']:
            print('%-6s p%-4s %-30s %s' % (sec['id'], sec['page'], sec['title'],
                                           ('%d 条' % len(sec['clauses'])) if sec.get('clauses') else ''))
        return
    q = args[0]
    hits = []
    for sec in db['sections']:
        for cl in sec.get('clauses', []):
            if cl['id'] == q or cl['id'].startswith(q + '.'):
                hits.append({'section': sec, 'clause': cl})
        if not hits and sec['id'] == q:
            hits.append({'section': sec, 'clause': None})
    if hits:
        for h in hits[:20]:
            print(fmt(h['section'], h['clause']))
            print()
        if as_json:
            print(json.dumps(hits, ensure_ascii=False))
        return
    # 关键词检索
    out = []
    for sec in db['sections']:
        for cl in sec.get('clauses', []):
            if q in cl['text']:
                out.append({'sec': sec['id'], 'page': sec['page'], 'clause': cl['id'], 'text': cl['text']})
        if q in sec['text'] and not sec.get('clauses'):
            out.append({'sec': sec['id'], 'page': sec['page'], 'clause': None, 'text': sec['text']})
    if as_json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return
    print('命中 %d 处（关键词：%s）\n' % (len(out), q))
    for o in out[:15]:
        t = o['text']
        k = t.find(q)
        s = max(0, k - 60); e = min(len(t), k + 120)
        print('[%s p%s] %s …%s…' % (o['sec'], o['page'], o['clause'] or '-', t[s:e]))
        print()

if __name__ == '__main__':
    main(sys.argv[1:])
