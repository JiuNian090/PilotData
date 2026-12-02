# -*- coding: utf-8 -*-
"""rules-v2.json → web/assets/rules-catalog.js（说明页用的紧凑目录，267 条）

用法：python tools/kb/gen_catalog_js.py
浏览器里 window.SZRuleCatalog = { counts, manual, rows }, rows 为
[clause, topic, cond, threshold, subject, effect, source, doubt, section, sectionTitle, page]
"""
import io
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = os.path.join(ROOT, "docs", "kb", "rules-v2.json")
dst = os.path.join(ROOT, "web", "assets", "rules-catalog.js")

kb = json.load(io.open(src, encoding="utf-8"))
rows = []
for r in kb["rules"]:
    rows.append([
        r.get("clause", ""), r.get("topic", ""), r.get("cond", ""), r.get("threshold", ""),
        r.get("subject", ""), r.get("effect", ""), r.get("source", ""), 1 if r.get("doubt") else 0,
        r.get("section") or "", r.get("sectionTitle") or "", r.get("sectionPage") or 0,
    ])

payload = {
    "schema": "szx-rules-catalog/v1",
    "manual": kb.get("manual"),
    "counts": kb.get("counts"),
    "sources": kb.get("sources"),
    "rows": rows,
}
js = "/* 自动生成：tools/kb/gen_catalog_js.py（源 docs/kb/rules-v2.json），请勿手改 */\n"
js += "(function(root){root.SZRuleCatalog=" + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";" + \
      "if(typeof module!=='undefined'&&module.exports)module.exports=root.SZRuleCatalog;})(typeof globalThis!=='undefined'?globalThis:this);\n"
with io.open(dst, "w", encoding="utf-8") as f:
    f.write(js)
print("写入 %s  %d 行  %.0fKB" % (dst, len(rows), os.path.getsize(dst) / 1024))
