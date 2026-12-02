/* 队伍与事务：把台账里"记录类"的表按分页展示，只读。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const TABS = [
    ["重点人员管控", "关注级别 · 管控措施"],
    ["检查计划", "检查组 · 形式 · 发现问题"],
    ["谈心谈话记录", "对象 · 时间 · 内容"],
    ["学习记录", "主题 · 时间 · 学时"],
    ["健康信息收集_月度", "身高体重 · BMI"],
    ["分部整改帮扶记录", "整改期限 · 是否关闭"],
    ["事件复盘", "经过 · 原因 · 措施"],
    ["分部工作任务", "责任人 · 截止 · 状态"]
  ];
  const S = { tab: "重点人员管控", q: "" };

  // 台账里日期列常混着 Excel 序列号与 0/720 这类公式残值，展示前统一成可读文本
  function fmtCell(col, v) {
    const s = String(v === null || v === undefined ? "" : v).trim();
    if (!s) return "";
    const isDate = /时间|日期|期限|退出/.test(col);
    if (!isDate) return s;
    if (/^\d{5}(\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (n > 20000 && n < 60000) {
        const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
        return d.toISOString().slice(0, 10);
      }
    }
    if (/^\d{1,4}$/.test(s) && Number(s) < 1000) return "—";
    return s;
  }

  function render(main, ctx) {
    const D = ctx.D;
    const raw = D.raw || {};
    const have = TABS.filter(function (t) { return raw[t[0]] && raw[t[0]].rows.length; });

    if (!have.length) {
      const c = U.el("div", "card");
      const b = U.el("div", "body");
      b.innerHTML = '<div class="empty">队伍与事务的数据随整份工作簿一起导入。<br>当前数据里没有这些记录，请在「数据与规则 → 整份工作簿导入」重新导入一次。</div>';
      c.appendChild(b);
      main.appendChild(c);
      return;
    }
    if (!raw[S.tab]) S.tab = have[0][0];

    const kpis = U.el("div", "grid kpis");
    have.forEach(function (t) {
      const t0 = t[0], n = raw[t0].rows.length;
      kpis.appendChild(U.kpi({
        label: t0, value: n,
        level: S.tab === t0 ? "" : "",
        sub: t[1],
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
      const tbl = U.el("table", "tbl sticky");
      tbl.innerHTML = "<thead><tr>" + data.cols.map(function (c) { return "<th>" + U.esc(c) + "</th>"; }).join("") + "</tr></thead>";
      const tb = U.el("tbody");
      tbl.appendChild(tb);
      box.appendChild(tbl);
      card.appendChild(box);
      wrap.appendChild(card);
      paint();

      function paint() {
        const rows = data.rows.filter(function (r) {
          if (!S.q) return true;
          return r.join(" ").toLowerCase().indexOf(S.q.toLowerCase()) >= 0;
        });
        cnt.textContent = rows.length + " 条 / 共 " + data.rows.length + " 条";
        tb.innerHTML = "";
        rows.forEach(function (r) {
          const tr = U.el("tr");
          tr.innerHTML = r.map(function (v, i) {
            const s = fmtCell(data.cols[i] || "", v);
            return i === 0 ? "<td><b>" + U.esc(s) + "</b></td>" : "<td>" + U.esc(s) + "</td>";
          }).join("");
          tb.appendChild(tr);
        });
        if (!rows.length) tb.innerHTML = '<tr><td colspan="' + data.cols.length + '"><div class="empty">没有匹配记录</div></td></tr>';
      }
    }
    redraw();
  }

  root.SZTeam = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);


