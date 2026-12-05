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
      return hot ? hot + " 条红橙预警" : "无红橙预警";
    }
    if (k === "lifecycle") {
      const p = D.planStats;
      if (p) return (p.blocked || 0) + " 人未达标";
      return people.length ? "按人规划" : "";
    }
    if (k === "creds") {
      const n = people.reduce(function (s, p) { return s + (p.credUrgent || 0); }, 0);
      return n ? n + " 项临近到期" : "无临近到期";
    }
    if (k === "events") {
      const n = people.reduce(function (s, p) { return s + ((p.events || []).length ? 1 : 0); }, 0);
      return n ? n + " 人有记录" : "无记录";
    }
    if (k === "quality") {
      const c = D.ruleCoverage;
      if (c) return (c.blocked || 0) + " 条缺数据";
      return "规则覆盖";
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
    kpis.appendChild(U.kpi({ label: "功能页", value: nav.flat.length, sub: "按业务分组" }));
    kpis.appendChild(U.kpi({ label: "在册人员", value: (D.people || []).length, sub: "全部页面共用一份数据" }));
    const cov = (root.SZRules && root.SZRules.coverage) ? root.SZRules.coverage(D, alerts) : [];
    kpis.appendChild(U.kpi({ label: "可执行规则", value: cov.length || 50, sub: "预警与晋升共用判定规则" }));
    kpis.appendChild(U.kpi({ label: "数据表", value: (D.meta && D.meta.sheetCount) || 48, sub: "WPS 台账工作表" }));
    wrap.appendChild(kpis);

    /* 按任务找：先给最常见的 6 件事，减少“从哪个菜单进”的犹豫 */
    const quick = U.el("section", "card dirquick");
    const qh = U.el("header");
    qh.appendChild(U.el("h3", null, "常用入口"));
    quick.appendChild(qh);
    const qb = U.el("div", "dirquick-grid");
    [
      ["人员查找", "按姓名、工号、班组或阶段筛选", "#/people"],
      ["资质到期", "查看体检、复训、英语等有效期", "#/creds"],
      ["晋升状态", "查看阶段、下一站与未达标项", "#/lifecycle"],
      ["预警处理", "按级别查看预警与判定依据", "#/alerts"],
      ["检查与谈心", "按人员汇总检查、谈心、学习记录", "#/events"],
      ["数据补录", "查看缺失字段与对应规则", "#/quality"]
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
      card.appendChild(hd);
      const grid = U.el("div", "dirgrid");
      g.items.forEach(function (it) {
        const a = U.el("a", "dircard");
        a.href = "#/" + it.k;
        a.innerHTML = '<span class="dic">' + esc(it.ic || "·") + "</span>" +
          '<span class="dmain"><b>' + esc(it.t) + "</b><span class=\"dd\">" + esc(it.d || "") + "</span></span>" +
          '<span class="dmeta">' + esc(countFor(it.k, D, alerts)) + '<i aria-hidden="true">→</i></span>';
        grid.appendChild(a);
      });
      card.appendChild(grid);
      wrap.appendChild(card);
    });
  }

  root.SZDirectory = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
