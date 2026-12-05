/* 人员名册：全量档案、筛选、个人抽屉、导出。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const DEFAULTS = { q: "", stage: "all", unit: "all", status: "all", hot: false, sort: "stage", dir: 1 };
  const S = Object.assign({}, DEFAULTS);
  S.limit = 0;
  const SORTABLE = ["name", "unit", "stage", "since", "pct", "totalH", "en", "age", "alert", "stale"];
  const STATUS = ["all", "grow", "ready", "red", "ins", "stu", "unknown", "missing"];

  function hasFilter() {
    return !!(S.q || S.stage !== "all" || S.unit !== "all" || S.status !== "all" || S.hot);
  }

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
    const HUB = !!(ctx.params && ctx.params.tab);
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

    /* 筛选状态从地址栏复原：#/people?unit=三分部&status=red&q=张&hot=1&sort=name&dir=desc
       刷新、复制链接、从预警中心跳过来都能落到同一屏。 */
    const u = U.qs();
    S.q = typeof u.q === "string" ? u.q : "";
    S.stage = stages.some(function (s) { return s.v === u.stage; }) ? u.stage : "all";
    S.unit = units.indexOf(u.unit) >= 0 ? u.unit : "all";
    S.status = STATUS.indexOf(u.status) >= 0 ? u.status : "all";
    S.hot = U.on(u.hot);
    S.sort = SORTABLE.indexOf(u.sort) >= 0 ? u.sort : DEFAULTS.sort;
    S.dir = u.dir === "desc" ? -1 : 1;

    /* 概览条 */
    const kpis = U.el("div", "grid kpis");
    const hotN = D.people.filter(function (p) { const l = byPid[p.id] || []; return l.some(function (a) { return a.level === "red" || a.level === "amber"; }); }).length;
    const gapN = D.people.filter(function (p) { return p.status && p.status.key === "unknown"; }).length;
    const staleN = D.people.filter(function (p) { return p.staleDays !== null && p.staleDays > 180; }).length;
    kpis.appendChild(U.kpi({ label: "在册人员", value: D.people.length, sub: "含学员 " + D.people.filter(function (p) { return p.stage === "STU"; }).length + " 人" }));
    kpis.appendChild(U.kpi({ label: "红橙预警人员", value: hotN, level: "red", sub: "按人员去重" }));
    kpis.appendChild(U.kpi({ label: "数据不足", value: gapN, level: "gray", sub: "字段缺失，无法判定" }));
    kpis.appendChild(U.kpi({ label: "主档超 180 天", value: staleN, level: "amber", sub: "超过 180 天未更新" }));
    main.appendChild(kpis);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const q = U.el("input");
    q.type = "search"; q.placeholder = "姓名 / 员工号 / 班组"; q.value = S.q;
    q.setAttribute("aria-label", "搜索姓名、员工号或班组");
    let qt = null;
    q.oninput = function () { clearTimeout(qt); qt = setTimeout(function () { S.q = q.value.trim(); paint(); }, 180); };
    bar.appendChild(q);
    const selStage = U.el("select"); optionRow(selStage, "all", "全部阶段");
    selStage.setAttribute("aria-label", "按阶段筛选");
    stages.forEach(function (s) { optionRow(selStage, s.v, s.t); });
    selStage.value = S.stage; selStage.onchange = function () { S.stage = selStage.value; paint(); };
    bar.appendChild(selStage);
    const selUnit = U.el("select"); optionRow(selUnit, "all", "全部班组");
    selUnit.setAttribute("aria-label", "按班组筛选");
    units.forEach(function (u) { optionRow(selUnit, u, u + " 组"); });
    selUnit.value = S.unit; selUnit.onchange = function () { S.unit = selUnit.value; paint(); };
    bar.appendChild(selUnit);
    const selSt = U.el("select");
    selSt.setAttribute("aria-label", "按状态筛选");
    [["all", "全部状态"], ["grow", "培养中"], ["ready", "条件已满足"], ["red", "红线"], ["ins", "教员"], ["stu", "学员"], ["unknown", "数据不足"], ["missing", "未建档"]]
      .forEach(function (o) { optionRow(selSt, o[0], o[1]); });
    selSt.value = S.status; selSt.onchange = function () { S.status = selSt.value; paint(); };
    bar.appendChild(selSt);
    const hotBtn = U.el("button", "fchip" + (S.hot ? " on" : ""), "只看红橙");
    hotBtn.onclick = function () { S.hot = !S.hot; hotBtn.classList.toggle("on", S.hot); paint(); };
    bar.appendChild(hotBtn);
    const reset = U.el("button", "btn ghost", "清除筛选");
    reset.onclick = function () {
      S.q = ""; S.stage = "all"; S.unit = "all"; S.status = "all"; S.hot = false;
      S.sort = DEFAULTS.sort; S.dir = DEFAULTS.dir;
      S.limit = U.isNarrow ? (U.isNarrow() ? 25 : 100000) : 100000;
      q.value = ""; selStage.value = "all"; selUnit.value = "all"; selSt.value = "all";
      hotBtn.classList.remove("on");
      paint();
    };
    bar.appendChild(reset);
    bar.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    cnt.setAttribute("aria-live", "polite");
    bar.appendChild(cnt);
    const exp = U.el("button", "btn", "导出 CSV");
    exp.onclick = function () { exportCsv(rowsNow()); };
    bar.appendChild(exp);
    main.appendChild(bar);

    /* 表格：列顺序固定，点表头排序 */
    const COLS = [
      { k: "name", t: "姓名 / 工号", cls: "nm" },
      { k: "unit", t: "班组", cls: "" },
      { k: "stage", t: "阶段", cls: "" },
      { k: "since", t: "阶段起始", cls: "dt" },
      { k: "pct", t: "本阶段", cls: "" },
      { k: "totalH", t: "经历 / 起落", cls: "h" },
      { k: "en", t: "英语", cls: "" },
      { k: "age", t: "年龄", cls: "n" },
      { k: "alert", t: "预警", cls: "n" },
      { k: "stale", t: "更新", cls: "dt" }
    ];

    const card = U.el("div", "card");
    const khead = U.el("div", "cardhead");
    khead.innerHTML = '<h3>全员名册</h3>';
    card.appendChild(khead);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl sticky roster");
    const thead = U.el("thead");
    const htr = U.el("tr");
    COLS.forEach(function (c) {
      const th = U.el("th", c.cls, U.esc(c.t));
      th.setAttribute("data-k", c.k);
      th.tabIndex = 0;
      th.setAttribute("role", "button");
      th.setAttribute("aria-sort", "none");
      th.title = "按此列排序";
      if (c.k === S.sort) th.className = c.cls + " on " + (S.dir > 0 ? "asc" : "desc");
      th.onclick = function () {
        if (S.sort === c.k) S.dir = -S.dir;
        else { S.sort = c.k; S.dir = 1; }
        paint();
      };
      th.onkeydown = function (e) {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        th.click();
      };
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    tbl.appendChild(thead);
    const tb = U.el("tbody");
    tbl.appendChild(tb);
    box.appendChild(tbl);
    card.appendChild(box);
    main.appendChild(card);
    const moreBox = U.el("div", "more");
    main.appendChild(moreBox);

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

    function sortVal(p, k) {
      const list = byPid[p.id] || [];
      if (k === "name") return p.name;
      if (k === "unit") return p.unit || "";
      if (k === "stage") return (p.order || 0) * 1000 + (p.name ? 0 : 0);
      if (k === "since") return p.stageSince || "";
      if (k === "pct") { const v = pct(p); return v === null ? -1 : v; }
      if (k === "totalH") return p.totalH || 0;
      if (k === "ldg") return p.totalLdg || 0;
      if (k === "en") { const lv = { "ICAO 4": 4, "ICAO 5": 5, "ICAO 6": 6, "ICAO 3": 3 }; return p.enLeft === null || p.enLeft === undefined ? 999999 : p.enLeft; }
      if (k === "age") return p.age || 0;
      if (k === "alert") { const c = levelCount(list); return c.red * 1000 + c.amber * 100 + c.yellow * 10 + c.gray; }
      if (k === "stale") return p.staleDays === null || p.staleDays === undefined ? -1 : p.staleDays;
      return 0;
    }

    function enChip(p) {
      const lv = p.enLevel || "";
      if (!lv) return '<span class="chip gray">未填</span>';
      const left = p.enLeft;
      const cls = left === null || left === undefined ? "gray" : left < 0 ? "red" : left <= 60 ? "amber" : left <= 90 ? "yellow" : "green";
      const txt = lv.replace("ICAO ", "ICAO ").replace("级", "") + (left === null || left === undefined ? "" : " · " + U.daysText(left));
      return '<span class="chip ' + cls + '">' + U.esc(txt) + "</span>";
    }

    function alertDot(list) {
      const c = levelCount(list);
      if (!list.length) return '<span class="mini gray">—</span>';
      const w = worst(c) || "gray";
      const parts = [];
      if (c.red) parts.push("红 " + c.red);
      if (c.amber) parts.push("橙 " + c.amber);
      if (c.yellow) parts.push("黄 " + c.yellow);
      if (c.gray) parts.push("灰 " + c.gray);
      return '<span class="adot ' + w + '" title="' + parts.join(" · ") + '"></span><b>' + list.length + "</b>";
    }

    function paint() {
      const allRows = rowsNow().slice().sort(function (a, b) {
        const x = sortVal(a, S.sort), y = sortVal(b, S.sort);
        let d;
        if (typeof x === "string" || typeof y === "string") d = String(x).localeCompare(String(y), "zh-Hans-CN");
        else d = (x || 0) - (y || 0);
        if (!d) d = String(a.name).localeCompare(String(b.name), "zh-Hans-CN");
        return d * S.dir;
      });
      if (!S.limit) S.limit = (U.isNarrow && U.isNarrow()) ? 25 : 100000;
      const rows = allRows.slice(0, S.limit);
      cnt.textContent = allRows.length === D.people.length ? D.people.length + " 人" : allRows.length + " / " + D.people.length + " 人";
      reset.style.display = hasFilter() ? "" : "none";
      U.syncHash(U.hashFor("people", {
        tab: HUB ? "roster" : "",
        q: S.q,
        stage: S.stage,
        unit: S.unit,
        status: S.status,
        hot: S.hot,
        sort: S.sort === DEFAULTS.sort && S.dir === DEFAULTS.dir ? "" : S.sort,
        dir: S.sort === DEFAULTS.sort && S.dir === DEFAULTS.dir ? "" : (S.dir < 0 ? "desc" : "asc")
      }));
      [].slice.call(htr.children).forEach(function (th) {
        const k = th.getAttribute("data-k");
        th.className = COLS.filter(function (c) { return c.k === k; })[0].cls + (k === S.sort ? " on " + (S.dir > 0 ? "asc" : "desc") : "");
        th.setAttribute("aria-sort", k === S.sort ? (S.dir > 0 ? "ascending" : "descending") : "none");
      });
      tb.innerHTML = "";
      rows.forEach(function (p) {
        const list = byPid[p.id] || [];
        const pr = pct(p);
        const tr = U.el("tr");
        tr.style.cursor = "pointer";
        const en = enChip(p);
        const pctCell = pr === null ? '<span class="mini gray">—</span>'
          : '<div class="tprog"><div class="tr"><div class="fl lv-' + (pr >= 100 ? "green" : pr >= 60 ? "amber" : "red") +
            '" style="width:' + pr + '%"></div></div><span>' + pr + "%</span></div>";
        const stale = p.staleDays === null || p.staleDays === undefined ? ""
          : '<span class="chip ' + (p.staleDays > 180 ? "red" : p.staleDays > 90 ? "amber" : "gray") + '">' +
            (p.staleDays > 90 ? "超 " : "") + p.staleDays + " 天</span>";
        tr.innerHTML =
          '<td class="nm"><b>' + U.esc(p.name) + "</b><i>" + U.esc(short(p.id)) + "</i></td>" +
          '<td><span class="chip gray">' + U.esc(short(p.unit)) + "</span></td>" +
          '<td><span class="tag navy">' + U.esc(p.stageLabel) + "</span></td>" +
          '<td class="dt">' + U.esc(short(p.stageSince)) + "</td>" +
          "<td>" + pctCell + "</td>" +
          '<td class="h">' + (p.totalH ? Math.round(p.totalH).toLocaleString("en-US") + ' <span class="em">h</span>' : '<span class="mini gray">—</span>') +
            ' <span class="em">/</span> ' + (p.totalLdg ? p.totalLdg.toLocaleString("en-US") : '<span class="mini gray">—</span>') + "</td>" +
          "<td>" + en + "</td>" +
          '<td class="n">' + (p.age ? p.age + (p.ageEst ? "*" : "") : '<span class="mini gray">—</span>') + "</td>" +
          '<td class="n">' + alertDot(list) + "</td>" +
          '<td class="dt" title="' + U.esc(short(p.modifiedAt)) + '"><div>' + U.esc(short(p.modifiedAt).slice(0, 10)) + "</div>" + (stale ? '<div class="mini gray">' + stale + "</div>" : "") + "</td>";
        tr.onclick = function () { location.hash = "#/person/" + encodeURIComponent(p.id); };
        tb.appendChild(tr);
      });
      if (!rows.length) tb.innerHTML = '<tr><td colspan="' + COLS.length + '"><div class="empty">无匹配人员</div></td></tr>';
      if (U.adaptTables) U.adaptTables(card);
      moreBox.innerHTML = "";
      if (allRows.length > rows.length) {
        const more = U.el("button", "btn ghost", "显示更多（剩余 " + (allRows.length - rows.length) + " 人）");
        more.onclick = function () { S.limit += 50; paint(); };
        moreBox.appendChild(more);
      }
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
      const rowsHtml = function (rows) {
        return '<dl class="posgrid">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>";
      };
      const stat = function (k, v, u, tone) {
        return '<div class="stat' + (tone ? " " + tone : "") + '"><div class="k">' + k + '</div><div class="v">' + v + "<small>" + u + "</small></div></div>";
      };
      const age = p.age ? p.age + " 岁" + (p.ageEst ? "（按年龄列估算）" : "") : "";
      secs.push({
        h: "基本信息",
        html: rowsHtml([
          ["员工号", U.esc(short(p.id))],
          ["班组", U.esc(short(p.unit)) + " 班组"],
          ["出生", U.esc(short(p.birth)) + (age ? ' <span class="mini gray">' + age + "</span>" : "")],
          ["经历", (p.totalH ? Math.round(p.totalH) + " h" : "—") + " · " + (p.totalLdg || "—") + " 起落"],
          ["英语", U.esc(short(p.enLevel)) + " 级" + (p.enExp ? '<span class="mini gray"> ' + U.esc(p.enExp) + " 到期</span>" : "")],
          ["最后修改", U.esc(short(p.modifiedAt)) + (p.modifiedBy ? " · " + U.esc(short(p.modifiedBy)) : "") +
            (p.staleDays ? ' <span class="tag red">' + p.staleDays + " 天未更新</span>" : "")]
        ])
      });
      const pipe = p.pipe || {};
      const upg = p.upg || {};
      let stageHtml = rowsHtml([
        ["本阶段", U.esc(p.stageLabel)],
        ["起始", U.esc(short(p.stageSince)) + (p.sinceSrc ? ' <span class="mini gray">' + U.esc(p.sinceSrc) + "</span>" : "")]
      ]);
      if (pipe.ctlName && pipe.used !== null && pipe.used !== undefined) {
        const tiles = [stat("已用", pipe.used, "天")];
        if (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined) {
          tiles.push(pipe.ctlLeft < 0 ? stat("已超期", Math.abs(pipe.ctlLeft), "天", "red")
            : stat("剩余", pipe.ctlLeft, "天", pipe.ctlLeft <= 60 ? "amber" : ""));
        }
        if (upg.times !== null && upg.times !== undefined) tiles.push(stat("升级", upg.times, "次"));
        stageHtml += '<div class="ctlname" style="margin-top:9px">' + U.esc(pipe.ctlName) + "</div>" +
          '<div class="statrow">' + tiles.join("") + "</div>" +
          (upg.remark ? '<div class="note">' + U.esc(upg.remark) + "</div>" : "");
      } else if (upg.times !== null && upg.times !== undefined) {
        stageHtml += '<div class="ctlname" style="margin-top:9px">升级次数 ' + upg.times + " 次" +
          (upg.remark ? " · " + U.esc(upg.remark) : "") + "</div>";
      }
      secs.push({ h: "阶段与通道", html: stageHtml });

      if ((p.items || []).length) {
        const bad = p.items.filter(function (i) { return i.met !== true; });
        const ok = p.items.filter(function (i) { return i.met === true; });
        if (bad.length) secs.push({ h: "阶段硬性项 · 未满足（" + bad.length + " 项）", tone: "red", html: '<div class="itemlist">' + bad.map(U.itemRow).join("") + "</div>" });
        if (ok.length) secs.push({ h: "阶段硬性项 · 已满足（" + ok.length + " 项）", tone: "green", html: '<div class="itemlist">' + ok.map(U.itemRow).join("") + "</div>" });
      }

      if (list.length) {
        const html = list.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer">' +
            '<div class="dot" style="background:var(--' + a.level + ')"></div><div><div class="tt">' + U.esc(a.topic) +
            "</div><div class=\"dd\">" + U.esc(a.evidence || "") + "</div></div>" +
            '<div class="num">' + U.esc(U.daysText(a.days) || "") + "</div></div>";
        }).join("");
        secs.push({ h: "预警与缺口（" + list.length + " 条）", tone: "red", html: html });
      } else {
        secs.push({ h: "预警与缺口", text: "当前无预警；字段缺失时规则无法判定。" });
      }

      const qk = ["rnp", "c3", "km", "dl", "fbop", "enea", "esea", "rnea", "rsea"];
      const qn = { rnp: "RNP", c3: "三类", km: "昆明", dl: "大连", fbop: "FBOP", enea: "ENEA", esea: "ESEA", rnea: "RNEA", rsea: "RSEA" };
      const qh = qk.map(function (k) {
        const v = (p.quals || {})[k];
        const cls = v === "具备" ? "green" : v === "不涉及" ? "gray" : v ? "red" : "gray";
        return '<span class="tag ' + cls + '">' + qn[k] + " " + U.esc(v || "未填") + "</span>";
      }).join(" ");
      secs.push({ h: "运行资质", tone: "navy", html: qh });
      if (root.SZChannel && root.SZChannel.rulesOf) secs.push({ h: "晋升规则", tone: "navy", html: root.SZChannel.rulesOf(p) });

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



