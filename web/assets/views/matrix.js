/* 资质矩阵：人 × 九类运行资质 + 英语有效期，空格一眼看出。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const Q = [
    ["rnp", "RNP"], ["c3", "三类"], ["km", "昆明"], ["dl", "大连"], ["fbop", "FBOP"],
    ["enea", "ENEA"], ["esea", "ESEA"], ["rnea", "RNEA"], ["rsea", "RSEA"]
  ];
  const S = { unit: "all", stage: "all", lack: false };

  function cellOf(v) {
    if (v === "具备") return { cls: "on", t: "●", tip: "具备" };
    if (v === "不涉及") return { cls: "na", t: "–", tip: "不涉及" };
    if (!v) return { cls: "unk", t: "?", tip: "未填" };
    return { cls: "off", t: "○", tip: String(v) };
  }
  function enClass(left) {
    if (left === null || left === undefined) return "gray";
    if (left < 0 || left <= 30) return "red";
    if (left <= 60) return "amber";
    if (left <= 90) return "yellow";
    return "green";
  }

  function render(main, ctx) {
    const D = ctx.D;
    const alerts = ctx.alerts || [];
    const byPid = {};
    alerts.forEach(function (a) { (byPid[a.pid] = byPid[a.pid] || []).push(a); });

    const units = [];
    D.people.forEach(function (p) { if (units.indexOf(p.unit) < 0) units.push(p.unit); });
    units.sort();
    const stages = [];
    const seen = {};
    D.people.forEach(function (p) {
      if (seen[p.stage]) return; seen[p.stage] = 1;
      stages.push({ v: p.stage, t: p.stageLabel, o: p.order });
    });
    stages.sort(function (a, b) { return a.o - b.o; });

    /* 覆盖度（紧凑条） */
    const cov = U.el("div", "covstrip");
    const n = D.people.length;
    Q.forEach(function (q) {
      const has = D.people.filter(function (p) { return (p.quals || {})[q[0]] === "具备"; }).length;
      const na = D.people.filter(function (p) { return (p.quals || {})[q[0]] === "不涉及"; }).length;
      const emp = D.people.filter(function (p) { return !(p.quals || {})[q[0]]; }).length;
      const off = n - has - na - emp;
      const it = U.el("div", "cov");
      it.innerHTML = '<div class="cn">' + q[1] + '</div><div class="cv">' + has + '</div>' +
        '<div class="cs">无 ' + off + " · 不涉及 " + na + " · 未填 " + emp + "</div>";
      cov.appendChild(it);
    });
    main.appendChild(cov);
    /* 筛选 */
    const bar = U.el("div", "filters");
    const su = U.el("select");
    su.innerHTML = '<option value="all">全部班组</option>' + units.map(function (u) { return '<option value="' + U.esc(u) + '">' + U.esc(u) + " 组</option>"; }).join("");
    su.value = S.unit; su.onchange = function () { S.unit = su.value; paint(); };
    bar.appendChild(su);
    const ss = U.el("select");
    ss.innerHTML = '<option value="all">全部阶段</option>' + stages.map(function (s) { return '<option value="' + U.esc(s.v) + '">' + U.esc(s.t) + "</option>"; }).join("");
    ss.value = S.stage; ss.onchange = function () { S.stage = ss.value; paint(); };
    bar.appendChild(ss);
    const lk = U.el("button", "fchip" + (S.lack ? " on" : ""), "只看有缺项");
    lk.onclick = function () { S.lack = !S.lack; lk.classList.toggle("on", S.lack); paint(); };
    bar.appendChild(lk);
    bar.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    bar.appendChild(cnt);
    const lg = U.el("span", "legend",
      '<span class="qc on">●</span>具备　<span class="qc off">○</span>无　<span class="qc na">–</span>不涉及　<span class="qc unk">?</span>未填');
    bar.appendChild(lg);
    main.appendChild(bar);

    const card = U.el("div", "card");
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl matrix");
    const head = U.el("thead");
    head.innerHTML = "<tr><th class='mname'>姓名 / 班组</th><th>阶段</th>" +
      Q.map(function (q) { return "<th class='mt'>" + q[1] + "</th>"; }).join("") +
      "<th class='mt'>英语</th><th class='mt'>预警</th></tr>";
    tbl.appendChild(head);
    const tb = U.el("tbody");
    tbl.appendChild(tb);
    box.appendChild(tbl);
    card.appendChild(box);
    main.appendChild(card);
    const idx = card.appendChild ? null : null;

    function rowsNow() {
      return D.people.filter(function (p) {
        if (S.unit !== "all" && p.unit !== S.unit) return false;
        if (S.stage !== "all" && p.stage !== S.stage) return false;
        if (!S.lack) return true;
        return Q.some(function (q) { const v = (p.quals || {})[q[0]]; return v !== "具备" && v !== "不涉及"; });
      });
    }

    function paint() {
      const rows = rowsNow();
      cnt.textContent = "命中 " + rows.length + " / " + D.people.length + " 人";
      tb.innerHTML = "";
      rows.forEach(function (p) {
        const list = byPid[p.id] || [];
        const tr = U.el("tr");
        tr.style.cursor = "pointer";
        const cells = Q.map(function (q) {
          const c = cellOf((p.quals || {})[q[0]]);
          return '<td class="mc"><span class="qc ' + c.cls + '" title="' + U.esc(q[1] + "：" + c.tip) + '">' + c.t + "</span></td>";
        }).join("");
        const en = p.enExp
          ? '<span class="mini ' + enClass(p.enLeft) + '">' + U.esc(p.enLevel || "") + " 级 · " + U.esc(U.daysText(p.enLeft)) + "</span>"
          : '<span class="mini gray">未填</span>';
        tr.innerHTML = '<td class="mname"><b>' + U.esc(p.name) + '</b><div class="mini gray">' + U.esc(p.unit) + "</div></td>" +
          '<td class="mini">' + U.esc(p.stageLabel) + "</td>" + cells +
          '<td class="mc">' + en + "</td>" +
          '<td class="mc">' + (list.length ? '<span class="mini ' + list[0].level + '">' + list.length + " 条</span>" : "—") + "</td>";
        tr.onclick = function () { detail(p, list); };
        tb.appendChild(tr);
      });
      if (!rows.length) tb.innerHTML = '<tr><td colspan="13"><div class="empty">没有匹配的人员</div></td></tr>';
    }
    paint();

    function detail(p, list) {
      const secs = [];
      const qh = Q.map(function (q) {
        const v = (p.quals || {})[q[0]];
        const c = cellOf(v);
        return '<div class="itemrow"><span class="qc ' + c.cls + '">' + c.t + "</span> " + q[1] + "：<b>" + U.esc(v || "未填") + "</b></div>";
      }).join("");
      secs.push({ h: "九类运行资质", html: qh });
      secs.push({
        h: "英语与年龄",
        html: "ICAO <b>" + U.esc(p.enLevel || "—") + " 级</b>" +
          (p.enExp ? "，到期 <b>" + U.esc(p.enExp) + "</b>（" + U.esc(U.daysText(p.enLeft)) + "）" : "，到期日未填") +
          "<br>出生 " + U.esc(p.birth || "未填") + (p.age ? "（" + p.age + " 岁）" : "")
      });
      if (list.length) {
        secs.push({ h: "预警（" + list.length + " 条）", html: list.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer"><div class="dot" style="background:var(--' + a.level + ')"></div>' +
            '<div><div class="tt">' + U.esc(a.topic) + '</div><div class="dd">' + U.esc(a.evidence || "") + "</div></div></div>";
        }).join("") });
      }
      U.openDrawer({ title: p.name + " · " + p.stageLabel, sub: U.esc(p.unit) + " 班组 · " + U.esc(p.id || ""), sections: secs });
      const b = document.getElementById("dwBody");
      [].slice.call(b.querySelectorAll(".li[data-rid]")).forEach(function (n) {
        n.onclick = function () {
          const a = list.filter(function (x) { return x.ruleId === n.getAttribute("data-rid"); })[0];
          if (a) U.alertDrawer(a);
        };
      });
    }
  }

  root.SZMatrix = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);


