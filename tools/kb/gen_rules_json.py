# -*- coding: utf-8 -*-
"""把 rules-train.md / rules-qual.md 的规则表合并成机器可读的 rules-v2.json。

用法：python tools/kb/gen_rules_json.py
输出：docs/kb/rules-v2.json （267 条：条款号/主题/判定条件/阈值/适用对象/触发后果/来源/存疑/所属节）
"""
import io
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KB = os.path.join(ROOT, "docs", "kb")

SRC = [
    ("train", "rules-train.md", "45-106", "第 3 章 飞行训练管理"),
    ("qual", "rules-qual.md", "107-169", "第 4-7 章 技术检查 / 航线资格 / 人员管理 / 执照"),
]


def cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def parse(path):
    rows = []
    with io.open(path, encoding="utf-8") as f:
        for raw in f:
            line = raw.rstrip("\n")
            if not line.startswith("|"):
                continue
            cs = cells(line)
            if len(cs) < 6 or not re.match(r"^\d", cs[0]):
                continue
            if cs[0] == "条款号" or set(cs[0]) <= set("-: "):
                continue
            doubt = "⚠" in cs[0]
            rows.append({
                "clause": cs[0].replace("⚠", "").strip(),
                "topic": cs[1],
                "cond": cs[2],
                "threshold": cs[3],
                "subject": cs[4],
                "effect": cs[5],
                "doubt": doubt,
            })
    return rows


def parse_doubts(path):
    """存疑清单：`1. **3.17.3.3(2) 与 (3) …**：…` → 取粗体开头的完整条款号（含括号）"""
    out = []
    with io.open(path, encoding="utf-8") as f:
        for line in f:
            m = re.match(r"^\s*\d+\.\s+\*\*(\d[\d.]*(?:\([0-9a-zA-Z]{1,3}\))?)", line)
            if m:
                out.append(m.group(1))
    return out


def main():
    rules, sources = [], []
    for key, fn, pages, title in SRC:
        rows = parse(os.path.join(KB, fn))
        doubts = parse_doubts(os.path.join(KB, fn))
        for r in rows:
            r["source"] = key
            # 表格里的 ⚠ 或存疑清单点名（含括号的完整前缀）都算待确认
            if not r["doubt"]:
                for d in doubts:
                    if r["clause"].startswith(d):
                        r["doubt"] = True
                        r["doubtNote"] = d
                        break
        print("%-6s 存疑清单 %d 条" % (key, len(doubts)))
        rules += rows
        sources.append({"key": key, "file": fn, "pages": pages, "title": title, "count": len(rows)})
        print("%-6s %-18s %4d 条" % (key, fn, len(rows)))

    # 用 clauses.json 补所属节（说明页按节分组）
    sec_of = {}
    try:
        kb = json.load(io.open(os.path.join(KB, "clauses.json"), encoding="utf-8"))
        for s in kb["sections"]:
            for c in s.get("clauses", []):
                sec_of[str(c.get("id"))] = {"id": s.get("id"), "title": s.get("title"), "page": s.get("page")}
    except Exception as e:  # noqa: BLE001
        print("警告：读不到 clauses.json（%s），章节索引留空" % e)

    for r in rules:
        head = re.split(r"[／/]", r["clause"])[0].strip()
        s = sec_of.get(head) or {}
        r["section"] = s.get("id")
        r["sectionTitle"] = s.get("title")
        r["sectionPage"] = s.get("page")

    doubt = sum(1 for r in rules if r["doubt"])
    out = {
        "schema": "szx-rules/v2",
        "manual": {
            "name": "《飞行技术管理手册》CSN-FLT-02",
            "version": "R08-28",
            "effective": "2026-10-31",
            "sha256": "e3ad8b9ec5a95ea54ed81635dc5b91be67b4f1be4b5d08673289d0f127e05f28",
        },
        "sources": sources,
        "counts": {"total": len(rules), "train": len([r for r in rules if r["source"] == "train"]),
                   "qual": len([r for r in rules if r["source"] == "qual"]), "doubt": doubt},
        "rules": rules,
    }
    dst = os.path.join(KB, "rules-v2.json")
    with io.open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("合计 %d 条（train %d / qual %d，存疑 %d）→ %s  %.0fKB" % (
        out["counts"]["total"], out["counts"]["train"], out["counts"]["qual"], doubt,
        dst, os.path.getsize(dst) / 1024))


if __name__ == "__main__":
    main()
