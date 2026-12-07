/* 队伍与事务：把台账里"记录类"的表按分页展示，只读。
   表格会先过滤掉表单元数据（提交时间/答题时间/填写ID/数据源 之类），
   再按"事的等级"或时间排序，并把等级做成颜色标签。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  /* 检查 / 谈心 / 学习 / 事件复盘 已合并到“事件追踪”；
     重点人员关注已独立到“人员 → 重点人员关注”。这里只留队伍事务，
     避免同一批记录在两个人页面各显示一遍。 */
  const FOCUS = ["重点人员管控", "关注级别 · 关注类别 · 来源标记 · 管控措施"];
  const TABS = [
    ["分部整改帮扶记录", "整改期限 · 是否关闭"],
    ["分部工作任务", "责任人 · 截止 · 状态"]
  ];

  // 表单/系统字段：对业务没有意义，直接不显示
  const HIDE = /^(提交时间|填写时间|答题时间.*|提交人|填写人|答题人|填写ID|填写人ID|序号|数据源|来源链接|创建时间|更新时间|最后更新|修改时间|记录ID|表单.*|ID)$/;

  const S = { tab: "重点人员管控", q: "", cat: "all" };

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

  /* 基地审班标记：来自导入的飞行任务表（★/③/55/Ⅲ）。
     只做“来源区分”，不改变分部台账本身的关注类别。 */
  function auditIndex() {
    const idx = { id: new Map(), name: new Map() };
    let A = null;
    try { A = root.SZAuditData && root.SZAuditData.load && root.SZAuditData.load(); } catch (e) { A = null; }
    if (!A) return idx;
    const days = (A.days && A.days.length) ? A.days : [{ flights: A.flights || [] }];
    if (!days.length) return idx;
    function put(map, key, marks, cat) {
      if (!key) return;
      let e = map.get(key);
      if (!e) { e = { marks: [], cats: [] }; map.set(key, e); }
      marks.forEach(function (m) { if (e.marks.indexOf(m) < 0) e.marks.push(m); });
      if (cat && e.cats.indexOf(cat) < 0) e.cats.push(cat);
    }
    days.forEach(function (day) {
      (day.flights || []).forEach(function (f) {
        (f.crew || []).forEach(function (c) {
          const marks = [];
          if (c.star) marks.push("★");
          if (c.is3) marks.push("③");
          if (c.is55) marks.push("55");
          if (c.cat3) marks.push("Ⅲ");
          if (c.i4) marks.push("I4");
          const cat = c.zk && c.zk.cat ? c.zk.cat : "";
          if (!marks.length && !cat) return;
          put(idx.id, c.id, marks, cat);
          put(idx.name, c.name, marks, cat);
        });
      });
    });
    return idx;
  }

  function render(main, ctx) { return renderView(main, ctx, false); }
  function renderFocus(main, ctx) { return renderView(main, ctx, true); }

  function renderView(main, ctx, focusOnly) {
    const D = ctx.D;
    const raw = D.raw || {};
    const AUD = auditIndex();
    /* 普通用户看不到“具体原因/管控措施”两列（机密名单的推断信息也只给管理员）。 */
    const SS = root.SZSession;
    const admin = !SS || (SS.isAdmin && SS.isAdmin());
    const T = focusOnly ? [FOCUS] : TABS;
    const have = T.filter(function (t) { return raw[t[0]] && raw[t[0]].rows.length; });

    if (!have.length) {
      const c = U.el("div", "card");
      const b = U.el("div", "body");
      b.innerHTML = focusOnly
        ? '<div class="empty">当前数据无重点人员记录。<br>请先导入整份台账工作簿。</div>'
        : '<div class="empty">当前数据无整改帮扶或工作任务记录。<br>请先导入整份台账工作簿。</div>';
      c.appendChild(b);
      main.appendChild(c);
      return;
    }
    const tip = U.el("div", "note");
    tip.style.cssText = "margin:0 0 12px;padding:9px 12px;background:var(--navy-50);border:1px solid var(--navy-100);border-radius:9px;color:var(--ink2)";
    tip.innerHTML = focusOnly
      ? '检查与谈心记录见 <a href="#/events">事件记录</a>。'
      : '检查、谈心与学习记录见 <a href="#/events">事件记录</a>。';
    main.appendChild(tip);
    if (focusOnly) {
      S.tab = FOCUS[0];
      S.cat = "all";
      S.q = "";
    } else {
      S.cat = "all";
      if (!T.some(function (t) { return t[0] === S.tab; })) S.tab = have[0][0];
    }
    if (!raw[S.tab]) S.tab = have[0][0];

    function catVal(row, catCol) {
      if (!catCol) return "未分类";
      return String(row[catCol.i] === null || row[catCol.i] === undefined ? "" : row[catCol.i]).trim() || "未分类";
    }
    /* 关注类别用固定颜色胶囊区分，颜色只表达类别，不表达风险高低。 */
    function catCls(cat) {
      const c = String(cat || "");
      if (c.indexOf("作风") >= 0) return "amber";
      if (c.indexOf("技术") >= 0) return "navy";
      if (c.indexOf("综治") >= 0) return "purple";
      if (c.indexOf("安全") >= 0) return "red";
      if (c.indexOf("三关") >= 0) return "green";
      if (c.indexOf("健康") >= 0) return "teal";
      return "gray";
    }
    function auditFor(row, cols) {
      const idCol = cols.filter(function (c) { return c.n === "员工号"; })[0];
      const nameCol = cols.filter(function (c) { return c.n === "姓名"; })[0];
      const id = idCol ? String(row[idCol.i] || "").trim() : "";
      const name = nameCol ? String(row[nameCol.i] || "").trim() : "";
      return (id && AUD.id.get(id)) || (name && AUD.name.get(name)) || null;
    }

    const kpis = U.el("div", "grid kpis");
    have.forEach(function (t) {
      const t0 = t[0], n = raw[t0].rows.length;
      kpis.appendChild(U.kpi({
        label: t0, value: n, sub: t[1],
        level: S.tab === t0 ? "" : "",
        onClick: function () { S.tab = t0; S.q = ""; S.cat = "all"; redraw(); }
      }));
    });
    main.appendChild(kpis);

    const wrap = U.el("div");
    main.appendChild(wrap);

    function redraw() {
      wrap.innerHTML = "";
      const data = raw[S.tab];
      if (!data) return;

      // 列：过滤表单元数据；普通用户再去掉原因/措施两列
      const colsAll = data.cols.map(function (c, i) { return { n: String(c || "").trim(), i: i }; })
        .filter(function (c) { return c.n && !HIDE.test(c.n); });
      const cols = admin ? colsAll : colsAll.filter(function (c) { return c.n !== "具体原因" && c.n !== "管控措施"; });
      const catCol = colsAll.filter(function (c) { return c.n.indexOf("关注类别") >= 0; })[0];

      const bar = U.el("div", "filters");
      const q = U.el("input");
      q.type = "search";
      q.placeholder = "搜索姓名或关键词";
      q.value = S.q;
      q.oninput = function () { S.q = q.value.trim(); paint(); };
      bar.appendChild(q);
      bar.appendChild(U.el("span", "sp"));
      const cnt = U.el("span", "cnt", "");
      bar.appendChild(cnt);
      wrap.appendChild(bar);

      if (S.tab === FOCUS[0]) {
        const fs = focusSummary();
        if (fs) wrap.appendChild(fs);
        else if (data.rows.length) {
          const hint = U.el("div", "note", "当前快照的「重点人员管控」表没有「关注类别」列，分类无法显示。请在工作簿补上该列后重新推送整份快照；本地导入不受影响。");
          wrap.appendChild(hint);
        }
      }

      const card = U.el("div", "card");
      const box = U.el("div", "tblwrap");
      const tbl = U.el("table", focusOnly ? "tbl sticky focus" : "tbl sticky team");
      const tb = U.el("tbody");
      box.appendChild(tbl);
      card.appendChild(box);
      wrap.appendChild(card);

      /* 重点人员用“人员 / 类别 / 级别 / 时间 / 原因 / 措施”六列，
         长文本限行并保留 title，避免十列等宽把日期和正文挤成碎片。 */
      const colOf = function (kw) { return cols.filter(function (c) { return c.n.indexOf(kw) >= 0; })[0]; };
      const FC = {
        name: colOf("姓名"), emp: colOf("员工号"), grade: colOf("技术等级"),
        cat: catCol, lv: colOf("关注级别"), from: colOf("进入时间"), exit: colOf("最早退出时间"),
        fit: colOf("符合情形"), why: colOf("具体原因"), act: colOf("管控措施")
      };
      function fv(c, r) { return c ? fmtCell(c.n, r[c.i]) : ""; }
      function fdate(c, r) { const s = fv(c, r); return s ? '<span class="fdate">' + U.esc(s) + "</span>" : '<span class="mini gray">—</span>'; }
      function steps(s) {
        const t = String(s === null || s === undefined ? "" : s).trim();
        if (!t) return '<span class="mini gray">—</span>';
        const parts = t.split(/\s*(?=\d+[.、]\s*)/).filter(Boolean);
        if (parts.length > 1) return parts.map(function (p) { return '<span class="fstep">' + U.esc(p) + "</span>"; }).join("");
        return U.esc(t);
      }
      function fRow(r) {
        const cat = catVal(r, catCol);
        const a = auditFor(r, cols);
        let catHtml = '<div class="fcat"><span class="chip ' + catCls(cat) + '">' + U.esc(cat) + "</span>" +
          '<span class="chip line" title="来源：重点人员管控表（分部维护）">分部内</span>';
        if (a) {
          const mk = a.marks.length ? " " + U.esc(a.marks.join(" ")) : "";
          catHtml += '<span class="chip amber" title="来源：基地审班飞行任务表' + (a.marks.length ? " · " + U.esc(a.marks.join(" ")) : "") + '">基地审班' + mk + "</span>";
          if (a.cats.length && a.cats.indexOf(cat) < 0) {
            catHtml += '<span class="chip red" title="基地审班关注类别与分部台账不同">审班：' + U.esc(a.cats.join("/")) + "</span>";
          }
        }
        catHtml += "</div>";

        const lv = fv(FC.lv, r);
        const fit = fv(FC.fit, r);
        const why = fv(FC.why, r);
        const whyOk = why && why !== "—" && why !== "-" && why !== "0";
        const reason = fit || whyOk
          ? '<div class="fclamp" title="' + U.esc([fit, whyOk ? "具体原因：" + why : ""].filter(Boolean).join("\n")) + '">' +
            (fit ? '<b>' + U.esc(fit) + "</b>" : "") + (whyOk ? '<span class="fwhy">' + U.esc(why) + "</span>" : "") + "</div>"
          : '<span class="mini gray">—</span>';

        return '<tr data-id="' + U.esc(fv(FC.emp, r)) + '">' +
          '<td><div class="fp"><b>' + U.esc(fv(FC.name, r) || "—") + "</b><span>" +
          U.esc([fv(FC.grade, r), fv(FC.emp, r)].filter(Boolean).join(" · ")) + "</span></div></td>" +
          "<td>" + catHtml + "</td>" +
          '<td><span class="chip ' + levelCls(lv) + '">' + U.esc(lv || "未定级") + "</span></td>" +
          '<td><div class="ftime"><span><i>进入</i>' + fdate(FC.from, r) + "</span>" +
          "<span><i>退出</i>" + fdate(FC.exit, r) + "</span></div></td>" +
          (admin ? "<td>" + reason + "</td>" +
            '<td><div class="fclamp acts">' + steps(fv(FC.act, r)) + "</div></td>" : "") +
          "</tr>";
      }
      if (focusOnly) {
        tbl.innerHTML = admin
          ? "<thead><tr><th>人员</th><th>关注类别</th><th>级别</th><th>时间</th><th>关注原因</th><th>管控措施</th></tr></thead>"
          : "<thead><tr><th>人员</th><th>关注类别</th><th>级别</th><th>时间</th></tr></thead>";
      } else {
        tbl.innerHTML = "<thead><tr>" + cols.map(function (c) { return "<th>" + U.esc(c.n) + "</th>"; }).join("") + "</tr></thead>";
      }
      tbl.appendChild(tb);
      paint();

      function cell(col, v, row) {
        const s = fmtCell(col, v);
        if (col.indexOf("关注级别") >= 0) return '<td><span class="chip ' + levelCls(s) + '">' + U.esc(s || "未定级") + "</span></td>";
        if (!s) return "<td>—</td>";
        if (col === "是否关闭") {
          const done = /是|已|true|关闭/.test(s);
          return '<td><span class="chip ' + (done ? "green" : "red") + '">' + U.esc(s) + "</span></td>";
        }
        if (col.indexOf("关注类别") >= 0) {
          const cat = s || "未分类";
          const a = auditFor(row, cols);
          let h = '<td><span class="chip ' + catCls(cat) + '">' + U.esc(cat) + "</span>" +
            '<span class="chip line" title="来源：重点人员管控表（分部维护）">分部内</span>';
          if (a) {
            const mk = a.marks.length ? " " + U.esc(a.marks.join(" ")) : "";
            h += '<span class="chip amber" title="来源：基地审班飞行任务表' + (a.marks.length ? " · " + U.esc(a.marks.join(" ")) : "") + '">基地审班' + mk + "</span>";
            if (a.cats.length && a.cats.indexOf(cat) < 0) {
              h += '<span class="chip red" title="基地审班关注类别与分部台账不同">审班：' + U.esc(a.cats.join("/")) + "</span>";
            }
          }
          return h + "</td>";
        }
        if (col === "状态") return '<td><span class="chip gray">' + U.esc(s) + "</span></td>";
        return "<td>" + U.esc(s) + "</td>";
      }

      function focusSummary() {
        if (!catCol) return null;
        const counts = {};
        let auditN = 0, diffN = 0;
        data.rows.forEach(function (r) {
          const c = catVal(r, catCol);
          counts[c] = (counts[c] || 0) + 1;
          const a = auditFor(r, cols);
          if (a) {
            auditN++;
            if (a.cats.length && a.cats.indexOf(c) < 0) diffN++;
          }
        });
        const list = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
        let html = '<div class="focus-cats"><b>重点关注类别</b>' +
          '<button class="chip ' + (S.cat === "all" ? "navy on" : "line") + '" data-cat="all">全部 <b>' + data.rows.length + "</b></button>";
        list.forEach(function (c) {
          html += '<button class="chip ' + catCls(c) + (S.cat === c ? " on" : "") + '" data-cat="' + U.esc(c) + '">' +
            U.esc(c) + " <b>" + counts[c] + "</b></button>";
        });
        html += '<span class="sep"></span><b>标记来源</b>' +
          '<span class="chip line" title="来源：重点人员管控表（分部维护）">分部内标记 ' + data.rows.length + "</span>";
        if (auditN) {
          html += '<span class="chip amber" title="来源：导入的基地审班飞行任务表（★/③/55/Ⅲ）">基地审班标记 ' + auditN + "</span>";
        } else {
          html += '<span class="chip gray" title="尚未导入基地审班飞行任务表">基地审班标记 0 · 未导入</span>';
        }
        if (diffN) html += '<span class="chip red" title="基地审班关注类别与分部台账不同">类别不一致 ' + diffN + "</span>";
        html += '<span class="mini gray">分部内=重点人员管控表；基地审班=飞行任务表</span></div>';
        const box = U.el("div");
        box.innerHTML = html;
        box.querySelectorAll("[data-cat]").forEach(function (b) {
          b.onclick = function () { S.cat = b.getAttribute("data-cat"); redraw(); };
        });
        return box;
      }

      function paint() {
        let rows = data.rows.filter(function (r) {
          if (S.cat !== "all" && catVal(r, catCol) !== S.cat) return false;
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

        cnt.textContent = rows.length + " / " + data.rows.length + " 条";
        tb.innerHTML = "";
        if (focusOnly) {
          tb.innerHTML = rows.map(fRow).join("") || '<tr><td colspan="' + (admin ? 6 : 4) + '"><div class="empty">无匹配记录</div></td></tr>';
          return;
        }
        rows.forEach(function (r) {
          const tr = U.el("tr");
          tr.innerHTML = cols.map(function (c, i) {
            const html = cell(c.n, r[c.i], r);
            return i === 0 ? html.replace("<td>", "<td><b>").replace("</td>", "</b></td>") : html;
          }).join("");
          tb.appendChild(tr);
        });
        if (!rows.length) tb.innerHTML = '<tr><td colspan="' + cols.length + '"><div class="empty">无匹配记录</div></td></tr>';
      }
    }
    redraw();
  }

  root.SZTeam = { render: render };
  root.SZFocus = { render: renderFocus };
})(typeof globalThis !== "undefined" ? globalThis : this);
