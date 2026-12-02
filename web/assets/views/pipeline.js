/* 训练管道：副驾驶 / 机长 / 教员三条通道，每列一个阶段，卡片标"差什么"。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const LANES = [
    { k: "FO", t: "副驾驶通道", stages: ["STU", "CP_A1", "CP_A2", "CP_B", "CP_C", "CP_D", "CP_E"] },
    { k: "CAP", t: "机长通道", stages: ["CAP_Z", "CAP_A", "CAP_C", "CAP_D", "CAP_E", "CAP_F"] },
    { k: "INS", t: "教员", stages: ["INS"] }
  ];

  function pct(p) {
    const items = (p.items || []).filter(function (i) { return i.need !== null && i.need !== undefined && i.need !== 0; });
    if (!items.length) return null;
    return Math.round(items.filter(function (i) { return i.met; }).length / items.length * 100);
  }
  function unmet(p) { return (p.items || []).filter(function (i) { return i.met === false; }); }
  function gapText(p) {
    const u = unmet(p)[0];
    if (u) {
      const left = (u.need !== null && u.need !== undefined && typeof u.cur === "number")
        ? "（" + u.cur + "/" + u.need + (u.unit || "") + "）" : "";
      return u.name + left;
    }
    const pipe = p.pipe || {};
    if (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined && pipe.ctlLeft < 0) return "本阶段已超期 " + (-pipe.ctlLeft) + " 天";
    return "";
  }

  function render(main, ctx) {
    const D = ctx.D;
    const alerts = ctx.alerts || [];
    const byPid = {};
    alerts.forEach(function (a) { (byPid[a.pid] = byPid[a.pid] || []).push(a); });

    const laneOf = {};
    LANES.forEach(function (l) { l.stages.forEach(function (s) { laneOf[s] = l.k; }); });
    const groups = { FO: [], CAP: [], INS: [], UNK: [] };
    D.people.forEach(function (p) { (groups[laneOf[p.stage] || "UNK"]).push(p); });

    /* 顶部：通道摘要 */
    const kpis = U.el("div", "grid kpis");
    LANES.forEach(function (l) {
      const list = groups[l.k];
      const over = list.filter(function (p) { return p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined && p.pipe.ctlLeft < 0; }).length;
      kpis.appendChild(U.kpi({
        label: l.t, value: list.length,
        sub: over ? "其中 " + over + " 人超期" : "无超期",
        level: over ? "amber" : ""
      }));
    });
    kpis.appendChild(U.kpi({
      label: "待补数据", value: D.people.filter(function (p) { return p.status && p.status.key === "unknown"; }).length,
      level: "gray", sub: "补数据才能算进度"
    }));
    main.appendChild(kpis);

    /* 卡点排行 */
    const counter = {};
    D.people.forEach(function (p) {
      unmet(p).forEach(function (i) { counter[i.name] = (counter[i.name] || 0) + 1; });
    });
    const top = Object.keys(counter).map(function (k) { return { k: k, n: counter[k] }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
    const card = U.el("div", "card");
    const head = U.el("header");
    head.appendChild(U.el("h3", null, "全分部卡点"));
    head.appendChild(U.el("span", "hint", "按未达标项聚合 · 点条看是谁"));
    card.appendChild(head);
    const body = U.el("div", "body");
    if (!top.length) body.appendChild(U.el("div", "empty", "没有未达标项"));
    top.forEach(function (t) {
      const n = U.el("div", "li");
      n.innerHTML = '<div class="dot"></div><div style="flex:1;min-width:0"><div class="tt">' + U.esc(t.k) + "</div>" +
        '<div class="dd">' + t.n + " 人卡在这一项</div>" +
        '<div class="bar" style="grid-template-columns:1fr;margin-top:5px"><div class="tr" style="height:5px"><div class="fl" style="width:' +
        Math.round(t.n / D.people.length * 100) + '%"></div></div></div></div>';
      n.style.cursor = "pointer";
      n.onclick = function () {
        const who = D.people.filter(function (p) { return unmet(p).some(function (i) { return i.name === t.k; }); });
        U.openDrawer({
          title: t.k,
          sub: who.length + " 人未达标",
          sections: [{ h: "涉及人员", html: who.map(function (p) {
            return '<div class="itemrow"><b>' + U.esc(p.name) + "</b> " + U.esc(p.stageLabel) + " · " + U.esc(p.unit) + "</div>";
          }).join("") }]
        });
      };
      body.appendChild(n);
    });
    card.appendChild(body);
    main.appendChild(card);

    /* 三条通道 */
    LANES.forEach(function (l) {
      const sec = U.el("div", "card");
      const h = U.el("header");
      h.appendChild(U.el("h3", null, l.t));
      const total = groups[l.k].length;
      h.appendChild(U.el("span", "hint", total + " 人 · " + l.stages.length + " 段"));
      sec.appendChild(h);
      const b = U.el("div", "body");
      const kb = U.el("div", "kanban lanes");
      kb.style.setProperty("--cols", l.stages.length);
      if (l.stages.length === 1) kb.style.gridTemplateColumns = "minmax(200px, 340px)";
      l.stages.forEach(function (s) {
        const list = groups[l.k].filter(function (p) { return p.stage === s; });
        const col = U.el("div", "col");
        const label = list.length ? list[0].stageLabel : s;
        const over = list.filter(function (p) { return p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined && p.pipe.ctlLeft < 0; }).length;
        col.innerHTML = '<header><span>' + U.esc(label) + "</span><b>" + list.length + "</b></header>";
        const cbody = U.el("div", "cbody");
        if (!list.length) cbody.appendChild(U.el("div", "empty", "—"));
        list.forEach(function (p) {
          const n = U.el("div", "pcard");
          const pr = pct(p);
          const g = gapText(p);
          const hasItems = (p.items || []).length > 0;
          const overdue = p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined && p.pipe.ctlLeft < 0;
          n.innerHTML = '<div class="pt"><b>' + U.esc(p.name) + '</b><span class="mini gray">' + U.esc(p.unit) + "</span></div>" +
            (g ? '<div class="pg">' + (overdue ? "⏱ " : "差 ") + U.esc(g) + "</div>" : hasItems ? '<div class="pg ok">硬性项已齐</div>' : '<div class="pg">未录入硬性项</div>') +
            (pr === null ? "" : '<div class="bar"><div class="tr"><div class="fl" style="width:' + pr + '%"></div></div></div>');
          n.onclick = function () { openCard(p, byPid[p.id] || []); };
          cbody.appendChild(n);
        });
        col.appendChild(cbody);
        kb.appendChild(col);
      });
      b.appendChild(kb);
      sec.appendChild(b);
      main.appendChild(sec);
    });

    function openCard(p, list) {
      const secs = [];
      secs.push({
        h: "位置",
        html: U.esc(p.stageLabel) + " · 起始 <b>" + U.esc(p.stageSince || "—") + "</b>" +
          (p.sinceSrc ? ' <span class="mini gray">（' + U.esc(p.sinceSrc) + "）</span>" : "") +
          "<br>" + U.esc(p.unit) + " 班组 · " + U.esc(p.id || "—")
      });
      const pipe = p.pipe || {};
      if (pipe.ctlName) {
        secs.push({
          h: "进度",
          html: U.esc(pipe.ctlName) + (pipe.used !== null && pipe.used !== undefined ? "：已用 <b>" + pipe.used + "</b> 天" : "") +
            (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined
              ? "，剩余 <b style=\"color:var(--" + (pipe.ctlLeft < 0 ? "red" : pipe.ctlLeft <= 60 ? "amber" : "green") + ")\">" + pipe.ctlLeft + "</b> 天"
              : "") +
            (pipe.gap !== null && pipe.gap !== undefined ? "<br>起落还差 <b>" + pipe.gap + "</b> 个" : "") +
            (pipe.eta ? "<br>按当前节奏预计 <b>" + U.esc(pipe.eta) + "</b> 达成" : "")
        });
      }
      const un = unmet(p);
      const items = (p.items || []).map(function (i) {
        const ok = i.met ? '<span class="tag green">达标</span>' : i.met === false ? '<span class="tag red">未达标</span>' : '<span class="tag gray">未知</span>';
        return '<div class="itemrow">' + ok + " " + U.esc(i.name) + " <b>" + (i.cur === null || i.cur === undefined || i.cur === "" ? "—" : i.cur) + "</b>" +
          (i.need !== null && i.need !== undefined && i.need !== "" ? " / " + i.need + (i.unit ? " " + U.esc(i.unit) : "") : "") + "</div>";
      }).join("");
      if (items) secs.push({ h: "硬性项（未达标 " + un.length + " 项）", html: items });
      if (list.length) {
        secs.push({ h: "预警（" + list.length + " 条）", html: list.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer"><div class="dot" style="background:var(--' + a.level + ')"></div>' +
            '<div><div class="tt">' + U.esc(a.topic) + '</div><div class="dd">' + U.esc(a.evidence || "") + "</div></div></div>";
        }).join("") });
      }
      U.openDrawer({ title: p.name + " · " + p.stageLabel, sub: U.esc(p.unit) + " 班组", sections: secs });
      const b = document.getElementById("dwBody");
      [].slice.call(b.querySelectorAll(".li[data-rid]")).forEach(function (n) {
        n.onclick = function () {
          const a = list.filter(function (x) { return x.ruleId === n.getAttribute("data-rid"); })[0];
          if (a) U.alertDrawer(a);
        };
      });
    }
  }

  root.SZPipeline = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);



