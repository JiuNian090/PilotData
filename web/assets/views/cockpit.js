/* 总览：只回答三个问题——今天先处理什么、队伍是什么结构、资质与经历缺什么。
   每个区块只放一个主图/一组数字；所有数字都能点到明细页。只读，不改数据。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const STAGES = [
    ["STU", "学员"], ["CP_A1", "A1"], ["CP_A2", "A2"], ["CP_B", "B"], ["CP_C", "C"],
    ["CP_D", "D"], ["CP_E", "E"], ["CAP_Z", "Z 机长"], ["CAP_A", "A 机长"], ["CAP_C", "C 机长"],
    ["CAP_D", "D 机长"], ["CAP_E", "E 机长"], ["CAP_F", "F 机长"], ["INS", "教员"]
  ];
  /* 阶段构成只用一条色阶表达“职业生涯进程”，不借用红/橙/绿风险色，避免与预警混读 */
  const STAGE_RAMP = ["#DCE6F3", "#CBD9EC", "#B9CDE4", "#A8C0DC", "#96B4D4", "#84A7CB", "#729AC3",
    "#608DBB", "#4E80B2", "#3D73A9", "#2E64A0", "#225594", "#174681", "#0F386B"];
  const STAGE_COLOR = {};
  STAGES.forEach(function (s, i) { STAGE_COLOR[s[0]] = STAGE_RAMP[i] || "#96B4D4"; });

  function group(alerts) {
    const g = { red: [], amber: [], yellow: [], gray: [] };
    alerts.forEach((a) => { (g[a.level] || g.gray).push(a); });
    return g;
  }
  function peopleOf(list) { return new Set(list.map((a) => a.pid || a.id)).size; }

  function stack(parts, height) {
    const box = U.el("div", "ovstack");
    if (height) box.style.height = height + "px";
    parts.forEach(function (p) {
      if (!p.value) return;
      const seg = U.el("i");
      seg.style.width = (p.value / p.total * 100) + "%";
      seg.style.background = p.color;
      seg.title = p.label + " " + p.value + (p.unit || " 人");
      if (p.href) {
        seg.style.cursor = "pointer";
        seg.onclick = function () { location.hash = p.href; };
      }
      box.appendChild(seg);
    });
    return box;
  }

  function alertRows(list, limit) {
    const box = U.el("div", "list");
    list.slice(0, limit).forEach(function (a) {
      const row = U.el("div", "li " + a.level);
      row.appendChild(U.el("div", "dot"));
      const mid = U.el("div");
      mid.appendChild(U.el("div", "tt", U.esc(a.who) + ' <span style="font-weight:400;color:var(--muted);font-size:11.5px">' +
        U.esc(a.grade || "") + (a.unit ? " · " + U.esc(a.unit) + "组" : "") + "</span>"));
      mid.appendChild(U.el("div", "dd", U.esc(a.topic) + (a.evidence ? " · " + U.esc(a.evidence) : "")));
      row.appendChild(mid);
      const rt = U.el("div", "rt");
      rt.innerHTML = U.clauseTag(a.clause) +
        '<div style="margin-top:3px;font-size:11.5px;color:' + (a.days < 0 ? "var(--red)" : "var(--muted)") +
        ";font-weight:" + (a.days < 0 ? "700" : "400") + '">' + U.esc(U.daysText(a.days)) + "</div>";
      row.appendChild(rt);
      row.onclick = function () { U.alertDrawer(a); };
      box.appendChild(row);
    });
    if (!list.length) box.appendChild(U.el("div", "empty", "无待处理事项"));
    return box;
  }

  function render(root, ctx) {
    const people = (ctx.D && ctx.D.people) || [];
    const alerts = ctx.alerts || [];
    const g = group(alerts);
    const dated = [];
    people.forEach(function (p) { (p.cred || []).forEach(function (c) { if (c.state !== "missing" && c.days !== null) dated.push(c); }); });
    const expired = dated.filter(function (c) { return c.days < 0; });
    const d30 = dated.filter(function (c) { return c.days >= 0 && c.days <= 30; });
    const d60 = dated.filter(function (c) { return c.days > 30 && c.days <= 60; });
    const d90 = dated.filter(function (c) { return c.days > 60 && c.days <= 90; });
    const missingPeople = people.filter(function (p) { return (p.credMissing || []).length; }).length;
    const riskPeople = peopleOf(g.red.concat(g.amber));
    const cap = people.filter(function (p) { return /^CAP_/.test(p.stage || ""); }).length;
    const fo = people.filter(function (p) { return /^CP_/.test(p.stage || ""); }).length;
    const stu = people.filter(function (p) { return p.stage === "STU"; }).length;
    const ins = people.filter(function (p) { return p.stage === "INS"; }).length;

    const stageCount = {};
    people.forEach(function (p) { stageCount[p.stage] = (stageCount[p.stage] || 0) + 1; });
    const stageParts = STAGES.filter(function (s) { return stageCount[s[0]]; }).map(function (s) {
      return { label: s[1], value: stageCount[s[0]], total: people.length, color: STAGE_COLOR[s[0]] || "var(--navy-300)", href: "#/people?stage=" + encodeURIComponent(s[0]) };
    });

    const ldgMissing = people.filter(function (p) { const c = p.credIndex && p.credIndex.LDG90; return !c || c.state === "missing" || c.days === null; }).length;
    const route180 = people.filter(function (p) { return p.exp && p.exp.route180 === true; }).length;
    const routeUnknown = people.filter(function (p) { return /^CAP_/.test(p.stage || "") && (!p.exp || p.exp.daysSinceFlight === null); }).length;
    const tenH = people.filter(function (p) { return p.stage === "CP_A1" && p.exp && p.exp.monthly10hMet === false; }).length;
    const unverified = dated.filter(function (c) { return c.state === "unverified"; }).length;

    const wrap = U.el("div", "grid ov");
    wrap.style.gap = "14px";

    /* 顶部：四个数，分别回答“多少人、多少要处理、多少快到期、多少缺数据” */
    const kp = U.el("div", "grid kpis");
    kp.appendChild(U.kpi({ label: "在册人员", value: people.length, sub: "机长 " + cap + " · 副驾驶 " + fo + " · 学员 " + stu + " · 教员 " + ins, onClick: function () { location.hash = "#/people"; } }));
    kp.appendChild(U.kpi({ label: "需关注人员", level: riskPeople ? "red" : "", value: riskPeople, sub: "红 " + g.red.length + " 条预警 · 橙 " + g.amber.length + " 条预警", onClick: function () { location.hash = "#/alerts?level=red"; } }));
    kp.appendChild(U.kpi({ label: "30 天内到期", level: (expired.length + d30.length) ? "red" : "", value: expired.length + d30.length, sub: "已逾期 " + expired.length + " · 30 天内 " + d30.length, onClick: function () { location.hash = "#/creds?state=urgent"; } }));
    kp.appendChild(U.kpi({ label: "资质字段缺失", level: missingPeople ? "gray" : "", value: missingPeople, sub: "至少缺一类到期证据", onClick: function () { location.hash = "#/quality"; } }));
    wrap.appendChild(kp);

    /* 一、今日运行：左图只回答“风险长什么样”，右列只回答“先找谁” */
    const today = U.el("div", "grid ovsplit");
    const ovLeft = U.el("div", "ovcol");
    const ovRight = U.el("div", "ovcol");
    today.appendChild(ovLeft);
    today.appendChild(ovRight);
    const dist = U.el("div");
    dist.appendChild(stack([
      { label: "红", value: g.red.length, total: alerts.length, color: "var(--red)", href: "#/alerts?level=red", unit: " 条" },
      { label: "橙", value: g.amber.length, total: alerts.length, color: "var(--amber)", href: "#/alerts?level=amber", unit: " 条" },
      { label: "黄", value: g.yellow.length, total: alerts.length, color: "var(--yellow)", href: "#/alerts?level=yellow", unit: " 条" },
      { label: "灰", value: g.gray.length, total: alerts.length, color: "var(--gray)", href: "#/alerts?level=gray", unit: " 条" }
    ], 16));
    const lv = U.el("div", "lvrows");
    [["红", "已逾期或 30 天内", g.red.length, "red"], ["橙", "31–60 天", g.amber.length, "amber"], ["黄", "61–90 天", g.yellow.length, "yellow"], ["灰", "缺数据", g.gray.length, "gray"]].forEach(function (x) {
      const row = U.el("div", "lvrow");
      row.innerHTML = '<i class="lvdot ' + x[3] + '"></i><span class="lvn">' + x[0] + '</span><span class="lvd">' + U.esc(x[1]) +
        '</span><b class="lvq">' + x[2] + '</b><span class="lvs">' + (alerts.length ? Math.round(x[2] / alerts.length * 100) : 0) + "%</span>";
      row.style.cursor = "pointer";
      row.onclick = function () { location.hash = "#/alerts?level=" + x[3]; };
      lv.appendChild(row);
    });
    dist.appendChild(lv);
    ovLeft.appendChild(U.card({
      title: "预警等级分布",
      body: dist,
      actions: [(function () { const b = U.el("button", "btn", "预警管理"); b.onclick = function () { location.hash = "#/alerts"; }; return b; })()]
    }));

    const hotSorted = g.red.concat(g.amber, g.yellow).sort(function (a, b) {
      return (a.days === null ? 9999 : a.days) - (b.days === null ? 9999 : b.days);
    });
    ovRight.appendChild(U.card({
      title: "近期到期事项",
      body: alertRows(hotSorted, 5),
      actions: [(function () { const b = U.el("button", "btn", "查看全部 " + (g.red.length + g.amber.length + g.yellow.length) + " 条"); b.onclick = function () { location.hash = "#/alerts"; }; return b; })()]
    }));
    wrap.appendChild(today);

    /* 二、人员结构：一张 100% 堆叠条，回答“队伍由谁构成” */
    const struct = U.el("div");
    struct.appendChild(stack(stageParts, 18));
    const sl = U.el("div", "ovlegend");
    stageParts.forEach(function (s) {
      const i = U.el("span", "ovlg");
      i.innerHTML = '<i style="background:' + s.color + '"></i>' + U.esc(s.label) + " <b>" + s.value + "</b>";
      i.style.cursor = "pointer";
      i.onclick = function () { location.hash = s.href; };
      sl.appendChild(i);
    });
    struct.appendChild(sl);
    wrap.appendChild(U.card({
      title: "技术阶段构成",
      body: struct,
      actions: [(function () { const b = U.el("button", "btn", "人员名册"); b.onclick = function () { location.hash = "#/people"; }; return b; })()]
    }));

    /* 三、资质与经历缺口：左“到期”，右“经历/证据”，各自只回答一个问题 */
    const gaps = U.el("div", "grid ovsplit");
    const credBox = U.el("div");
    const buckets = [
      { label: "已逾期", value: expired.length, cls: "lv-red", href: "#/creds?state=expired" },
      { label: "30 天内", value: d30.length, cls: "lv-amber", href: "#/creds?state=urgent" },
      { label: "31–60 天", value: d60.length, cls: "lv-yellow", href: "#/creds?state=amber" },
      { label: "61–90 天", value: d90.length, cls: "lv-gray", href: "#/creds?state=yellow" }
    ];
    const maxBucket = Math.max.apply(null, buckets.map(function (b) { return b.value; }).concat([1]));
    const cb = U.el("div", "bars");
    buckets.forEach(function (b) {
      const row = U.el("div", "bar");
      row.style.cursor = "pointer";
      row.appendChild(U.el("div", "lb", b.label));
      const tr = U.el("div", "tr");
      const fl = U.el("div", "fl " + b.cls);
      fl.style.width = Math.max(2, Math.round(b.value / maxBucket * 100)) + "%";
      tr.appendChild(fl);
      row.appendChild(tr);
      row.appendChild(U.el("div", "vv", String(b.value)));
      row.onclick = function () { location.hash = b.href; };
      cb.appendChild(row);
    });
    credBox.appendChild(cb);
    gaps.appendChild(U.card({
      title: "资质到期分布",
      body: credBox,
      actions: [(function () { const b = U.el("button", "btn", "资质有效期"); b.onclick = function () { location.hash = "#/creds"; }; return b; })()]
    }));

    const expBox = U.el("div", "list");
    const expRows = [
      { n: ldgMissing, t: "90 天 3 起落记录缺失", d: "无法判定 90 天 3 起落", href: "#/cycle" },
      { n: route180, t: "180 天未执行航线", d: "审班前需核对近期经历", href: "#/cycle" },
      { n: tenH, t: "A1 月度 10 小时不足", d: "获得资格次月起每月不少于 10 小时", href: "#/cycle" },
      { n: unverified, t: "课程记录待核对", d: "学习记录仅证明参训，不等同资质", href: "#/quality" },
      { n: routeUnknown, t: "最近飞行日期缺失", d: "机长 180 天规则无法判定", href: "#/quality" }
    ];
    expRows.forEach(function (r) {
      const row = U.el("div", "li" + (r.n ? " gray" : ""));
      row.appendChild(U.el("div", "dot"));
      const mid = U.el("div");
      mid.innerHTML = '<div class="tt">' + U.esc(r.t) + '</div><div class="dd">' + U.esc(r.d) + "</div>";
      row.appendChild(mid);
      row.appendChild(U.el("div", "rt", '<span class="tag ' + (r.n ? "gray" : "green") + '">' + r.n + "</span>"));
      row.onclick = function () { location.hash = r.href; };
      expBox.appendChild(row);
    });
    gaps.appendChild(U.card({
      title: "经历与课程缺口",
      body: expBox,
      actions: [(function () { const b = U.el("button", "btn", "相关规则"); b.onclick = function () { location.hash = "#/cycle"; }; return b; })()]
    }));
    const credCard = gaps.children[0];
    const expCard = gaps.children[1];
    if (credCard) ovLeft.appendChild(credCard);
    if (expCard) wrap.appendChild(expCard);

    root.appendChild(wrap);
  }

  root.SZCockpit = { render };
})(typeof globalThis !== "undefined" ? globalThis : this);



