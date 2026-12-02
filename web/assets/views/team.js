/* 队伍与事务：把台账里"记录类"的表按分页展示，只读。
   表格会先过滤掉表单元数据（提交时间/答题时间/填写ID/数据源 之类），
   再按"事的等级"或时间排序，并把等级做成颜色标签。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const TABS = [
    ["重点人员管控", "关注级别 · 管控措施"],
    ["检查计划", "检查组 · 形式 · 发现问题"],
    ["谈心谈话记录", "对象 · 时间 · 内容"],
    ["学习记录", "主题 · 时间 · 学时"],
    ["分部整改帮扶记录", "整改期限 · 是否关闭"],
    ["事件复盘", "经过 · 原因 · 措施"],
    ["分部工作任务", "责任人 · 截止 · 状态"]
  ];

  // 表单/系统字段：对业务没有意义，直接不显示
  const HIDE = /^(提交时间|填写时间|答题时间.*|提交人|填写人|答题人|填写ID|填写人ID|序号|数据源|来源链接|创建时间|更新时间|最后更新|修改时间|记录ID|表单.*|ID)$/;

  const S = { tab: "重点人员管控", q: "" };

  function fmtCell(col, v) {
    const s = String(v === null || v === undefined ? "" : v).trim();
    if (!s) return s;
    if (/时间|日期|期限|退出/.test(col)) {
      if (/^\d{5}(\.\d+)?$/.test(s)) {
        const n = Number(s);
        if (n > 20000 && n < 60000) return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);
      }
      if (/^\d{1,4}$/.test(s) && Number(s) < 1000) return "—";
    }
    return s;
  }

  // 关注级别：重点 > 预防 > 一般
  function levelRank(v) {
    const s = String(v || "");
    if (s.indexOf("重点") >= 0) return 3;
    if (s.indexOf("预防") >= 0) return 2;
    if (s.indexOf("一般") >= 0) return 1;
    return 0;
  }
  function levelCls(v) {
    const r = levelRank(v);
    return r === 3 ? "red" : r === 2 ? "amber" : "gray";
  }
  function dateVal(s) {
    const t = Date.parse(String(s).replace(/-/g, "/"));
    return isNaN(t) ? 0 : t;
  }

  function render(main, ctx) {
    const D = ctx.D;
    const raw = D.raw || {};
    const have = TABS.filter(function (t) { return raw[t[0]] && raw[t[0]].rows.length; });

    if (!have.length) {
      const c = U.el("div", "card");
      const b = U.el("div", "body");
      b.innerHTML = '<div class="empty">队伍与事务的数据随整份工作簿一起导入。<br>当前数据里没有这些记录，请在「数据与规则 → 整份工作簿导入」重新导入一次。<br>健康与体检已单独放到「人员管理 → 健康与体检」。</div>';
      c.appendChild(b);
      main.appendChild(c);
      return;
    }
    if (!raw[S.tab]) S.tab = have[0][0];

    const kpis = U.el("div", "grid kpis");
    have.forEach(function (t) {
      const t0 = t[0], n = raw[t0].rows.length;
      kpis.appendChild(U.kpi({
        label: t0, value: n, sub: t[1],
        level: S.tab === t0 ? "" : "",
        onClick: function () { S.tab = t0; S.q = ""; redraw(); }
      }));
    });
    main.appendChild(kpis);

    const wrap = U.el("div");
    main.appendChild(wrap);

    function redraw() {
      wrap.innerHTML = "";
      const data = raw[S.tab];
      if (!data) return;

      // 列：过滤表单元数据
      const cols = data.cols.map(function (c, i) { return { n: String(c || "").trim(), i: i }; })
        .filter(function (c) { return c.n && !HIDE.test(c.n); });

      const bar = U.el("div", "filters");
      const q = U.el("input");
      q.type = "search";
      q.placeholder = "在本表内搜索姓名 / 关键词";
      q.value = S.q;
      q.oninput = function () { S.q = q.value.trim(); paint(); };
      bar.appendChild(q);
      bar.appendChild(U.el("span", "sp"));
      const cnt = U.el("span", "cnt", "");
      bar.appendChild(cnt);
      wrap.appendChild(bar);

      const card = U.el("div", "card");
      const box = U.el("div", "tblwrap");
      const tbl = U.el("table", "tbl sticky team");
      tbl.innerHTML = "<thead><tr>" + cols.map(function (c) { return "<th>" + U.esc(c.n) + "</th>"; }).join("") + "</tr></thead>";
      const tb = U.el("tbody");
      tbl.appendChild(tb);
      box.appendChild(tbl);
      card.appendChild(box);
      wrap.appendChild(card);
      paint();

      function cell(col, v) {
        const s = fmtCell(col, v);
        if (col.indexOf("关注级别") >= 0) return '<td><span class="chip ' + levelCls(s) + '">' + U.esc(s || "未定级") + "</span></td>";
        if (!s) return "<td>—</td>";
        if (col === "是否关闭") {
          const done = /是|已|true|关闭/.test(s);
          return '<td><span class="chip ' + (done ? "green" : "red") + '">' + U.esc(s) + "</span></td>";
        }
        if (col.indexOf("关注类别") >= 0) return '<td><span class="chip navy">' + U.esc(s) + "</span></td>";
        if (col === "状态") return '<td><span class="chip gray">' + U.esc(s) + "</span></td>";
        return "<td>" + U.esc(s) + "</td>";
      }

      function paint() {
        let rows = data.rows.filter(function (r) {
          if (!S.q) return true;
          return r.join(" ").toLowerCase().indexOf(S.q.toLowerCase()) >= 0;
        });

        // 排序：先按关注级别，其次按第一个日期列倒序
        const lvCol = cols.filter(function (c) { return c.n.indexOf("关注级别") >= 0; })[0];
        const dateCol = cols.filter(function (c) { return /时间|日期|期限/.test(c.n); })[0];
        rows = rows.slice().sort(function (a, b) {
          if (lvCol) {
            const d = levelRank(b[lvCol.i]) - levelRank(a[lvCol.i]);
            if (d) return d;
          }
          if (dateCol) return dateVal(fmtCell(dateCol.n, b[dateCol.i])) - dateVal(fmtCell(dateCol.n, a[dateCol.i]));
          return 0;
        });

        cnt.textContent = rows.length + " 条 / 共 " + data.rows.length + " 条";
        tb.innerHTML = "";
        rows.forEach(function (r) {
          const tr = U.el("tr");
          tr.innerHTML = cols.map(function (c, i) {
            const html = cell(c.n, r[c.i]);
            return i === 0 ? html.replace("<td>", "<td><b>").replace("</td>", "</b></td>") : html;
          }).join("");
          tb.appendChild(tr);
        });
        if (!rows.length) tb.innerHTML = '<tr><td colspan="' + cols.length + '"><div class="empty">没有匹配记录</div></td></tr>';
      }
    }
    redraw();
  }

  root.SZTeam = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);

