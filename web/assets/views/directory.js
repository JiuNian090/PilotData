/* 功能目录：把侧栏的分组、页面用途和“什么时候用”摊开成一张大纲。
   目的不是再放一遍导航，而是让人先按任务找到入口，再进具体页面。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }

  function countFor(k, D, alerts) {
    const people = D.people || [];
    if (k === "people") return people.length + " 人";
    if (k === "alerts") {
      const hot = (alerts || []).filter(function (a) { return a.level === "red" || a.level === "amber"; }).length;
      return hot ? hot + " 条红橙" : "无红橙";
    }
    if (k === "lifecycle") {
      const p = D.planStats;
      if (p) return (p.blocked || 0) + " 人卡点";
      return people.length ? "按人规划" : "";
    }
    if (k === "creds") {
      const n = people.reduce(function (s, p) { return s + (p.credUrgent || 0); }, 0);
      return n ? n + " 项临期" : "无临期";
    }
    if (k === "events") {
      const n = people.reduce(function (s, p) { return s + ((p.events || []).length ? 1 : 0); }, 0);
      return n ? n + " 人有记录" : "待接入";
    }
    if (k === "quality") {
      const c = D.ruleCoverage;
      if (c) return (c.blocked || 0) + " 条缺数据";
      return "看规则为什么沉默";
    }
    return "";
  }

  function render(wrap, ctx) {
    const D = ctx.D, alerts = ctx.alerts || [];
    const nav = root.SZNav;
    if (!nav) {
      wrap.appendChild(U.el("div", "empty", "导航目录未加载。"));
      return;
    }

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "功能页", value: nav.flat.length, sub: "按任务分成 " + nav.groups.length + " 组" }));
    kpis.appendChild(U.kpi({ label: "在册人员", value: (D.people || []).length, sub: "所有页面都从同一份数据取数" }));
    kpis.appendChild(U.kpi({ label: "规则", value: 40, sub: "预警与规划共用一套判定" }));
    kpis.appendChild(U.kpi({ label: "数据表", value: (D.meta && D.meta.sheetCount) || 48, sub: "WPS 台账工作表" }));
    wrap.appendChild(kpis);

    /* 按任务找：先给最常见的 6 件事，减少“从哪个菜单进”的犹豫 */
    const quick = U.el("section", "card dirquick");
    const qh = U.el("header");
    qh.appendChild(U.el("h3", null, "按任务找"));
    qh.appendChild(U.el("span", "hint", "不知道去哪个页面时，从这里进"));
    quick.appendChild(qh);
    const qb = U.el("div", "dirquick-grid");
    [
      ["找人", "按姓名 / 工号 / 班组 / 阶段筛选", "#/people"],
      ["看谁临期", "体检、复训、英语、资质到期", "#/creds"],
      ["看谁卡住", "阶段、下一站、卡点、下一动作", "#/lifecycle"],
      ["处理预警", "红橙黄灰分级，点条目看依据", "#/alerts"],
      ["查检查 / 谈心", "按人汇总的检查、谈话、学习、复盘", "#/events"],
      ["补数据", "哪条规则缺哪张表哪一列", "#/quality"]
    ].forEach(function (x) {
      const a = U.el("a", "dirq", '<span class="dq-t">' + esc(x[0]) + '</span><span class="dq-d">' + esc(x[1]) + '</span><span class="dq-go">→</span>');
      a.href = x[2];
      qb.appendChild(a);
    });
    quick.appendChild(qb);
    wrap.appendChild(quick);

    /* 大纲：组 → 页面 → 用途 */
    nav.groups.forEach(function (g) {
      const card = U.el("section", "card dirgroup");
      const hd = U.el("header");
      hd.appendChild(U.el("h3", null, g.g));
      hd.appendChild(U.el("span", "hint", g.hint || ""));
      card.appendChild(hd);
      const grid = U.el("div", "dirgrid");
      g.items.forEach(function (it) {
        const a = U.el("a", "dircard");
        a.href = "#/" + it.k;
        a.innerHTML = '<span class="dic">' + esc(it.ic || "·") + "</span>" +
          '<span class="dmain"><b>' + esc(it.t) + "</b><span class=\"dd\">" + esc(it.d || "") + "</span></span>" +
          '<span class="dmeta">' + esc(countFor(it.k, D, alerts)) + '<i>→</i></span>';
        grid.appendChild(a);
      });
      card.appendChild(grid);
      wrap.appendChild(card);
    });

    const note = U.el("div", "note dirnote");
    note.innerHTML = "所有页面共用同一份 <b>window.DATA</b>：人员、资质、事件、预警不重复存。点任意人员姓名进入档案，再在档案里按“规划 / 资质 / 事件 / 预警”切换，就能跨分类追踪。";
    wrap.appendChild(note);
  }

  root.SZDirectory = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
