/* 人员名册：全量档案、筛选、个人抽屉、导出。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const S = { q: "", stage: "all", unit: "all", status: "all", hot: false };

  function short(v) { return v === null || v === undefined || v === "" ? "—" : String(v); }
  function pct(p) {
    const items = (p.items || []).filter(function (i) { return i.need !== null && i.need !== undefined && i.need !== 0; });
    if (!items.length) return null;
    return Math.round(items.filter(function (i) { return i.met; }).length / items.length * 100);
  }
  function levelCount(list) {
    const c = { red: 0, amber: 0, yellow: 0, gray: 0 };
    list.forEach(function (a) { if (c[a.level] !== undefined) c[a.level]++; });
    return c;
  }
  function worst(c) {
    if (c.red) return "red";
    if (c.amber) return "amber";
    if (c.yellow) return "yellow";
    if (c.gray) return "gray";
    return "";
  }

  function optionRow(sel, value, text) {
    const o = document.createElement("option");
    o.value = value; o.textContent = text; sel.appendChild(o);
  }

  function render(main, ctx) {
    const D = ctx.D;
    const alerts = ctx.alerts || [];
    const byPid = {};
    alerts.forEach(function (a) { (byPid[a.pid] = byPid[a.pid] || []).push(a); });

    const stages = [];
    const seen = {};
    D.people.forEach(function (p) {
      if (seen[p.stage]) return;
      seen[p.stage] = true;
      stages.push({ v: p.stage, t: p.stageLabel, o: p.order });
    });
    stages.sort(function (a, b) { return a.o - b.o; });
    const units = [];
    D.people.forEach(function (p) { if (units.indexOf(p.unit) < 0) units.push(p.unit); });
    units.sort();

    /* 概览条 */
    const kpis = U.el("div", "grid kpis");
    const hotN = D.people.filter(function (p) { const l = byPid[p.id] || []; return l.some(function (a) { return a.level === "red" || a.level === "amber"; }); }).length;
    const gapN = D.people.filter(function (p) { return p.status && p.status.key === "unknown"; }).length;
    const staleN = D.people.filter(function (p) { return p.staleDays !== null && p.staleDays > 180; }).length;
    kpis.appendChild(U.kpi({ label: "在册人员", value: D.people.length, sub: "含学员 " + D.people.filter(function (p) { return p.stage === "STU"; }).length + " 人" }));
    kpis.appendChild(U.kpi({ label: "红橙预警", value: hotN, level: "red", sub: "需要本月处理" }));
    kpis.appendChild(U.kpi({ label: "数据不足", value: gapN, level: "gray", sub: "补数据才能判定" }));
    kpis.appendChild(U.kpi({ label: "主档超 180 天", value: staleN, level: "amber", sub: "最后修改时间" }));
    main.appendChild(kpis);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const q = U.el("input");
    q.type = "search"; q.placeholder = "姓名 / 员工号 / 班组"; q.value = S.q;
    q.oninput = function () { S.q = q.value.trim(); paint(); };
    bar.appendChild(q);
    const selStage = U.el("select"); optionRow(selStage, "all", "全部阶段");
    stages.forEach(function (s) { optionRow(selStage, s.v, s.t); });
    selStage.value = S.stage; selStage.onchange = function () { S.stage = selStage.value; paint(); };
    bar.appendChild(selStage);
    const selUnit = U.el("select"); optionRow(selUnit, "all", "全部班组");
    units.forEach(function (u) { optionRow(selUnit, u, u + " 组"); });
    selUnit.value = S.unit; selUnit.onchange = function () { S.unit = selUnit.value; paint(); };
    bar.appendChild(selUnit);
    const selSt = U.el("select");
    [["all", "全部状态"], ["grow", "培养中"], ["ready", "条件已满足"], ["red", "红线"], ["ins", "教员"], ["stu", "学员"], ["unknown", "数据不足"], ["missing", "未建档"]]
      .forEach(function (o) { optionRow(selSt, o[0], o[1]); });
    selSt.value = S.status; selSt.onchange = function () { S.status = selSt.value; paint(); };
    bar.appendChild(selSt);
    const hotBtn = U.el("button", "fchip" + (S.hot ? " on" : ""), "只看红橙");
    hotBtn.onclick = function () { S.hot = !S.hot; hotBtn.classList.toggle("on", S.hot); paint(); };
    bar.appendChild(hotBtn);
    bar.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    bar.appendChild(cnt);
    const exp = U.el("button", "btn", "导出 CSV");
    exp.onclick = function () { exportCsv(rowsNow()); };
    bar.appendChild(exp);
    main.appendChild(bar);

    /* 表格 */
    const card = U.el("div", "card");
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl sticky");
    tbl.innerHTML = "<thead><tr>" +
      "<th>姓名</th><th>员工号</th><th>班组</th><th>阶段</th><th>阶段起始</th><th>本阶段</th>" +
      "<th>总经历</th><th>总起落</th><th>英语</th><th>年龄</th><th>预警</th><th>最后更新</th></tr></thead>";
    const tb = U.el("tbody");
    tbl.appendChild(tb);
    box.appendChild(tbl);
    card.appendChild(box);
    main.appendChild(card);

    function match(p) {
      if (S.stage !== "all" && p.stage !== S.stage) return false;
      if (S.unit !== "all" && p.unit !== S.unit) return false;
      if (S.status !== "all" && (!p.status || p.status.key !== S.status)) return false;
      const list = byPid[p.id] || [];
      if (S.hot && !list.some(function (a) { return a.level === "red" || a.level === "amber"; })) return false;
      if (!S.q) return true;
      const hay = (p.name + " " + p.id + " " + p.unit + " " + p.stageLabel).toLowerCase();
      return hay.indexOf(S.q.toLowerCase()) >= 0;
    }
    function rowsNow() { return D.people.filter(match); }

    function paint() {
      const rows = rowsNow();
      cnt.textContent = "命中 " + rows.length + " / " + D.people.length + " 人";
      tb.innerHTML = "";
      rows.forEach(function (p) {
        const list = byPid[p.id] || [];
        const c = levelCount(list);
        const w = worst(c);
        const pr = pct(p);
        const tr = U.el("tr");
        tr.style.cursor = "pointer";
        tr.innerHTML = "<td><b>" + U.esc(p.name) + "</b></td>" +
          '<td class="num">' + U.esc(short(p.id)) + "</td>" +
          "<td>" + U.esc(short(p.unit)) + "</td>" +
          '<td><span class="tag navy">' + U.esc(p.stageLabel) + "</span></td>" +
          '<td class="num">' + U.esc(short(p.stageSince)) + "</td>" +
          '<td class="num">' + (pr === null ? "—" : pr + "%") + "</td>" +
          '<td class="num">' + (p.totalH ? Math.round(p.totalH) + " h" : "—") + "</td>" +
          '<td class="num">' + (p.totalLdg ? p.totalLdg + " 个" : "—") + "</td>" +
          '<td class="num">' + U.esc(short(p.enLevel)) + (p.enLeft !== null && p.enLeft !== undefined ? ' <span class="mini ' + lvCls(p.enLeft) + '">' + U.daysText(p.enLeft) + "</span>" : "") + "</td>" +
          '<td class="num">' + (p.age ? p.age + (p.ageEst ? "*" : "") : "—") + "</td>" +
          '<td class="num">' + (list.length ? '<span class="dotdot ' + (w || "gray") + '"></span>' + list.length : "—") + "</td>" +
          '<td class="num">' + U.esc(short(p.modifiedAt)) + (p.staleDays ? ' <span class="mini ' + (p.staleDays > 180 ? "red" : "gray") + '">' + p.staleDays + " 天</span>" : "") + "</td>";
        tr.onclick = function () { personDrawer(p, list); };
        tb.appendChild(tr);
      });
      if (!rows.length) tb.innerHTML = '<tr><td colspan="12"><div class="empty">没有匹配的人员</div></td></tr>';
    }
    paint();

    function lvCls(left) {
      if (left === null || left === undefined) return "gray";
      if (left < 0) return "red";
      if (left <= 30) return "red";
      if (left <= 60) return "amber";
      if (left <= 90) return "yellow";
      return "green";
    }

    function personDrawer(p, list) {
      const secs = [];
      secs.push({
        h: "基本信息",
        html: "员工号 <b>" + U.esc(short(p.id)) + "</b> · " + U.esc(short(p.unit)) + " 班组 · " +
          "出生 <b>" + U.esc(short(p.birth)) + "</b>" + (p.age ? "（" + p.age + " 岁" + (p.ageEst ? "，按年龄列估算" : "") + "）" : "") + "<br>" +
          "总经历 <b>" + (p.totalH ? Math.round(p.totalH) + " h" : "—") + "</b> · 总起落 <b>" + (p.totalLdg || "—") + "</b> · " +
          "英语 <b>" + U.esc(short(p.enLevel)) + " 级</b>" + (p.enExp ? "（" + U.esc(p.enExp) + " 到期）" : "") + "<br>" +
          "最后修改 <b>" + U.esc(short(p.modifiedAt)) + "</b>（" + U.esc(short(p.modifiedBy)) + "）" +
          (p.staleDays ? " · 已 " + p.staleDays + " 天未更新" : "")
      });
      let stageHtml = U.esc(p.stageLabel) + " · 起始 <b>" + U.esc(short(p.stageSince)) + "</b>" +
        (p.sinceSrc ? '<span class="mini gray">（' + U.esc(p.sinceSrc) + "）</span>" : "");
      const pipe = p.pipe || {};
      if (pipe.ctlName && pipe.used !== null && pipe.used !== undefined) {
        stageHtml += "<br>" + U.esc(pipe.ctlName) + "：已用 <b>" + pipe.used + "</b> 天" +
          (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined ? "，剩余 <b>" + pipe.ctlLeft + "</b> 天" : "");
      }
      const upg = p.upg || {};
      if (upg.times !== null && upg.times !== undefined) {
        stageHtml += "<br>升级次数 <b>" + upg.times + "</b>" + (upg.remark ? " · " + U.esc(upg.remark) : "");
      }
      secs.push({ h: "阶段与通道", html: stageHtml });

      if ((p.items || []).length) {
        const html = p.items.map(function (i) {
          const ok = i.met ? '<span class="tag green">达标</span>' : '<span class="tag red">未达标</span>';
          const val = (i.cur === null || i.cur === undefined || i.cur === "") ? "—" : i.cur;
          return '<div class="itemrow">' + ok + " <b>" + U.esc(i.name) + "</b> " +
            val + (i.unit ? " " + U.esc(i.unit) : "") +
            (i.need !== null && i.need !== undefined && i.need !== "" ? " / 需 " + i.need + (i.unit ? " " + U.esc(i.unit) : "") : "") +
            (i.note ? '<span class="mini gray"> ' + U.esc(i.note) + "</span>" : "") + "</div>";
        }).join("");
        secs.push({ h: "阶段硬性项", html: html });
      }

      if (list.length) {
        const html = list.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer">' +
            '<div class="dot" style="background:var(--' + a.level + ')"></div><div><div class="tt">' + U.esc(a.topic) +
            "</div><div class=\"dd\">" + U.esc(a.evidence || "") + "</div></div>" +
            '<div class="num">' + U.esc(U.daysText(a.days) || "") + "</div></div>";
        }).join("");
        secs.push({ h: "预警与缺口（" + list.length + " 条）", html: html });
      } else {
        secs.push({ h: "预警与缺口", text: "当前没有预警。若资质项缺字段，规则会沉默而不是误报。" });
      }

      const qk = ["rnp", "c3", "km", "dl", "fbop", "enea", "esea", "rnea", "rsea"];
      const qn = { rnp: "RNP", c3: "三类", km: "昆明", dl: "大连", fbop: "FBOP", enea: "ENEA", esea: "ESEA", rnea: "RNEA", rsea: "RSEA" };
      const qh = qk.map(function (k) {
        const v = (p.quals || {})[k];
        const cls = v === "具备" ? "green" : v === "不涉及" ? "gray" : v ? "red" : "gray";
        return '<span class="tag ' + cls + '">' + qn[k] + " " + U.esc(v || "未填") + "</span>";
      }).join(" ");
      secs.push({ h: "运行资质", html: qh });

      U.openDrawer({
        title: p.name + " · " + p.stageLabel,
        sub: U.esc(p.unit) + " 班组 · " + U.esc(short(p.id)) + " " + (p.status ? '<span class="tag ' + (p.status.tag || "").replace("t-", "") + '">' + U.esc(p.status.label) + "</span>" : ""),
        sections: secs
      });
      const body = document.getElementById("dwBody");
      [].slice.call(body.querySelectorAll(".li[data-rid]")).forEach(function (n) {
        n.onclick = function () {
          const rid = n.getAttribute("data-rid");
          const a = list.filter(function (x) { return x.ruleId === rid; })[0];
          if (a) U.alertDrawer(a);
        };
      });
    }

    function exportCsv(rows) {
      const head = ["姓名", "员工号", "班组", "阶段", "阶段起始", "本阶段进度", "总经历h", "总起落", "英语等级", "英语到期", "年龄", "预警数", "最后更新", "超期天数"];
      const lines = [head.join(",")];
      rows.forEach(function (p) {
        const list = byPid[p.id] || [];
        lines.push([p.name, p.id, p.unit, p.stageLabel, p.stageSince || "", pct(p) === null ? "" : pct(p) + "%",
          p.totalH || "", p.totalLdg || "", p.enLevel || "", p.enExp || "", p.age || "",
          list.length, p.modifiedAt || "", p.staleDays === null || p.staleDays === undefined ? "" : p.staleDays]
          .map(function (v) { return /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v); }).join(","));
      });
      const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "人员名册-" + new Date().toISOString().slice(0, 10) + ".csv";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    }
  }

  root.SZRoster = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);

