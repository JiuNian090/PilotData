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

  function render(root, ctx) {
    const people = (ctx.D && ctx.D.people) || [];
    const alerts = ctx.alerts || [];
    const g = group(alerts);
    const hot = alerts.filter((a) => a.level !== "gray");
    const quality = qualityStats(alerts);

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

    const two = U.el("div", "grid");
    two.style.gridTemplateColumns = "minmax(0,1.15fr) minmax(0,1fr)";
    two.appendChild(U.card({
      title: "分部态势",
      hint: "在册 " + people.length + " 人 · 按技术阶段",
      body: bars(stageItems, stageMax),
      actions: [(function () {
        const b = U.el("button", "btn", "训练管道");
        b.onclick = () => location.hash = "#/pipeline";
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

    root.appendChild(wrap);
  }

  root.SZCockpit = { render };
})(typeof globalThis !== "undefined" ? globalThis : this);

