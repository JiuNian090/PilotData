/* 健康与体检：月度健康信息收集（身高/体重/BMI/血压/锻炼/饮酒/抽烟）。
   与飞行资质无关，但影响体检合格证与出勤，单独成页。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const TAB = "健康信息收集_月度";

  function num(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).replace(/[^\d.\-]/g, "");
    if (!s) return null;
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  function read(D) {
    const t = (D.raw || {})[TAB];
    if (!t || !t.cols) return [];
    const idx = {};
    t.cols.forEach(function (c, i) { idx[String(c).trim()] = i; });
    const pick = function (r, names) {
      for (let i = 0; i < names.length; i++) if (idx[names[i]] !== undefined) return r[idx[names[i]]];
      return "";
    };
    return t.rows.map(function (r) {
      return {
        name: String(pick(r, ["姓名"]) || "").trim(),
        emp: String(pick(r, ["员工号"]) || "").trim(),
        h: num(pick(r, ["身高（米）", "身高"])),
        w: num(pick(r, ["目前体重（KG）", "体重（KG）", "体重"])),
        bmi: num(pick(r, ["BMI"])),
        high: num(pick(r, ["血压（高压）", "高压"])),
        low: num(pick(r, ["血压（低压）", "低压"])),
        exercise: num(pick(r, ["月锻炼次数（半小时以上）", "月锻炼次数"])),
        drink: num(pick(r, ["月饮酒次数"])),
        smoke: num(pick(r, ["日均抽烟数量（支）", "日均抽烟数量"])),
        grade: String(pick(r, ["体重分级"]) || "").trim(),
        date: String(pick(r, ["填写时间", "提交时间"]) || "").trim()
      };
    }).filter(function (x) { return x.name || x.emp; });
  }

  function lv(x) {
    if (x.bmi === null) return "gray";
    if (x.bmi >= 28) return "red";
    if (x.bmi >= 24) return "amber";
    return "green";
  }
  function lvText(x) {
    if (x.bmi === null) return "未填";
    if (x.bmi >= 28) return "超限";
    if (x.bmi >= 24) return "偏高";
    return "正常";
  }
  function bpBad(x) { return (x.high !== null && x.high >= 140) || (x.low !== null && x.low >= 90); }
  function smokeBad(x) { return x.smoke !== null && x.smoke >= 20; }

  function render(wrap, ctx) {
    const D = ctx.D;
    const list = read(D);
    const n = list.length;
    const over = list.filter(function (x) { return x.bmi !== null && x.bmi >= 28; }).length;
    const high = list.filter(function (x) { return x.bmi !== null && x.bmi >= 24 && x.bmi < 28; }).length;
    const miss = list.filter(function (x) { return x.bmi === null; }).length;
    const people = {};
    list.forEach(function (x) { const k = x.emp || x.name; if (k) people[k] = 1; });

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "健康记录", value: n, sub: Object.keys(people).length + " 人 · 月度填报" }));
    kpis.appendChild(U.kpi({ label: "BMI ≥ 28（超限）", value: over, level: over ? "red" : "", sub: over ? "需关注体检与减重" : "无超限" }));
    kpis.appendChild(U.kpi({ label: "BMI 24–28（偏高）", value: high, level: high ? "amber" : "", sub: "建议运动与饮食干预" }));
    kpis.appendChild(U.kpi({ label: "未填 BMI", value: miss, level: miss ? "gray" : "", sub: "补数据才能判" }));
    wrap.appendChild(kpis);

    /* 分布 */
    const dist = U.el("div", "card");
    const dh = U.el("header");
    dh.appendChild(U.el("h3", null, "BMI 分布"));
    dh.appendChild(U.el("span", "hint", "按《飞行技术管理手册》体检相关口径只做提示，不替代航医结论"));
    dist.appendChild(dh);
    const db = U.el("div", "body");
    const max = Math.max(over, high, n - over - high - miss, miss, 1);
    [["超限 ≥28", over, "red"], ["偏高 24–28", high, "amber"], ["正常 <24", n - over - high - miss, "green"], ["未填", miss, "gray"]].forEach(function (row) {
      const r = U.el("div", "fr");
      r.innerHTML = '<span class="fn">' + row[0] + '</span><div class="fb"><i style="width:' + Math.round(row[1] / max * 100) +
        '%;background:var(--' + row[2] + ')"></i></div><span class="fv">' + row[1] + "</span><span class='fp'>" +
        (n ? Math.round(row[1] / n * 100) : 0) + "%</span><span class='fo'>—</span>";
      db.appendChild(r);
    });
    dist.appendChild(db);
    wrap.appendChild(dist);

    /* 明细表 */
    const c = U.el("div", "card");
    const h = U.el("header");
    h.appendChild(U.el("h3", null, "明细（按 BMI 从高到低）"));
    h.appendChild(U.el("span", "hint", "点行看这个人的历史记录"));
    c.appendChild(h);
    const b = U.el("div", "body");
    const wrapT = U.el("div", "tblwrap");
    const tb = U.el("table", "tbl health");
    tb.innerHTML = "<thead><tr><th>姓名</th><th>员工号</th><th>身高</th><th>体重</th><th>BMI</th><th>分级</th><th>血压</th><th>月锻炼</th><th>月饮酒</th><th>日抽烟</th><th>填写时间</th></tr></thead>";
    const tbody = U.el("tbody");
    const sorted = list.slice().sort(function (a, b2) {
      const x = a.bmi === null ? -1 : a.bmi, y = b2.bmi === null ? -1 : b2.bmi;
      if (y !== x) return y - x;
      return String(b2.date).localeCompare(String(a.date));
    });
    sorted.forEach(function (x) {
      const tr = U.el("tr");
      const cls = lv(x);
      const bp = x.high === null && x.low === null ? "—" : (x.high === null ? "" : x.high) + "/" + (x.low === null ? "" : x.low);
      tr.innerHTML = "<td><b>" + U.esc(x.name || "—") + "</b></td><td>" + U.esc(x.emp || "—") + "</td>" +
        "<td>" + (x.h === null ? "—" : x.h.toFixed(2) + " m") + "</td>" +
        "<td>" + (x.w === null ? "—" : x.w + " kg") + "</td>" +
        '<td><span class="chip ' + cls + '">' + (x.bmi === null ? "—" : x.bmi.toFixed(1)) + "</span></td>" +
        "<td>" + U.esc(x.grade || lvText(x)) + "</td>" +
        '<td>' + (bpBad(x) ? '<span class="chip red">' + bp + "</span>" : bp) + "</td>" +
        "<td>" + (x.exercise === null ? "—" : x.exercise + " 次") + "</td>" +
        "<td>" + (x.drink === null ? "—" : x.drink + " 次") + "</td>" +
        '<td>' + (smokeBad(x) ? '<span class="chip amber">' + x.smoke + " 支</span>" : (x.smoke === null ? "—" : x.smoke + " 支")) + "</td>" +
        "<td>" + U.esc(x.date || "—") + "</td>";
      tr.style.cursor = "pointer";
      tr.onclick = function () { drawer(x, list); };
      tbody.appendChild(tr);
    });
    tb.appendChild(tbody);
    wrapT.appendChild(tb);
    b.appendChild(wrapT);
    c.appendChild(b);
    wrap.appendChild(c);
  }

  function drawer(x, all) {
    const mine = all.filter(function (y) { return (y.emp && y.emp === x.emp) || (!y.emp && y.name === x.name); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    const secs = [{
      h: "最近一次",
      html: "身高 <b>" + (x.h === null ? "—" : x.h + " m") + "</b> · 体重 <b>" + (x.w === null ? "—" : x.w + " kg") +
        "</b> · BMI <b>" + (x.bmi === null ? "—" : x.bmi.toFixed(1)) + "</b>（" + lvText(x) + "）" +
        "<br>血压 <b>" + (x.high === null && x.low === null ? "—" : (x.high || "—") + "/" + (x.low || "—")) + "</b> · 填于 " + U.esc(x.date || "—")
    }];
    if (mine.length > 1) {
      secs.push({
        h: "历史记录（" + mine.length + " 次）",
        html: mine.map(function (y) {
          return '<div class="itemrow">' + U.esc(y.date || "—") + ' · BMI <b>' + (y.bmi === null ? "—" : y.bmi.toFixed(1)) +
            "</b> · 体重 " + (y.w === null ? "—" : y.w + " kg") + "</div>";
        }).join("")
      });
    }
    secs.push({
      h: "下一步",
      html: x.bmi !== null && x.bmi >= 28
        ? "建议安排航医复评与减重计划；<b>BMI 超限不等同体检不合格</b>，以体检结论为准。"
        : x.bmi !== null && x.bmi >= 24
          ? "建议增加有氧运动、控制饮食，下月复测。"
          : "保持当前状态，按月填报。"
    });
    U.openDrawer({ title: (x.name || x.emp) + " · 健康记录", sub: "月度健康信息收集", sections: secs });
  }

  root.SZHealth = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
