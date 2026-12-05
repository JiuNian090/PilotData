/* 预警概览：一眼看清"今天该找谁"。只读，不改数据。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const STAGES = [
    ["STU", "学员"], ["CP_A1", "A1 副驾驶"], ["CP_A2", "A2 副驾驶"], ["CP_B", "B 类副驾驶"],
    ["CP_C", "C 类副驾驶"], ["CP_D", "D 类副驾驶"], ["CP_E", "E 类副驾驶"],
    ["CAP_Z", "Z 类机长"], ["CAP_A", "A 类机长"], ["CAP_C", "C 类机长"], ["CAP_D", "D 类机长"],
    ["CAP_E", "E 类机长"], ["CAP_F", "F 类机长"], ["INS", "教员"]
  ];

  function group(alerts) {
    const g = { red: [], amber: [], yellow: [], gray: [] };
    alerts.forEach((a) => { (g[a.level] || g.gray).push(a); });
    return g;
  }
  function uniquePeople(list) { return new Set(list.map((a) => a.id)).size; }

  function unitStats(people, alerts) {
    const byUnit = {};
    people.forEach((p) => {
      const k = p.unit || "(未分班组)";
      byUnit[k] = byUnit[k] || { unit: k, n: 0, red: 0, amber: 0, yellow: 0, gray: 0 };
      byUnit[k].n++;
    });
    alerts.forEach((a) => {
      const u = byUnit[a.unit || "(未分班组)"];
      if (u) u[a.level] = (u[a.level] || 0) + 1;
    });
    return Object.values(byUnit).sort((a, b) => (b.red + b.amber) - (a.red + a.amber) || b.n - a.n);
  }

  function bars(items, max) {
    const box = U.el("div", "bars");
    items.forEach((it) => {
      const row = U.el("div", "bar");
      row.appendChild(U.el("div", "lb", U.esc(it.label)));
      const tr = U.el("div", "tr");
      const fl = U.el("div", "fl");
      fl.style.width = max ? Math.max(2, Math.round((it.value / max) * 100)) + "%" : "0%";
      tr.appendChild(fl);
      row.appendChild(tr);
      row.appendChild(U.el("div", "vv", String(it.value)));
      box.appendChild(row);
    });
    return box;
  }

  function alertRows(list, limit) {
    const box = U.el("div", "list");
    list.slice(0, limit).forEach((a) => {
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
      row.onclick = () => U.alertDrawer(a);
      box.appendChild(row);
    });
    if (!list.length) box.appendChild(U.el("div", "empty", "没有需要处理的事项"));
    return box;
  }

  function qualityStats(alerts) {
    const m = {};
    alerts.filter((a) => a.level === "gray").forEach((a) => {
      m[a.ruleId] = m[a.ruleId] || { id: a.ruleId, name: a.topic, clause: a.clause, n: 0, ids: {} };
      m[a.ruleId].n++;
      m[a.ruleId].ids[a.id] = 1;
    });
    return Object.values(m).map((x) => ({ id: x.id, name: x.name, clause: x.clause, n: x.n, people: Object.keys(x.ids).length }))
      .sort((a, b) => b.people - a.people);
  }

  function ageStats(people) {
    const ages = people.map(function (p) { return p.age; }).filter(function (n) { return typeof n === "number" && n > 15 && n < 70; });
    const avg = ages.length ? Math.round(ages.reduce(function (s, n) { return s + n; }, 0) / ages.length) : null;
    return {
      avg: avg,
      over50: people.filter(function (p) { return typeof p.age === "number" && p.age >= 50; }).length,
      cap: people.filter(function (p) { return /^CAP_/.test(p.stage || ""); }).length,
      fo: people.filter(function (p) { return /^CP_/.test(p.stage || ""); }).length,
      stu: people.filter(function (p) { return p.stage === "STU"; }).length,
      ins: people.filter(function (p) { return p.stage === "INS"; }).length
    };
  }

  function gapStats(people) {
    const creds = [];
    people.forEach(function (p) { (p.cred || []).forEach(function (c) { creds.push(c); }); });
    const cnt = function (fn) { return creds.filter(fn).length; };
    const withState = function (s) { return cnt(function (c) { return c.state === s; }); };
    return {
      expired: withState("expired"),
      d30: cnt(function (c) { return c.days !== null && c.days >= 0 && c.days <= 30; }),
      d60: cnt(function (c) { return c.days !== null && c.days > 30 && c.days <= 60; }),
      d90: cnt(function (c) { return c.days !== null && c.days > 60 && c.days <= 90; }),
      unverified: withState("unverified"),
      missing: withState("missing"),
      ldgMissing: people.filter(function (p) {
        const c = p.credIndex && p.credIndex.LDG90;
        return !c || c.state === "missing" || c.days === null;
      }).length,
      route180: people.filter(function (p) { return p.exp && p.exp.route180 === true; }).length,
      routeUnknown: people.filter(function (p) { return /^CAP_/.test(p.stage || "") && (!p.exp || p.exp.daysSinceFlight === null); }).length,
      tenH: people.filter(function (p) { return p.stage === "CP_A1" && p.exp && p.exp.monthly10hMet === false; }).length
    };
  }

  function render(root, ctx) {
    const people = (ctx.D && ctx.D.people) || [];
    const alerts = ctx.alerts || [];
    const g = group(alerts);
    const hot = alerts.filter((a) => a.level !== "gray");
    const quality = qualityStats(alerts);
    const age = ageStats(people);
    const gap = gapStats(people);

    const wrap = U.el("div", "grid");
    wrap.style.gap = "14px";

    const kp = U.el("div", "grid kpis");
    kp.appendChild(U.kpi({ label: "红色 · 逾期或 30 天内", level: "red", value: g.red.length, sub: g.red.length + " 条 · " + uniquePeople(g.red) + " 人", onClick: () => location.hash = "#/alerts?level=red" }));
    kp.appendChild(U.kpi({ label: "橙色 · 31–60 天", level: "amber", value: g.amber.length, sub: "提前一个月安排", onClick: () => location.hash = "#/alerts?level=amber" }));
    kp.appendChild(U.kpi({ label: "黄色 · 61–90 天", level: "yellow", value: g.yellow.length, sub: "留意排期", onClick: () => location.hash = "#/alerts?level=yellow" }));
    kp.appendChild(U.kpi({ label: "灰色 · 数据缺口", level: "gray", value: g.gray.length, sub: "补数据后才有预警", onClick: () => location.hash = "#/alerts?level=gray" }));
    wrap.appendChild(kp);

    /* 态势 + 班组 */
    const sc = {};
    people.forEach((p) => { sc[p.stage] = (sc[p.stage] || 0) + 1; });
    const stageItems = STAGES.filter(([k]) => sc[k]).map(([k, lb]) => ({ label: lb, value: sc[k] }));
    const stageMax = Math.max.apply(null, stageItems.map((x) => x.value).concat([1]));

    const struct = U.el("div");
    const pills = U.el("div", "ovstruct");
    const pill = function (t, v, cls) {
      const p = U.el("span", "ovpill" + (cls ? " " + cls : ""));
      p.innerHTML = U.esc(t) + " <b>" + U.esc(v) + "</b>";
      return p;
    };
    pills.appendChild(pill("平均年龄", age.avg === null ? "—" : age.avg + " 岁", ""));
    pills.appendChild(pill("50 岁以上", age.over50, age.over50 ? "amber" : ""));
    pills.appendChild(pill("机长", age.cap, ""));
    pills.appendChild(pill("副驾驶", age.fo, ""));
    pills.appendChild(pill("学员", age.stu, ""));
    pills.appendChild(pill("教员", age.ins, ""));
    struct.appendChild(pills);
    struct.appendChild(bars(stageItems, stageMax));

    const two = U.el("div", "grid");
    two.style.gridTemplateColumns = "minmax(0,1.15fr) minmax(0,1fr)";
    two.appendChild(U.card({
      title: "分部态势",
      hint: "在册 " + people.length + " 人 · 年龄结构与技术阶段",
      body: struct,
      actions: [(function () {
        const b = U.el("button", "btn", "成长路径");
        b.onclick = () => location.hash = "#/lifecycle";
        return b;
      })()]
    }));

    const us = unitStats(people, alerts).slice(0, 7);
    const uBody = U.el("div", "list");
    us.forEach((u) => {
      const row = U.el("div", "li");
      row.appendChild(U.el("div", "dot"));
      const mid = U.el("div");
      const denom = Math.max(u.n, u.red + u.amber + u.yellow + u.gray, 1);
      mid.innerHTML = '<div class="tt">' + U.esc(u.unit) + ' <span style="font-weight:400;color:var(--muted);font-size:11.5px">' + u.n + " 人</span></div>" +
        '<div class="dd">红 ' + u.red + " · 橙 " + u.amber + " · 黄 " + u.yellow + " · 灰 " + u.gray + "</div>" +
        '<div class="unitbar">' +
        '<i style="display:block;height:100%;width:' + (u.red / denom * 100) + '%;background:var(--red)"></i>' +
        '<i style="display:block;height:100%;width:' + (u.amber / denom * 100) + '%;background:var(--amber)"></i>' +
        '<i style="display:block;height:100%;width:' + (u.yellow / denom * 100) + '%;background:var(--yellow)"></i>' +
        '<i style="display:block;height:100%;width:' + (u.gray / denom * 100) + '%;background:var(--gray)"></i></div>';
      row.appendChild(mid);
      row.appendChild(U.el("div"));
      row.onclick = () => location.hash = "#/alerts?unit=" + encodeURIComponent(u.unit);
      uBody.appendChild(row);
    });
    two.appendChild(U.card({ title: "班组风险对比", hint: "比红橙数与人均，不比绝对人数", body: uBody }));
    wrap.appendChild(two);

    /* 今日必办 + 数据缺口 */
    const two2 = U.el("div", "grid");
    two2.style.gridTemplateColumns = "minmax(0,1.45fr) minmax(0,1fr)";
    const hotSorted = hot.slice().sort((a, b) => (a.days === null ? 9999 : a.days) - (b.days === null ? 9999 : b.days));
    two2.appendChild(U.card({
      title: "今日必办",
      hint: "按剩余天数排序 · 共 " + hot.length + " 条",
      body: alertRows(hotSorted, 12),
      actions: [(function () {
        const b = U.el("button", "btn", "全部预警");
        b.onclick = () => location.hash = "#/alerts";
        return b;
      })()]
    }));

    const qBody = U.el("div", "list");
    quality.slice(0, 8).forEach((r) => {
      const row = U.el("div", "li gray");
      row.appendChild(U.el("div", "dot"));
      const mid = U.el("div");
      mid.innerHTML = '<div class="tt">' + U.esc(r.name) + '</div><div class="dd">影响 ' + r.people + " 人 · 补上才能判</div>";
      row.appendChild(mid);
      row.appendChild(U.el("div", "rt", '<span class="tag gray">' + r.people + "</span>"));
      row.onclick = () => location.hash = "#/alerts?level=gray&kind=quality";
      qBody.appendChild(row);
    });
    if (!quality.length) qBody.appendChild(U.el("div", "empty", "数据完整"));
    two2.appendChild(U.card({ title: "数据缺口", hint: "先补数据，预警才准", body: qBody }));
    wrap.appendChild(two2);

    /* 资质与经历缺口：宏观只看数，点进去看人 */
    const gapBody = U.el("div", "list");
    const gapRows = [
      { n: gap.expired, t: "资质已逾期", d: "体检 / 复训 / 熟练检查等已过有效期", href: "#/creds", cls: gap.expired ? "red" : "" },
      { n: gap.d30, t: "30 天内到期", d: "先排体检、复训与检查", href: "#/creds", cls: gap.d30 ? "red" : "" },
      { n: gap.d60 + gap.d90, t: "31–90 天内到期", d: "提前一个月安排，避免临时停飞", href: "#/creds", cls: (gap.d60 + gap.d90) ? "amber" : "" },
      { n: gap.unverified, t: "课程记录待核对", d: "从学习/检查记录找到证据，未等同正式资质", href: "#/quality", cls: gap.unverified ? "amber" : "" },
      { n: gap.ldgMissing, t: "90 天 3 起落缺数据", d: "没有近期经历，无法判是否满足 5.2.5.1", href: "#/cycle", cls: gap.ldgMissing ? "gray" : "" },
      { n: gap.route180, t: "180 天未执行航线", d: "审班前提示，核对近期经历", href: "#/cycle", cls: gap.route180 ? "amber" : "" },
      { n: gap.routeUnknown, t: "缺最近一次飞行日期", d: "机长 180 天规则因此无法自动判", href: "#/cycle", cls: gap.routeUnknown ? "gray" : "" },
      { n: gap.tenH, t: "A1 月度 10 小时不足", d: "获得资格次月起每月不少于 10 h", href: "#/cycle", cls: gap.tenH ? "amber" : "" }
    ];
    gapRows.forEach(function (r) {
      const row = U.el("div", "li" + (r.n ? " " + (r.cls || "") : ""));
      row.appendChild(U.el("div", "dot"));
      const mid = U.el("div");
      mid.innerHTML = '<div class="tt">' + U.esc(r.t) + '</div><div class="dd">' + U.esc(r.d) + "</div>";
      row.appendChild(mid);
      row.appendChild(U.el("div", "rt", '<span class="tag ' + (r.n ? (r.cls || "navy") : "gray") + '">' + r.n + "</span>"));
      row.onclick = function () { location.hash = r.href; };
      gapBody.appendChild(row);
    });
    wrap.appendChild(U.card({
      title: "资质与经历缺口",
      hint: "资质 / 近期经历 / 起落 / 课程，点任一行看明细；缺数据不补零",
      body: gapBody
    }));

    root.appendChild(wrap);
  }

  root.SZCockpit = { render };
})(typeof globalThis !== "undefined" ? globalThis : this);
