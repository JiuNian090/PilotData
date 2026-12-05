/* 全生命周期要求页（P10）
   左边流程看板，右边要求表：每个阶段要看什么、阈值多少、依据哪条、数据从哪来、当前覆盖多少。
   这一页只读 p.cred/p.exp/p.items，不重算、不写回。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const CY = root.SZCycle;
  const S = { stage: "all", cat: "all", q: "", rq: "", rk: "all", rlim: 60 };
  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }

  function coverOf(req, people) {
    if (req.cred) {
      let rec = 0, urgent = 0, miss = 0, unv = 0;
      people.forEach(function (p) {
        const c = p.credIndex && p.credIndex[req.cred];
        if (!c) { miss++; return; }
        if (c.state === "missing") miss++;
        else if (c.state === "unverified") unv++;
        else { rec++; if (c.state === "expired" || c.state === "red") urgent++; }
      });
      return { text: "已录 " + rec + " / 待核 " + unv + " / 缺 " + miss + (urgent ? " · 预警 " + urgent : ""), cls: urgent ? "amber" : (miss ? "gray" : "green") };
    }
    if (req.exp === "route180") {
      let yes = 0, no = 0, nul = 0;
      people.forEach(function (p) {
        const v = p.exp && p.exp.route180;
        if (v === true) yes++; else if (v === false) no++; else nul++;
      });
      return { text: "超 180 天 " + yes + " · 正常 " + no + " · 缺日期 " + nul, cls: yes ? "amber" : (nul ? "gray" : "green") };
    }
    if (req.exp === "monthly10h") {
      let ok = 0, bad = 0, nul = 0;
      people.forEach(function (p) {
        const v = p.exp && p.exp.monthly10hMet;
        if (v === true) ok++; else if (v === false) bad++; else nul++;
      });
      return { text: "达标 " + ok + " · 不足 " + bad + " · 缺月度 " + nul, cls: bad ? "amber" : (nul ? "gray" : "green") };
    }
    if (req.exp === "a2law") {
      const n = people.filter(function (p) { return p.a2law; }).length;
      return { text: "A2 在册 " + n + " 人（按生效日算 24 个月）", cls: "navy" };
    }
    if (req.exp === "bmi") {
      return { text: "健康表 BMI 仅参考，不作为体检结论", cls: "gray" };
    }
    if (req.item) {
      let met = 0, bad = 0, nul = 0;
      people.forEach(function (p) {
        const it = (p.items || []).find(function (x) { return String(x.name || "").indexOf(req.item) >= 0; });
        if (!it) { nul++; return; }
        if (it.met === true) met++; else if (it.met === false) bad++; else nul++;
      });
      return { text: "达标 " + met + " · 未达标 " + bad + " · 未填 " + nul, cls: bad ? "amber" : (nul ? "gray" : "green") };
    }
    return { text: "知识项（无自动判定）", cls: "gray" };
  }

  function render(wrap, ctx) {
    const D = ctx.D || {};
    const people = D.people || [];
    const params = ctx.params || (U.qs ? U.qs() : {});
    if (params.stage) S.stage = String(params.stage); else S.stage = "all";
    if (params.cat) S.cat = String(params.cat); else S.cat = "all";
    if (params.q) S.q = String(params.q); else S.q = "";

    const reqs = (CY ? CY.REQS : []);
    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "阶段", value: CY ? CY.STAGES.length : 0, sub: "学员 → 副驾驶 A1–E → 机长 Z–F → 教员" }));
    kpis.appendChild(U.kpi({ label: "要求项", value: reqs.length, sub: "资质 / 经历 / 起落 / 课程 / 年龄" }));
    kpis.appendChild(U.kpi({ label: "在册", value: people.length, sub: "按当前快照现算覆盖" }));
    kpis.appendChild(U.kpi({ label: "资质数据", value: people.filter(function (p) { return p.cred && p.cred.length; }).length, sub: "有资质长表的人数" }));
    wrap.appendChild(kpis);

    /* 流程图 */
    const flowCard = U.el("section", "card");
    const fh = U.el("header");
    fh.appendChild(U.el("h3", null, "全生命周期流程"));
    fh.appendChild(U.el("span", "hint", "点节点筛选该阶段要求 · 横向可滑动"));
    flowCard.appendChild(fh);
    const flow = U.el("div", "cycleflow");
    (CY ? CY.STAGES : []).forEach(function (s, i) {
      const n = U.el("button", "cfnode" + (S.stage === s.key ? " on" : ""), '<b>' + esc(s.short) + "</b><span>" + esc(s.label) + "</span>");
      n.title = s.label;
      n.onclick = function () { S.stage = S.stage === s.key ? "all" : s.key; location.hash = S.stage === "all" ? "#/cycle" : "#/cycle?stage=" + s.key; };
      flow.appendChild(n);
      if (i < CY.STAGES.length - 1) flow.appendChild(U.el("i", "cfarrow", "→"));
    });
    flowCard.appendChild(flow);
    wrap.appendChild(flowCard);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const st = U.el("select");
    st.innerHTML = '<option value="all">全部阶段</option>' + (CY ? CY.STAGES : []).map(function (s) {
      return '<option value="' + s.key + '">' + esc(s.label) + "</option>";
    }).join("");
    st.value = S.stage; st.onchange = function () { S.stage = st.value; paint(); };
    bar.appendChild(st);
    const ct = U.el("select");
    ct.innerHTML = '<option value="all">全部类别</option>' + (CY ? CY.CATS : []).map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + "</option>";
    }).join("");
    ct.value = S.cat; ct.onchange = function () { S.cat = ct.value; paint(); };
    bar.appendChild(ct);
    const q = U.el("input");
    q.placeholder = "要求 / 依据 / 来源"; q.value = S.q;
    q.oninput = function () { S.q = q.value.trim(); paint(); };
    bar.appendChild(q);
    if (S.stage !== "all" || S.cat !== "all" || S.q) {
      const chip = U.el("button", "fchip on", "清除筛选 ×");
      chip.onclick = function () { S.stage = "all"; S.cat = "all"; S.q = ""; location.hash = "#/cycle"; };
      bar.appendChild(chip);
    }
    bar.appendChild(U.el("span", "cnt", ""));
    wrap.appendChild(bar);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "阶段要求表"));
    hd.appendChild(U.el("span", "hint", "覆盖列按当前快照现算；缺数据就显示缺，不补零"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl cycle-tbl");
    tbl.innerHTML = '<thead><tr><th>阶段</th><th>类别</th><th>要求</th><th>阈值 / 说明</th><th>依据</th><th>数据来源</th><th>当前覆盖</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    box.appendChild(tbl); card.appendChild(box); wrap.appendChild(card);

    const ccard = U.el("section", "card");
    const ch = U.el("header");
    ch.appendChild(U.el("h3", null, "课程 / 检查节点"));
    ch.appendChild(U.el("span", "hint", "这些节点在资质表里没有独立列时，先从学习/检查记录找证据，再人工核对"));
    ccard.appendChild(ch);
    const cbox = U.el("div", "tblwrap");
    const ctbl = U.el("table", "tbl");
    ctbl.innerHTML = '<thead><tr><th>阶段</th><th>课程 / 检查</th><th>时点</th><th>证据来源</th></tr></thead><tbody></tbody>';
    const ctb = ctbl.querySelector("tbody");
    cbox.appendChild(ctbl); ccard.appendChild(cbox); wrap.appendChild(ccard);

    /* A320 训练大纲索引：训练节点参考，不冒充《飞行技术管理手册》依据 */
    const TU = root.SZTrainingUtil;
    if (TU && TU.list) {
      const tcard = U.el("section", "card");
      const th = U.el("header");
      th.appendChild(U.el("h3", null, "A320 训练大纲索引"));
      th.appendChild(U.el("span", "hint", "CSN-FLT-01-02 版本11-05 · 训练节点参考，不替代手册依据"));
      tcard.appendChild(th);
      const tw = U.el("div", "tblwrap");
      const tt = U.el("table", "tbl");
      tt.innerHTML = '<thead><tr><th>章节</th><th>训练节点</th><th>页码</th><th>原文节选</th></tr></thead><tbody></tbody>';
      const ttb = tt.querySelector("tbody");
      ttb.innerHTML = TU.list().map(function (x) {
        return "<tr><td class=\"c\">" + esc(x.key) + "</td><td><b>" + esc(x.title) + "</b></td>" +
          "<td class=\"mini\">p." + esc(x.page) + "</td><td class=\"mini\">" + esc(x.text) + "</td></tr>";
      }).join("");
      tw.appendChild(tt); tcard.appendChild(tw); wrap.appendChild(tcard);
    }

    /* 规则说明：手册规则目录（原在“数据源与刷新”页，现并入本页） */
    const cat = root.SZRuleCatalog;
    const rcard = U.el("section", "card");
    const rh = U.el("header");
    rh.appendChild(U.el("h3", null, "手册规则目录"));
    rh.appendChild(U.el("span", "hint", "267 条来自手册，41 条已能自动判定"));
    rcard.appendChild(rh);
    let paintRules = null;
    if (!cat) {
      rcard.appendChild(U.el("div", "empty", "规则目录未加载。"));
    } else {
      const rw = U.el("div");
      const rbar = U.el("div", "filters");
      rbar.style.marginBottom = "10px";
      const rq = U.el("input");
      rq.type = "search";
      rq.placeholder = "按条款号 / 主题 / 关键词筛";
      rq.value = S.rq;
      const rk = U.el("select");
      rk.innerHTML = '<option value="all">全部章节</option>' + cat.sources.map(function (s) {
        return '<option value="' + esc(s.key) + '">' + esc(s.title) + "</option>";
      }).join("");
      rk.value = S.rk;
      const rcnt = U.el("span", "cnt", "");
      const box = U.el("div", "tblwrap");
      const tbl = U.el("table", "tbl");
      tbl.innerHTML = "<thead><tr><th>条款</th><th>主题</th><th>判定条件</th><th>阈值</th><th>对象</th><th>后果</th></tr></thead>";
      const tbody = U.el("tbody");
      tbl.appendChild(tbody);
      box.appendChild(tbl);
      const more = U.el("button", "btn", "加载更多");
      rbar.appendChild(rq);
      rbar.appendChild(rk);
      rbar.appendChild(U.el("span", "sp"));
      rbar.appendChild(rcnt);
      rw.appendChild(rbar);
      rw.appendChild(box);
      rw.appendChild(more);
      rcard.appendChild(rw);

      rq.oninput = function () { S.rq = rq.value.trim(); S.rlim = 60; paintRules(); };
      rk.onchange = function () { S.rk = rk.value; S.rlim = 60; paintRules(); };
      more.onclick = function () { S.rlim += 60; paintRules(); };

      function paintRulesImpl() {
        const rows = (cat.rows || []).filter(function (r) {
          if (S.rk !== "all" && String(r[6]) !== S.rk) return false;
          if (!S.rq) return true;
          const hay = (r[0] + " " + r[1] + " " + r[2] + " " + r[3]).toLowerCase();
          return hay.indexOf(S.rq.toLowerCase()) >= 0;
        });
        rcnt.textContent = "共 " + ((cat.counts && cat.counts.total) || (cat.rows || []).length) +
          " 条 · 其中 " + ((cat.counts && cat.counts.doubt) || 0) + " 条口径待确认";
        tbody.innerHTML = rows.slice(0, S.rlim).map(function (r) {
          return '<tr><td class="c">' + esc(r[0]) + "</td><td>" + esc(r[1]) +
            (r[7] ? ' <span class="tag doubt">待确认</span>' : "") + "</td><td>" + esc(r[2]) +
            "</td><td>" + esc(r[3]) + "</td><td>" + esc(r[4]) + "</td><td>" + esc(r[5]) + "</td></tr>";
        }).join("") || '<tr><td colspan="6"><div class="empty">没有匹配的规则</div></td></tr>';
        more.hidden = rows.length <= S.rlim;
      }
      paintRules = paintRulesImpl;
    }
    wrap.appendChild(rcard);
    if (paintRules) paintRules();

    function stageLabel(k) {
      if (k === "*") return "全部阶段";
      const s = (CY ? CY.STAGES : []).find(function (x) { return x.key === k; });
      return s ? s.label : k;
    }

    function paint() {
      const rows = reqs.filter(function (r) {
        if (S.stage !== "all" && r.stage !== "*" && r.stage !== S.stage) return false;
        if (S.cat !== "all" && r.cat !== S.cat) return false;
        if (S.q) {
          const hay = [r.label, r.value, r.clause, r.source, stageLabel(r.stage)].join(" ");
          if (hay.indexOf(S.q) < 0) return false;
        }
        return true;
      });
      const cnt = bar.querySelector(".cnt"); if (cnt) cnt.textContent = rows.length + " 项";
      tb.innerHTML = rows.map(function (r) {
        const cv = coverOf(r, people);
        const mm = (root.SZClauseUtil && root.SZClauseUtil.manualOf) ? root.SZClauseUtil.manualOf(r.clause, r.label) : { kind: "none" };
        const tr = r.train && root.SZTrainingUtil && root.SZTrainingUtil.trainingOf
          ? root.SZTrainingUtil.trainingOf(r.train) : { kind: "none" };
        const basis = (mm.kind === "text"
          ? '<span class="tag code">' + esc(mm.clause) + "</span>"
          : '<span class="mini gray">本手册未规定</span>') +
          (tr.kind === "text" ? '<div class="mini">训练大纲 ' + esc(tr.key) + "</div>" : "");
        return "<tr>" +
          "<td>" + esc(stageLabel(r.stage)) + "</td>" +
          "<td><span class=\"tag navy\">" + esc(r.cat) + "</span></td>" +
          "<td><b>" + esc(r.label) + "</b></td>" +
          "<td>" + esc(r.value) + "</td>" +
          "<td>" + basis + "</td>" +
          "<td class=\"mini\">" + esc(r.source) + "</td>" +
          '<td><span class="tag ' + cv.cls + '">' + esc(cv.text) + "</span></td>" +
          "</tr>";
      }).join("") || '<tr><td colspan="7" class="dempty">没有匹配的要求项</td></tr>';
      ctb.innerHTML = (CY ? CY.COURSES : []).map(function (c) {
        return "<tr><td>" + esc(stageLabel(c.stage)) + "</td><td><b>" + esc(c.label) + "</b></td><td>" + esc(c.when) + "</td><td class=\"mini\">" + esc(c.evidence) + "</td></tr>";
      }).join("");
    }
    paint();
  }

  root.SZCycleView = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
