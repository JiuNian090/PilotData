# -*- coding: utf-8 -*-
"""生成《人员运行资质梳理表》补录模板（122 人，WPS 可直接粘贴）。"""
import json
import re
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parents[1]
DUMP = ROOT / "data" / "work" / "dump.json"
OUT = ROOT / "outputs" / "人员运行资质梳理表-补录模板.xlsx"

NAVY = "1F4E79"
LIGHT = "D9E2F3"
NOTE = "FFF2CC"
GREY = "F2F2F2"
WHITE = "FFFFFF"
THIN = Side(style="thin", color="BFBFBF")

HEADERS = [
    "录入日期", "现技术等级", "姓名", "员工号",
    "换季学习", "应急训练", "危险品", "复训", "安保培训",
    "TRI（仅教员填写）", "机长年度", "ICAO4有效期",
    "体检合格证有效期", "CRM完成日期", "近期经历是否满足（90天3起落）",
    "护照有效期", "机型资格（南航智行显示）", "备注",
]
WIDTHS = [12, 15, 10, 10, 12, 12, 12, 12, 12, 14, 12, 13, 15, 13, 18, 12, 18, 28]
DATE_COLS = [1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16]
FROM_COLS = [5, 6, 7, 8, 9, 10, 11, 14]  # 完成/生效日，系统加周期
STATED_COLS = [12, 13, 16]              # 证书到期日，直接使用


def norm(v):
    return str(v if v is not None else "").strip()


