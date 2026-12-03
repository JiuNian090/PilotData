/* 拟升级监控 / 左座监控：从"副驾驶晋升"页拆出的两个独立页 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const DAY = 86400000;

  function fmtH(v) { return v ? Math.round(v).toLocaleString("en-US") + " h" : "—"; }
  function num(v) { return v === null || v === undefined || v === "" ? null : Number(v); }
  function left(a, b) { return num(a) !== null && num(b) !== null ? Math.round(num(a) - num(b)) : null; }
  function fmtDate(s) { return s ? String(s).slice(0, 10) : "—"; }

  function split2(a, b) { return [a, b].filter(Boolean).join(" "); }

  function personDrawer(p, alerts) {
    const secs = [];
    secs.push({
      h: "基本信息",
      html: "员工号 <b>" + U.esc(p.id || "—") + "</b>　" + U.esc(p.unit || "未分组") + " 班组<br>" +
        "技术阶段 <b>" + U.esc(p.stageLabel || "—") + "</b>　" +
        (p.stageSince ? "本阶段自 <b>" + U.esc(p.stageSince) + "</b>" +
          (p.pipe && p.pipe.used != null ? "（已 " + p.pipe.used + " 天）" : "") : "本阶段起始日未填")
    });
    if (p.upg) {
      const u = p.upg;
      const needH = left(u.needH, u.totalH), needLdg = left(u.needLdg, u.totalLdg);
      secs.push({
        h: "拟升级",
        html: "升级次数 <b>" + (u.times || 0) + " 次</b>　上次检查 <b>" + U.esc(fmtDate(u.lastCheck)) + "</b><br>" +
          "总经历 <b>" + fmtH(u.totalH) + "</b>　总起落 <b>" + (u.totalLdg || "—") + "</b><br>" +
          (needH > 0 || needLdg > 0
            ? "还需补充 <b>" + [needH > 0 ? needH + " h" : "", needLdg > 0 ? needLdg + " 个" : ""].filter(Boolean).join(" / ") + "</b>"
            : (u.needH || u.needLdg ? "经历/起落 <b>已满足</b>" : "目标值未填写")) +
          (u.remark ? "<br>备注：" + U.esc(u.remark) : "")
      });
    }
    if (p.seat) {
      const x = p.seat;
      secs.push({
        h: "左座",
        html: "左座开始 <b>" + U.esc(fmtDate(x.start)) + "</b><br>" +
          "小时 <b>" + (x.h || 0) + " / " + (x.needH || "—") + "</b>　起落 <b>" + (x.ldg || 0) + " / " + (x.needLdg || "—") + "</b><br>" +
          "检查 <b>" + U.esc(x.checkType || "—") + "</b>　日期 <b>" + U.esc(fmtDate(x.checkDate)) + "</b>　结果 <b>" + U.esc(x.checkResult || "—") + "</b>"
      });
    }
    if ((p.items || []).length) {
      const row = function (i) {
        const ok = i.met ? '<span class="tag green">达标</span>' : i.met === false ? '<span class="tag red">未达标</span>' : '<span class="tag gray">未知</span>';
        const val = (i.cur === null || i.cur === undefined || i.cur === "") ? "—" : i.cur;
        return '<div class="itemrow">' + ok + " <b>" + U.esc(i.name) + "</b> " + val +
          (i.need !== null && i.need !== undefined && i.need !== "" ? " / 需 " + i.need + (i.unit ? " " + U.esc(i.unit) : "") : "") + "</div>";
      };
      const bad = p.items.filter(function (i) { return i.met !== true; });
      const ok = p.items.filter(function (i) { return i.met === true; });
      if (bad.length) secs.push({ h: "硬性项 · 未满足（" + bad.length + " 项）", html: bad.map(row).join("") });
      if (ok.length) secs.push({ h: "硬性项 · 已满足（" + ok.length + " 项）", html: ok.map(row).join("") });
    }
    const mine = (alerts || []).filter(function (a) { return a.pid === p.id; });
    secs.push(mine.length
      ? {
        h: "预警（" + mine.length + " 条）",
        html: mine.map(function (a) {
          return '<div class="itemrow"><span class="adot ' + a.level + '"></span><b>' + U.esc(a.topic) + "</b>" +
            '<span class="mini gray">' + U.esc(a.clause || "") + "</span><br><span class=\"mini\">" + U.esc(a.evidence || "") + "</span></div>";
        }).join("")
      }
      : { h: "预警", text: "当前没有预警" });
    if (root.SZChannel && root.SZChannel.rulesOf) secs.push({ h: "晋升规则", html: root.SZChannel.rulesOf(p) });
    U.openDrawer({ title: p.name + " · " + (p.stageLabel || ""), sub: (p.unit || "") + " 班组 · " + (p.id || ""), sections: secs });
  }

  function kpiRow(items) {
    const k = U.el("div", "grid kpis");
    items.forEach(function (x) { k.appendChild(U.kpi(x)); });
    return k;
  }

  function tableCard(main, title, sub, cols, rows, rowHTML, onRow) {
    const c = U.el("div", "card");
    const h = U.el("header");
    h.innerHTML = "<div><h3>" + U.esc(title) + '</h3><div class="hint">' + U.esc(sub) + "</div></div>" +
      '<span class="sp"></span><span class="tag navy">' + rows.length + " 人</span>";
    c.appendChild(h);
    const body = U.el("div", "body");
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl kt");
    tbl.innerHTML = "<thead><tr>" + cols.map(function (x) {
      return "<th" + (x.c ? ' class="' + x.c + '"' : "") + ">" + U.esc(x.t) + "</th>";
    }).join("") + "</tr></thead>";
    const tb = U.el("tbody");
    rows.forEach(function (p) {
      const tr = U.el("tr");
      tr.innerHTML = rowHTML(p);
      tr.style.cursor = "pointer";
      tr.onclick = function () { onRow(p); };
      tb.appendChild(tr);
    });
    if (!rows.length) tb.innerHTML = '<tr><td colspan="' + cols.length + '"><div class="empty">暂无</div></td></tr>';
    tbl.appendChild(tb);
    box.appendChild(tbl);
    body.appendChild(box);
    c.appendChild(body);
    main.appendChild(c);
    return c;
  }

  /* ---------- 拟升级监控 ---------- */
  function renderUpg(main, ctx) {
    const D = ctx.D, alerts = ctx.alerts || [];
    const list = D.people.filter(function (p) { return p.upg; })
      .slice().sort(function (a, b) {
        const x = a.upg.times || 0, y = b.upg.times || 0;
        if (y !== x) return y - x;
        const gx = (a.upg.needH || 0) - (a.upg.totalH || 0), gy = (b.upg.needH || 0) - (b.upg.totalH || 0);
        return gy - gx;
      });

    const hot = list.filter(function (p) { return (p.upg.times || 0) >= 2; }).length;
    const gap = list.filter(function (p) { return left(p.upg.needH, p.upg.totalH) > 0 || left(p.upg.needLdg, p.upg.totalLdg) > 0; }).length;
    const noSim = list.filter(function (p) { return !p.upg.sim && !p.upg.simDate; }).length;

    main.appendChild(kpiRow([
      { label: "拟升级人员", value: list.length, sub: "台账里登记了拟升级信息的" },
      { label: "升级 ≥ 2 次", value: hot, color: hot ? "red" : "", sub: hot ? "次数到顶，要重点跟" : "无" },
      { label: "还需补充经历", value: gap, color: gap ? "amber" : "", sub: "小时或起落未达目标" },
      { label: "无模拟机记录", value: noSim, color: noSim ? "gray" : "", sub: "建议补模拟机检查" }
    ]));

    tableCard(main, "拟升级人员监控",
      "按升级次数、缺口排序 · 点行看这个人为什么卡住",
      [
        { t: "姓名", c: "kt-nm" }, { t: "班组", c: "kt-un" }, { t: "阶段", c: "kt-st" },
        { t: "总经历", c: "kt-n" }, { t: "总起落", c: "kt-n" }, { t: "升级次数", c: "kt-n" },
        { t: "还需补充", c: "kt-n" }, { t: "上次检查", c: "kt-dt" }, { t: "模拟机 / 本场", c: "kt-dt" },
        { t: "备注", c: "kt-rm" }
      ], list, function (p) {
        const u = p.upg || {};
        const nh = left(u.needH, u.totalH), nl = left(u.needLdg, u.totalLdg);
        const need = [];
        if (nh > 0) need.push(nh + " h");
        if (nl > 0) need.push(nl + " 个");
        const sim = split2(u.sim, u.simDate), fld = split2(u.field, u.fieldDate);
        const lv = (u.times || 0) >= 2 ? "red" : (u.times || 0) === 1 ? "amber" : "gray";
        return '<td class="kt-nm"><b>' + U.esc(p.name) + "</b></td>" +
          '<td class="kt-un">' + U.esc(p.unit || "—") + "</td>" +
          '<td class="kt-st"><span class="tag navy">' + U.esc(p.stageLabel) + "</span></td>" +
          '<td class="kt-n">' + fmtH(u.totalH) + "</td>" +
          '<td class="kt-n">' + (u.totalLdg || "—") + "</td>" +
          '<td class="kt-n"><span class="chip ' + lv + '">' + (u.times || 0) + " 次</span></td>" +
          '<td class="kt-n">' + (need.length ? U.esc(need.join(" / "))
            : (u.needH || u.needLdg) ? '<span class="chip green">已满足</span>' : '<span class="mini gray">—</span>') + "</td>" +
          '<td class="kt-dt">' + U.esc(fmtDate(u.lastCheck)) + "</td>" +
          '<td class="kt-dt">' + U.esc(sim || fld || "—") + "</td>" +
          '<td class="kt-rm">' + U.esc(u.remark || "—") + "</td>";
      }, function (p) { personDrawer(p, alerts); });
  }

  /* ---------- 左座监控 ---------- */
  function renderSeat(main, ctx) {
    const D = ctx.D, alerts = ctx.alerts || [];
    const list = D.people.filter(function (p) { return p.seat; })
      .slice().sort(function (a, b) { return String(a.seat.start || "").localeCompare(String(b.seat.start || "")); });

    const okH = list.filter(function (p) { const x = p.seat; return (x.h || 0) >= (x.needH || 250); }).length;
    const okL = list.filter(function (p) { const x = p.seat; return (x.ldg || 0) >= (x.needLdg || 80); }).length;
    const bad = list.filter(function (p) { return /未通过|不合格/.test(String(p.seat.checkResult || "")); }).length;

    main.appendChild(kpiRow([
      { label: "左座人员", value: list.length, sub: "左座 250 h / 80 起落才可转 C 类机长" },
      { label: "小时已达标", value: okH, color: okH === list.length ? "green" : "", sub: "≥ 250 h" },
      { label: "起落已达标", value: okL, color: okL === list.length ? "green" : "", sub: "≥ 80 个" },
      { label: "检查未通过", value: bad, color: bad ? "red" : "", sub: bad ? "需补训再检查" : "无" }
    ]));

    tableCard(main, "左座人员监控",
      "按左座开始时间排序 · 点行看检查与预警",
      [
        { t: "姓名", c: "kt-nm" }, { t: "班组", c: "kt-un" }, { t: "左座开始", c: "kt-dt" },
        { t: "小时", c: "kt-n" }, { t: "起落", c: "kt-n" }, { t: "检查", c: "kt-st" },
        { t: "检查日期", c: "kt-dt" }, { t: "结果", c: "kt-st" }, { t: "备注", c: "kt-rm" }
      ], list, function (p) {
        const x = p.seat || {};
        function bar(cur, need) {
          const v = Math.min(100, Math.round((cur || 0) / (need || 1) * 100));
          const cls = v >= 100 ? "green" : v >= 60 ? "amber" : "red";
          return '<div class="tprog"><div class="tr"><div class="fl lv-' + cls + '" style="width:' + v + '%"></div></div><span>' +
            (cur || 0) + " / " + (need || "—") + "</span></div>";
        }
        const res = String(x.checkResult || "");
        const rcls = /通过/.test(res) && !/未/.test(res) ? "green" : /未通过|不合格/.test(res) ? "red" : "gray";
        return '<td class="kt-nm"><b>' + U.esc(p.name) + "</b></td>" +
          '<td class="kt-un">' + U.esc(p.unit || "—") + "</td>" +
          '<td class="kt-dt">' + U.esc(fmtDate(x.start)) + "</td>" +
          '<td class="kt-n">' + bar(x.h, x.needH) + "</td>" +
          '<td class="kt-n">' + bar(x.ldg, x.needLdg) + "</td>" +
          '<td class="kt-st">' + U.esc(x.checkType || "—") + "</td>" +
          '<td class="kt-dt">' + U.esc(fmtDate(x.checkDate)) + "</td>" +
          '<td class="kt-st"><span class="chip ' + rcls + '">' + U.esc(res || "—") + "</span></td>" +
          '<td class="kt-rm">' + (function () { const df = String(x.defenseResult || "").trim(); return U.esc(df && df !== "无" ? "答辩 " + df : "—"); })() + "</td>";
      }, function (p) { personDrawer(p, alerts); });
  }

  root.SZPromotion = { renderUpg: renderUpg, renderSeat: renderSeat };
})(window);




