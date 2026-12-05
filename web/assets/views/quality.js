/* 数据质量与规则覆盖：把“规则为什么没响”和“事件为什么挂不上人”摊开。
   只读页面，不修数据；每一行都指出缺哪张表、哪一列，避免把“沉默”误读成“正常”。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  let tab = "rules";
  const F = { status: "all", q: "" };

  const ST = {
    fired: { t: "已命中", cls: "red" },
    clear: { t: "已判定，无到期", cls: "green" },
    blocked: { t: "缺数据，无法判定", cls: "gray" },
    na: { t: "不适用", cls: "navy" }
  };

  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  function render(wrap, ctx) {
    /* 页内切换 tab 会再次调用 render：只清空自己的容器，保留 app2 塞进来的打印页眉 */
    let host = wrap.__qhost;
    if (!host) { host = U.el("div"); wrap.appendChild(host); wrap.__qhost = host; host.__qhost = host; }
    host.innerHTML = "";
    wrap = host;

    const D = ctx.D;
    const people = D.people || [];
    const alerts = ctx.alerts || D.alertsAll || [];
    const cov = (root.SZRules && root.SZRules.coverage) ? root.SZRules.coverage(D, alerts) : [];
    const joins = D.joins || [];
    const cnt = {};
    cov.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });

    const kpis = U.el("div", "grid kpis five");
    kpis.appendChild(U.kpi({ label: "规则总数", value: cov.length || 40, sub: "可执行规则，不含条款目录" }));
    kpis.appendChild(U.kpi({ label: "已命中", value: cnt.fired || 0, level: cnt.fired ? "red" : "", sub: "当前触发预警" }));
    kpis.appendChild(U.kpi({ label: "已判定无到期", value: cnt.clear || 0, level: "green", sub: "有数据，当前无到期" }));
    kpis.appendChild(U.kpi({ label: "缺数据无法判", value: cnt.blocked || 0, level: cnt.blocked ? "gray" : "", sub: "字段缺失，无法判定" }));
    kpis.appendChild(U.kpi({ label: "不适用", value: cnt.na || 0, sub: "本阶段无人员" }));
    wrap.appendChild(kpis);

    const bar = U.el("div", "filters tabsbar");
    [["rules", "规则覆盖"], ["reqs", "要求审计"], ["fields", "字段字典"], ["joins", "事件可归属"], ["cred", "资质覆盖"]].forEach(function (x) {
      const b = U.el("button", "btn" + (tab === x[0] ? " pri" : " ghost"), x[1]);
      b.onclick = function () { tab = x[0]; render(wrap, ctx); };
      bar.appendChild(b);
    });
    wrap.appendChild(bar);

    if (tab === "rules") rulesCard(wrap, cov, D, alerts);
    else if (tab === "reqs") reqsCard(wrap);
    else if (tab === "fields") fieldsCard(wrap, D);
    else if (tab === "joins") joinsCard(wrap, joins);
    else credCard(wrap, people);
  }

  /* 生命周期要求 → 规则审计：每条要求必须落到一条可执行规则，或明确标“手工核对”。 */
  function reqsCard(wrap) {
    const C = root.SZCycle, R = root.SZRules;
    const reqs = (C && C.REQS) || [];
    const byId = (R && R.RULES_BY_ID) || {};
    const rows = reqs.map(function (r) {
      const rid = C.ruleOf(r);
      const rule = rid ? byId[rid] : null;
      return {
        r: r, rid: rid, rule: rule,
        status: rid ? (rule ? "rule" : "missing") : (r.manual ? "manual" : "gap")
      };
    });
    const cnt = { rule: 0, manual: 0, missing: 0, gap: 0 };
    rows.forEach(function (x) { cnt[x.status]++; });

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "要求总数", value: reqs.length, sub: "生命周期与全局要求" }));
    kpis.appendChild(U.kpi({ label: "已接规则", value: cnt.rule, level: "green", sub: "可自动判定到期或缺口" }));
    kpis.appendChild(U.kpi({ label: "手工核对", value: cnt.manual, level: "", sub: "需训练或检查记录确认" }));
    kpis.appendChild(U.kpi({ label: "缺规则", value: cnt.gap, level: cnt.gap ? "red" : "green", sub: "无判定规则" }));
    wrap.appendChild(kpis);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "生命周期要求审计"));
    card.appendChild(hd);

    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>阶段</th><th>类别</th><th>要求</th><th>阈值 / 周期</th><th>依据</th><th>规则</th><th>状态</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    const ST = {
      rule: ["已接规则", "green"],
      manual: ["手工核对", "navy"],
      missing: ["规则缺失", "red"],
      gap: ["缺规则", "red"]
    };
    const stages = (C && C.STAGES) || [];
    const smap = {};
    stages.forEach(function (s) { smap[s.key] = s; });
    rows.forEach(function (x) {
      const st = ST[x.status];
      const stage = x.r.stage === "*" ? "全员" : ((smap[x.r.stage] && smap[x.r.stage].label) || x.r.stage);
      const mm = (root.SZClauseUtil && root.SZClauseUtil.manualOf) ? root.SZClauseUtil.manualOf(x.r.clause, x.r.label) : { kind: "none" };
      const basis = (mm.kind === "text" ? U.esc(mm.clause) : "本手册未规定") +
        (x.r.train && root.SZTrainingUtil && root.SZTrainingUtil.trainingOf &&
          root.SZTrainingUtil.trainingOf(x.r.train).kind === "text"
          ? " · 训练大纲 " + U.esc(x.r.train) : "");
      tb.insertAdjacentHTML("beforeend",
        "<tr><td><b>" + U.esc(stage) + "</b></td><td>" + U.esc(x.r.cat) + "</td><td>" + U.esc(x.r.label) + "</td>" +
        "<td class=\"mini\">" + U.esc(x.r.value || "") + "</td><td class=\"mini gray\">" + basis + "</td>" +
        "<td class=\"mini\">" + U.esc(x.rid || "—") + "</td>" +
        '<td><span class="tag ' + st[1] + '">' + st[0] + "</span></td></tr>");
    });
    card.appendChild(tbl);
    wrap.appendChild(card);
    if (U.adaptTables) U.adaptTables(card);
  }

  function rulesCard(wrap, cov, D, alerts) {
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "规则覆盖"));
    if (!cov.length) hd.appendChild(U.el("span", "hint", "当前数据不含规则覆盖结果，请重新导入整份工作簿。"));
    card.appendChild(hd);

    const f = U.el("div", "filters");
    const sel = U.el("select");
    sel.innerHTML = '<option value="all">全部状态</option><option value="fired">已命中</option><option value="clear">已判定</option><option value="blocked">缺数据</option><option value="na">不适用</option>';
    sel.value = F.status; sel.onchange = function () { F.status = sel.value; paint(); };
    f.appendChild(sel);
    const q = U.el("input"); q.placeholder = "规则 ID / 条款 / 主题"; q.value = F.q;
    q.oninput = function () { F.q = q.value.trim(); paint(); };
    f.appendChild(q);
    const c = U.el("span", "cnt", ""); f.appendChild(c);
    card.appendChild(f);

    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>规则</th><th>条款</th><th>主题</th><th>状态</th><th>命中</th><th>数据依赖 / 原因</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    box.appendChild(tbl); card.appendChild(box);
    wrap.appendChild(card);

    function paint() {
      const rows = (cov || []).filter(function (r) {
        if (F.status !== "all" && r.status !== F.status) return false;
        if (F.q && ((r.id || "") + " " + (r.clause || "") + " " + (r.topic || "")).indexOf(F.q) < 0) return false;
        return true;
      });
      c.textContent = rows.length === (cov.length || 0) ? "" : rows.length + " / " + (cov.length || 0);
      tb.innerHTML = rows.map(function (r) {
        const st = ST[r.status] || ST.na;
        return "<tr><td><b>" + U.esc(r.id) + "</b></td><td>" + U.clauseTag(r.clause) + "</td><td>" + U.esc(r.topic || "") + "</td>" +
          '<td><span class="tag ' + st.cls + '">' + st.t + "</span></td><td>" + (r.hits || 0) + "</td>" +
          "<td>" + U.esc(r.reason || r.needs || "—") + "</td></tr>";
      }).join("");
      if (!rows.length) tb.innerHTML = '<tr><td colspan="6"><div class="empty">无匹配规则。</div></td></tr>';
      if (U.adaptTables) U.adaptTables(card);
    }
    paint();
  }

  /* 字段字典：48 张表的字段、类型、必填；当前快照已接入的表给出真实填充率。
     目的不是“再列一次表”，而是让补数据的人知道：缺哪张表、哪一列、现在多少行有值。 */
  function fieldsCard(wrap, D) {
    const S = root.SZSchema || { tables: [] };
    const tables = S.tables || [];
    const live = D.raw || {};
    const prof = D.profile || {};
    const FQ = { q: "" };

    let totalFields = 0, requiredFields = 0, liveTables = 0, liveFields = 0;
    tables.forEach(function (t) {
      totalFields += (t.fields || []).length;
      requiredFields += (t.required || []).length;
      if (prof[t.name] || live[t.name]) liveTables++;
    });
    Object.keys(prof).forEach(function (k) { liveFields += (prof[k].fields || []).length; });
    if (!liveFields) Object.keys(live).forEach(function (k) { liveFields += (live[k].cols || []).length; });

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "表总数", value: tables.length, sub: "数据表结构定义" }));
    kpis.appendChild(U.kpi({ label: "字段总数", value: totalFields, sub: "含系统与表单字段" }));
    kpis.appendChild(U.kpi({ label: "必填字段", value: requiredFields, level: requiredFields ? "" : "gray", sub: "导入时校验" }));
    kpis.appendChild(U.kpi({ label: "当前接入", value: liveTables, level: liveTables ? "green" : "gray", sub: liveFields + " 列可计算填充率" }));
    wrap.appendChild(kpis);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "字段字典与填充率"));
    card.appendChild(hd);

    const f = U.el("div", "filters");
    const inp = U.el("input");
    inp.type = "search";
    inp.placeholder = "表名、字段名或别名，如：体检、资质、英语";
    inp.style.minWidth = "280px";
    inp.oninput = function () { FQ.q = inp.value.trim(); paint(); };
    f.appendChild(inp);
    const tip = U.el("span", "hint", tables.length + " 张表 · " + totalFields + " 个字段");
    f.appendChild(tip);
    card.appendChild(f);

    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>表</th><th>字段</th><th>类型</th><th>必填</th><th>当前快照</th><th>填充率</th><th>说明</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    card.appendChild(tbl);

    const TYPE = { text: "文本", num: "数字", date: "日期", datetime: "日期时间", file: "附件" };
    function paint() {
      tb.innerHTML = "";
      const q = FQ.q.toLowerCase();
      let shown = 0;
      tables.forEach(function (t) {
        const pr = prof[t.name];
        const raw = live[t.name];
        const rows = raw && Array.isArray(raw.rows) ? raw.rows : [];
        const cols = raw && Array.isArray(raw.cols) ? raw.cols : [];
        (t.fields || []).forEach(function (fd) {
          const alias = (t.aliases || []).join(" / ");
          const hay = (t.name + " " + fd.name + " " + alias + " " + (t.required || []).join(" ")).toLowerCase();
          if (q && hay.indexOf(q) < 0) return;
          shown++;
          let fill = "—", fillCls = "gray", liveTxt = "未接入", srcTxt = "导入后显示填充率";
          if (pr) {
            const body = pr.rows || 0;
            const pf = (pr.fields || []).filter(function (x) { return x.name === fd.name; })[0];
            liveTxt = body + " 行";
            srcTxt = "当前快照";
            if (body && pf) {
              const p = Math.round(pf.filled / body * 100);
              fill = p + "%（" + pf.filled + "/" + body + "）";
              fillCls = p >= 80 ? "green" : p >= 30 ? "amber" : "red";
            } else if (body) {
              fill = "字段未匹配";
            }
          } else if (raw) {
            const ci = cols.indexOf(fd.name);
            liveTxt = rows.length + " 行";
            srcTxt = "当前快照";
            if (ci >= 0 && rows.length) {
              let n = 0;
              rows.forEach(function (r) {
                const v = r[ci];
                if (v !== undefined && v !== null && String(v).trim() !== "") n++;
              });
              const p = Math.round(n / rows.length * 100);
              fill = p + "%（" + n + "/" + rows.length + "）";
              fillCls = p >= 80 ? "green" : p >= 30 ? "amber" : "red";
            } else {
              fill = "字段未匹配";
            }
          }
          const req = (t.required || []).indexOf(fd.name) >= 0;
          tb.insertAdjacentHTML("beforeend",
            "<tr><td><b>" + U.esc(t.name) + "</b>" + (t.aliases && t.aliases.length ? '<div class="mini gray">别名：' + U.esc(t.aliases.join(" / ")) + "</div>" : "") + "</td>" +
            "<td>" + U.esc(fd.name) + "</td><td class=\"mini\">" + U.esc(TYPE[fd.type] || fd.type || "") + "</td>" +
            "<td>" + (req ? '<span class="tag red">必填</span>' : '<span class="tag gray">—</span>') + "</td>" +
            "<td class=\"mini\">" + U.esc(liveTxt) + "</td>" +
            '<td><span class="tag ' + fillCls + '">' + U.esc(fill) + "</span></td>" +
            "<td class=\"mini gray\">" + U.esc(srcTxt) + "</td></tr>");
        });
      });
      tip.textContent = shown + " / " + totalFields + " 个字段 · " + tables.length + " 张表";
      if (!shown) tb.innerHTML = '<tr><td colspan="7" class="empty">无匹配字段</td></tr>';
      if (U.adaptTables) U.adaptTables(card);
    }
    paint();
    wrap.appendChild(card);
  }

  function joinsCard(wrap, joins) {
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "事件可归属率"));
    hd.appendChild(U.el("span", "hint", "员工号优先，其次姓名；同名不计入"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>表</th><th>字段</th><th>行数</th><th>已归属</th><th>人数</th><th>可归属率</th><th>歧义 / 未匹配</th><th>样例</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    (joins || []).forEach(function (j) {
      const rate = pct(j.matched, j.rows);
      const cls = rate >= 90 ? "green" : rate >= 60 ? "amber" : "red";
      tb.insertAdjacentHTML("beforeend", "<tr><td><b>" + U.esc(j.table) + "</b></td><td>" + U.esc(j.column || "—") + "</td><td>" + j.rows + "</td><td>" + j.matched + "</td><td>" + (j.people || 0) + "</td>" +
        '<td><span class="tag ' + cls + '">' + rate + "%</span></td><td>" + (j.ambiguous || 0) + " / " + (j.unmatched || 0) + "</td><td class=\"mini gray\">" + U.esc((j.samples || []).join("；")) + "</td></tr>");
    });
    if (!joins || !joins.length) tb.innerHTML = '<tr><td colspan="8"><div class="empty">当前数据无归属统计，请重新导入整份工作簿。</div></td></tr>';
    box.appendChild(tbl); card.appendChild(box);
    wrap.appendChild(card);

    const note = U.el("div", "note");
    note.innerHTML = "匹配口径：员工号优先，其次姓名；<b>同名</b>只计为歧义，不归属个人。";
    wrap.appendChild(note);
  }

  function credCard(wrap, people) {
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "资质覆盖"));
    hd.appendChild(U.el("span", "hint", "按资质类别统计到期证据"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>资质</th><th>有证据</th><th>缺失</th><th>覆盖率</th><th>来源</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    const map = {};
    people.forEach(function (p) {
      (p.cred || []).forEach(function (c) {
        if (!map[c.k]) map[c.k] = { label: c.label, has: 0, miss: 0, source: c.source || "" };
        if (c.state === "missing") map[c.k].miss++; else map[c.k].has++;
      });
    });
    Object.keys(map).forEach(function (k) {
      const x = map[k];
      const cov = pct(x.has, x.has + x.miss);
      const cls = cov === 0 ? "gray" : cov < 50 ? "amber" : "green";
      tb.insertAdjacentHTML("beforeend", "<tr><td><b>" + U.esc(x.label) + "</b></td><td>" + x.has + "</td><td>" + x.miss + "</td>" +
        '<td><span class="tag ' + cls + '">' + cov + "%</span></td><td class=\"mini gray\">" + U.esc(x.source) + "</td></tr>");
    });
    if (!Object.keys(map).length) tb.innerHTML = '<tr><td colspan="5"><div class="empty">当前数据无资质记录。</div></td></tr>';
    box.appendChild(tbl); card.appendChild(box);
    wrap.appendChild(card);
  }

  root.SZQuality = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
