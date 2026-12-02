# -*- coding: utf-8 -*-
"""流序抽取（不插行）：与原始 PDF 的书写顺序一致，中文可读。"""
import sys, re, zlib, os
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'docs', '《飞行技术管理手册》 R08-28 正文.pdf')
OUT = os.path.join(ROOT, 'docs', 'kb', 'manual-raw.txt')
data = open(P, 'rb').read()
objs = {}
for m in re.finditer(rb'(\d+)\s+0\s+obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)

def stream_of(v):
    m = re.search(rb'stream\r?\n', v)
    if not m: return b''
    s = m.end(); e = v.find(b'endstream', s)
    raw = v[s:e]
    if raw[:2] == b'\r\n': raw = raw[2:]
    elif raw[:1] in (b'\n', b'\r'): raw = raw[1:]
    try: return zlib.decompress(raw)
    except Exception: return raw

def utf16(b):
    try: return b.decode('utf-16-be')
    except Exception: return ''

def parse_cmap(oid):
    s = stream_of(objs[oid]).decode('latin-1'); mp = {}
    for blk in re.findall(r'beginbfchar(.*?)endbfchar', s, re.S):
        for src, dst in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            mp[int(src, 16)] = utf16(bytes.fromhex(dst))
    for blk in re.findall(r'beginbfrange(.*?)endbfrange', s, re.S):
        for lo, hi, dst in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            lo, hi, base = int(lo, 16), int(hi, 16), int(dst, 16)
            for i in range(hi - lo + 1):
                mp[lo + i] = utf16((base + i).to_bytes(2, 'big'))
    return mp

CMAPS = {}
for k, v in objs.items():
    m = re.search(rb'/ToUnicode\s+(\d+)\s+0\s+R', v)
    if m: CMAPS[k] = parse_cmap(int(m.group(1)))

kids = []
for k, v in objs.items():
    if re.search(rb'/Type\s*/Pages', v) and re.search(rb'/Count\s+193', v):
        m = re.search(rb'/Kids\s*\[([^\]]*)\]', v)
        kids = [int(x) for x in re.findall(rb'(\d+)\s+0\s+R', m.group(1))]

def res_fonts(pk):
    v = objs[pk]
    m = re.search(rb'/Font\s*<<([^>]*)>>', v); mp = {}
    if m:
        for alias, ref in re.findall(rb'/([A-Za-z0-9]+)\s+(\d+)\s+0\s+R', m.group(1)):
            mp[alias.decode('latin-1')] = int(ref)
    return mp

TOKEN = re.compile(r"<[0-9A-Fa-f\s]+>|\((?:\\.|[^\\()])*\)|/[^\s/\[\]<>(){}]+|[A-Za-z*'\"]+|[-+]?\d*\.?\d+|\[|\]")

def unescape(raw):
    out = bytearray(); i = 0
    while i < len(raw):
        c = raw[i]
        if c == 0x5c and i + 1 < len(raw):
            n = raw[i+1]; mp = {0x6e:10,0x72:13,0x74:9,0x62:8,0x66:12}
            if n in mp: out.append(mp[n]); i += 2; continue
            if 0x30 <= n <= 0x37:
                j = i+1; o = b''
                while j < len(raw) and len(o) < 3 and 0x30 <= raw[j] <= 0x37:
                    o += bytes([raw[j]]); j += 1
                out.append(int(o, 8) & 0xFF); i = j; continue
            out.append(n); i += 2; continue
        out.append(c); i += 1
    return bytes(out)

def page_text(pk):
    v = objs[pk]
    refs = []
    m = re.search(rb'/Contents\s*\[([^\]]*)\]', v)
    if m: refs = [int(x) for x in re.findall(rb'(\d+)\s+0\s+R', m.group(1))]
    else:
        m = re.search(rb'/Contents\s+(\d+)\s+0\s+R', v)
        if m: refs = [int(m.group(1))]
    fonts = res_fonts(pk); cur = None; lastname = None
    parts = []
    for r in refs:
        s = stream_of(objs[r])
        if not s: continue
        t = s.decode('latin-1')
        for mm in TOKEN.finditer(t):
            tok = mm.group(0)
            if tok[0] == '/' and len(tok) > 1 and tok[1] not in '0123456789+-.':
                lastname = tok[1:]; continue
            if tok[0] == '<':
                h = re.sub(r'\s+', '', tok[1:-1])
                if len(h) % 4: h = h[:-1]
                try: b = bytes.fromhex(h)
                except Exception: continue
            elif tok[0] == '(':
                b = unescape(tok[1:-1].encode('latin-1'))
            elif tok == 'Tf':
                if lastname: cur = fonts.get(lastname)
                continue
            else:
                continue
            if cur in CMAPS:
                mp = CMAPS[cur]
                parts.append(''.join(mp.get((b[i] << 8) | b[i+1], '') for i in range(0, len(b) - 1, 2)))
            else:
                parts.append(utf16(b))
    txt = ''.join(parts)
    txt = re.sub(r'(303883\s*邱启乐\s*)+', '', txt)
    return txt

buf = []
for idx, pk in enumerate(kids, 1):
    buf.append('\n<<<PAGE %d>>>\n%s' % (idx, page_text(pk)))
res = ''.join(buf)
open(OUT, 'w', encoding='utf-8').write(res)
print('written', OUT, len(res))
for i in (0, 1, 45):
    seg = res.split('<<<PAGE ')[i+1]
    print('\n--- sample', seg[:600])