def as_date(v):
    """把 WPS 日期/序列号/字符串转成 date；不能识别返回 None。"""
    s = norm(v)
    if not s:
        return None
    m = re.match(r"^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    try:
        n = float(s)
    except ValueError:
        return None
    if 20000 <= n <= 80000:
        return (datetime(1899, 12, 30) + __import__("datetime").timedelta(days=round(n))).date()
    return None


def rows_of(tables, name):
    rows = tables.get(name) or []
    if not rows:
        return []
    head = [norm(x) for x in rows[0]]
    out = []
    for r in rows[1:]:
        d = {}
        for i, h in enumerate(head):
            d[h] = r[i] if i < len(r) else ""
        out.append(d)
    return out


def main():
    data = json.loads(DUMP.read_text(encoding="utf-8"))
    tables = data["data"]
    base = rows_of(tables, "人员基础信息")
    zj = {norm(r["员工号"]): norm(r.get("实际机型")) for r in rows_of(tables, "深圳基地总经历")}

    people = []
    for r in base:
        name = norm(r.get("姓名"))
        emp = norm(r.get("员工号"))
        if not name or not emp:
            continue
        people.append({
            "name": name,
            "emp": emp,
            "grade": norm(r.get("技术等级")),
            "en": as_date(r.get("英语到期日期")),
            "type": zj.get(emp, ""),
            "teacher": "教员" in norm(r.get("技术等级")),
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    ws = wb.active
    ws.title = "填写说明"
    ws.sheet_view.showGridLines = False

    # ---------- 说明页 ----------
    ws.merge_cells("A1:D1")
    ws["A1"] = "人员运行资质梳理表 · 补录模板"
    ws["A1"].font = Font(name="微软雅黑", size=18, bold=True, color=WHITE)
    ws["A1"].fill = PatternFill("solid", fgColor=NAVY)
    ws["A1"].alignment = Alignment(vertical="center")
    ws.row_dimensions[1].height = 40

    ws.merge_cells("A2:D2")
    ws["A2"] = (f"生成日期：{date.today().isoformat()}　|　共 {len(people)} 人　|　"
                f"教员 {sum(1 for p in people if p['teacher'])} 人　|　"
                "预填：姓名、员工号、技术等级、ICAO 英语到期日、可查到的机型")
    ws["A2"].font = Font(name="微软雅黑", size=10, color="404040")
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[2].height = 32

    intro = [
        ("怎么填", "只填日期和“是/否”，不要写公式、不要改列名、不要插列。"),
        ("哪些列填完成日", "换季学习、应急训练、危险品、复训、安保培训、TRI、机长年度、CRM完成日期。"
                        "这 8 列填“完成/生效日期”，网站自动加周期并减 1 天。"),
        ("哪些列填到期日", "ICAO4有效期、体检合格证有效期、护照有效期。这 3 列填证书上的“有效期至”，网站直接使用。"),
        ("没有的资质", "留空。网站显示“未登记”，不会报“已过期”；不要为了凑数填假日期。"),
        ("TRI", "只有教员填；非教员留空，系统不会把非教员算成缺失。"),
        ("近期经历", "填“是”或“否”；不设到期日，只表示当前是否满足 90 天 3 起落。"),
        ("机型资格", "填文本（如 A320）；没有到期日。"),
        ("填完后", "把“资质补录”工作表整表复制，按列顺序粘贴回 WPS 的《人员运行资质梳理表》，不要只粘值到错列。"),
    ]
    r = 4
    for k, v in intro:
        ws.cell(r, 1, k).font = Font(name="微软雅黑", size=10, bold=True, color=NAVY)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
        c = ws.cell(r, 2, v)
        c.font = Font(name="微软雅黑", size=10)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        ws.row_dimensions[r].height = 38
        r += 1

    r += 1
    ws.cell(r, 1, "字段口径").font = Font(name="微软雅黑", size=12, bold=True, color=NAVY)
    r += 1
    heads = ["列名", "填什么", "系统怎么用", "必填"]
    for i, h in enumerate(heads, 1):
        c = ws.cell(r, i, h)
        c.font = Font(name="微软雅黑", size=10, bold=True, color=WHITE)
        c.fill = PatternFill("solid", fgColor=NAVY)
        c.alignment = Alignment(horizontal="center", vertical="center")
    r += 1
    spec = [
        ("姓名 / 员工号 / 现技术等级", "已预填，核对即可", "匹配人员；不参与到期计算", "是"),
        ("换季学习", "完成日期", "完成日 + 6 个月 − 1 天", "有则填"),
        ("应急训练", "完成日期", "完成日 + 24 个月 − 1 天", "有则填"),
        ("危险品", "完成日期", "完成日 + 24 个月 − 1 天", "有则填"),
        ("复训", "完成日期", "完成日 + 12 个月 − 1 天", "有则填"),
        ("安保培训", "完成日期", "完成日 + 24 个月 − 1 天", "有则填"),
        ("TRI（仅教员填写）", "聘任/完成日期", "完成日 + 36 个月 − 1 天；仅教员", "教员填"),
        ("机长年度", "检查日期", "检查日 + 12 个月 − 1 天", "机长填"),
        ("CRM完成日期", "完成日期", "完成日 + 24 个月 − 1 天", "有则填"),
        ("ICAO4有效期", "证书到期日", "直接使用，不再加周期", "有则填"),
        ("体检合格证有效期", "证书到期日", "直接使用，不再加周期", "有则填"),
        ("护照有效期", "证书到期日", "直接使用，不再加周期", "有则填"),
        ("近期经历是否满足", "是 / 否", "不设到期日；空着=缺数据", "建议填"),
        ("机型资格", "文本，如 A320", "不设到期日", "建议填"),
        ("备注", "自由文本", "仅展示", "否"),
        ("录入日期", "填写当天", "仅记录", "否"),
    ]
    for row in spec:
        for i, v in enumerate(row, 1):
            c = ws.cell(r, i, v)
            c.font = Font(name="微软雅黑", size=9)
            c.alignment = Alignment(wrap_text=True, vertical="top")
            c.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
        ws.row_dimensions[r].height = 30
        r += 1

    ws.column_dimensions["A"].width = 30
    ws.column_dimensions["B"].width = 26
    ws.column_dimensions["C"].width = 52
    ws.column_dimensions["D"].width = 10

    # ---------- 数据页 ----------
    ds = wb.create_sheet("资质补录")
    for i, h in enumerate(HEADERS, 1):
        c = ds.cell(1, i, h)
        c.font = Font(name="微软雅黑", size=10, bold=True, color=WHITE)
        c.fill = PatternFill("solid", fgColor=NAVY if i not in STATED_COLS else "7F6000")
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
        ds.column_dimensions[get_column_letter(i)].width = WIDTHS[i - 1]
        if i in FROM_COLS:
            c.comment = Comment("填完成/生效日期；网站会按资质周期自动算到期日。", "系统")
        elif i in STATED_COLS:
            c.comment = Comment("填证书上的有效期至；网站直接使用，不再加周期。", "系统")
    ds.row_dimensions[1].height = 40
    ds.freeze_panes = "E2"
    ds.auto_filter.ref = f"A1:R{len(people) + 1}"

    for idx, p in enumerate(people, start=2):
        vals = [
            None, p["grade"], p["name"], p["emp"],
            None, None, None, None, None, None, None,
            p["en"], None, None, None, None, p["type"] or None, None,
        ]
        for col, v in enumerate(vals, 1):
            c = ds.cell(idx, col, v)
            c.font = Font(name="微软雅黑", size=9)
            c.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
            c.alignment = Alignment(horizontal="center" if col not in (3, 17, 18) else "left", vertical="center")
            if col in DATE_COLS:
                c.number_format = "yyyy-mm-dd"
            if col in (3, 4, 2, 17) and v:
                c.fill = PatternFill("solid", fgColor=GREY)
        # 需要补录的日期列标浅黄，方便一眼看到工作量
        for col in FROM_COLS + STATED_COLS:
            if not ds.cell(idx, col).value:
                ds.cell(idx, col).fill = PatternFill("solid", fgColor=NOTE)

    # 近期经历下拉
    dv = DataValidation(type="list", formula1='"是,否"', allow_blank=True)
    dv.error = "请填“是”或“否”"
    dv.errorTitle = "近期经历"
    ds.add_data_validation(dv)
    dv.add(f"O2:O{len(people) + 1}")

    # ---------- 概览页 ----------
    ov = wb.create_sheet("补录概览")
    ov.sheet_view.showGridLines = False
    ov["A1"] = "补录工作量"
    ov["A1"].font = Font(name="微软雅黑", size=16, bold=True, color=NAVY)
    ov["A2"] = "浅黄色 = 需要补的日期；灰色 = 已预填，核对即可。"
    ov["A2"].font = Font(name="微软雅黑", size=10, color="404040")
    counts = [
        ("总人数", len(people)),
        ("教员人数（TRI 需填）", sum(1 for p in people if p["teacher"])),
        ("已预填 ICAO 英语到期日", sum(1 for p in people if p["en"])),
        ("已预填机型资格", sum(1 for p in people if p["type"])),
        ("待补：换季学习", len(people)),
        ("待补：应急训练", len(people)),
        ("待补：危险品", len(people)),
        ("待补：复训", len(people)),
        ("待补：安保培训", len(people)),
        ("待补：TRI（教员）", sum(1 for p in people if p["teacher"])),
        ("待补：机长年度", sum(1 for p in people if p["grade"] in ("C类机长", "D类机长", "E类机长", "F类机长", "Z类机长", "A类机长"))),
        ("待补：CRM", len(people)),
        ("待补：体检合格证有效期", len(people)),
        ("待补：护照有效期", len(people)),
        ("待补：近期经历", len(people)),
        ("待补：机型资格", sum(1 for p in people if not p["type"])),
    ]
    r = 4
    for k, v in counts:
        ov.cell(r, 1, k).font = Font(name="微软雅黑", size=10)
        c = ov.cell(r, 2, v)
        c.font = Font(name="微软雅黑", size=10, bold=True)
        c.alignment = Alignment(horizontal="right")
        c.fill = PatternFill("solid", fgColor=LIGHT)
        c.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
        r += 1
    ov.column_dimensions["A"].width = 34
    ov.column_dimensions["B"].width = 12

    wb.save(OUT)
    print(f"saved {OUT}")
    print(f"people={len(people)} teachers={sum(1 for p in people if p['teacher'])} en={sum(1 for p in people if p['en'])} type={sum(1 for p in people if p['type'])}")


if __name__ == "__main__":
    main()

