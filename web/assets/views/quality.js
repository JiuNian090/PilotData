/* 数据质量与规则覆盖：把“规则为什么没响”和“事件为什么挂不上人”摊开。
   只读页面，不修数据；每一行都指出缺哪张表、哪一列，避免把“沉默”误读成“正常”。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  let tab = "rules";
  const F = { status: "all", q: "" };

  const ST = {
    fired: { t: "已命中", cls: "red" },
    clear: { t: "已判定 · 当前无到期", cls: "green" },
    blocked: { t: "缺数据 · 无法判", cls: "gray" },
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

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "规则总数", value: cov.length || 40, sub: "可执行规则（不含条款目录）" }));
    kpis.appendChild(U.kpi({ label: "已命中", value: cnt.fired || 0, level: cnt.fired ? "red" : "", sub: "当前有到期/缺口" }));
    kpis.appendChild(U.kpi({ label: "已判定无到期", value: cnt.clear || 0, level: "green", sub: "有数据、当前正常" }));
    kpis.appendChild(U.kpi({ label: "缺数据无法判", value: cnt.blocked || 0, level: cnt.blocked ? "gray" : "", sub: "沉默不等于正常" }));
    kpis.appendChild(U.kpi({ label: "不适用", value: cnt.na || 0, sub: "无该阶段人员" }));
    wrap.appendChild(kpis);

    const bar = U.el("div", "filters");
    [["rules", "规则覆盖"], ["reqs", "要求审计"], ["joins", "事件可归属"], ["cred", "资质覆盖"]].forEach(function (x) {
      const b = U.el("button", "btn" + (tab === x[0] ? " pri" : " ghost"), x[1]);
      b.onclick = function () { tab = x[0]; render(wrap, ctx); };
      bar.appendChild(b);
    });
    wrap.appendChild(bar);

    if (tab === "rules") rulesCard(wrap, cov, D, alerts);
    else if (tab === "reqs") reqsCard(wrap);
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
    kpis.appendChild(U.kpi({ label: "要求总数", value: reqs.length, sub: "生命周期 + 全局要求" }));
    kpis.appendChild(U.kpi({ label: "已接规则", value: cnt.rule, level: "green", sub: "到期/缺口可自动判" }));
    kpis.appendChild(U.kpi({ label: "手工核对", value: cnt.manual, level: "", sub: "课程完成等需训练记录" }));
    kpis.appendChild(U.kpi({ label: "缺规则", value: cnt.gap, level: cnt.gap ? "red" : "green", sub: "必须补，不能沉默" }));
    wrap.appendChild(kpis);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "生命周期要求审计"));
    hd.appendChild(U.el("span", "hint", "“已接规则”= 有可执行判定；“手工核对”= 明确由训练/检查记录人工确认；“缺规则”= 当前无人判，必须补"));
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
      tb.insertAdjacentHTML("beforeend",
        "<tr><td><b>" + U.esc(stage) + "</b></td><td>" + U.esc(x.r.cat) + "</td><td>" + U.esc(x.r.label) + "</td>" +
        "<td class=\"mini\">" + U.esc(x.r.value || "") + "</td><td class=\"mini gray\">" + U.esc(x.r.clause || "") + "</td>" +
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
    hd.appendChild(U.el("span", "hint", "“已命中”= 有人触发；“缺数据”= 规则存在但字段为空，需补表/补列"));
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
      c.textContent = "命中 " + rows.length + " / " + (cov.length || 0);
      tb.innerHTML = rows.map(function (r) {
        const st = ST[r.status] || ST.na;
        return "<tr><td><b>" + U.esc(r.id) + "</b></td><td>" + U.clauseTag(r.clause) + "</td><td>" + U.esc(r.topic || "") + "</td>" +
          '<td><span class="tag ' + st.cls + '">' + st.t + "</span></td><td>" + (r.hits || 0) + "</td>" +
          "<td>" + U.esc(r.reason || r.needs || "—") + "</td></tr>";
      }).join("");
      if (!rows.length) tb.innerHTML = '<tr><td colspan="6"><div class="empty">没有匹配的规则。</div></td></tr>';
      if (U.adaptTables) U.adaptTables(card);
    }
    paint();
    if (!cov.length) {
      card.querySelector(".hint").textContent = "当前快照是旧版 DATA（没有 coverage），重拉一次或运行 tools/test 后再看。";
    }
  }

  function joinsCard(wrap, joins) {
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "事件可归属率"));
    hd.appendChild(U.el("span", "hint", "姓名+工号连写、多姓名串、自由文本里的姓名都算命中；同名不硬挂"));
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
    if (!joins || !joins.length) tb.innerHTML = '<tr><td colspan="8"><div class="empty">当前快照没有 joins。需要新版 engine 重新计算（浏览器里重新拉一次全表即可）。</div></td></tr>';
    box.appendChild(tbl); card.appendChild(box);
    wrap.appendChild(card);

    const note = U.el("div", "note");
    note.innerHTML = "判定口径：优先员工号，其次姓名；<b>同名</b>只计入“歧义”不挂人；整串文本会按分隔符切分并扫描，避免“张三丰”命中“张三”。";
    wrap.appendChild(note);
  }

  function credCard(wrap, people) {
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "资质覆盖率"));
    hd.appendChild(U.el("span", "hint", "每一类有多少人有到期证据；0% 的那一行就是资质梳理表要补的列"));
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
    if (!Object.keys(map).length) tb.innerHTML = '<tr><td colspan="5"><div class="empty">当前快照没有资质长表。</div></td></tr>';
    box.appendChild(tbl); card.appendChild(box);
    wrap.appendChild(card);
  }

  root.SZQuality = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
