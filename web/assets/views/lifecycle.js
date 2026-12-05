/* 晋升规划页：把“阶段 + 下一站 + 硬性项 + 资质 + 风险 + 事件”合成一张可排序的晋升清单。
   这一页不重算事实，只读 engine 的 p.plan；旧快照没有 plan 时用 SZLifecycle.plan 现算（会缺 cred/risk）。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const LC = root.SZLifecycle;
  const S = { status: "all", stage: "all", unit: "all", q: "" };
  const SM = {
    risk: { t: "风险", cls: "red" },
    blocked: { t: "未达标项", cls: "amber" },
    data: { t: "缺数据", cls: "gray" },
    ready: { t: "可报检", cls: "green" },
    running: { t: "积累中", cls: "navy" },
    terminal: { t: "已达最高职级", cls: "navy" },
    unknown: { t: "待定", cls: "gray" }
  };
  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }
  function planOf(p) { return p.plan || (LC ? LC.plan(p) : null); }

  function render(wrap, ctx) {
    const D = ctx.D;
    const people = D.people || [];
    const params = ctx.params || (U.qs ? U.qs() : {});
    if (params.status) S.status = String(params.status);
    if (params.stage) S.stage = String(params.stage);
    if (params.q) S.q = String(params.q);
    const units = [];
    people.forEach(function (p) { if (p.unit && units.indexOf(p.unit) < 0) units.push(p.unit); });
    units.sort();

    let list = people.map(function (p) { return { p: p, x: planOf(p) }; }).filter(function (r) { return r.x; });
    const counts = {};
    list.forEach(function (r) { counts[r.x.status] = (counts[r.x.status] || 0) + 1; });

    /* 阶段与要求放在晋升路径最上面：先看阶段，再看个人行动清单。 */
    let stageSelect = null;
    const board = root.SZStageBoard ? root.SZStageBoard.render(wrap, {
      CY: root.SZCycle,
      stage: S.stage,
      onPick: function (k) {
        S.stage = k;
        if (stageSelect) stageSelect.value = k;
        if (history.replaceState) history.replaceState(null, "", k === "all" ? "#/lifecycle" : "#/lifecycle?stage=" + encodeURIComponent(k));
        paint();
      }
    }) : null;

    const kpis = U.el("div", "grid kpis five");
    kpis.appendChild(U.kpi({ label: "在册人员", value: people.length, sub: "纳入规划模型 " + list.length + " 人" }));
    kpis.appendChild(U.kpi({ label: "可报检", value: counts.ready || 0, level: counts.ready ? "green" : "", sub: "硬性项已齐" }));
    kpis.appendChild(U.kpi({ label: "未达标项", value: counts.blocked || 0, level: counts.blocked ? "amber" : "", sub: "经历或检查未达要求" }));
    kpis.appendChild(U.kpi({ label: "风险", value: counts.risk || 0, level: counts.risk ? "red" : "", sub: "资质逾期或管控到期" }));
    kpis.appendChild(U.kpi({ label: "缺数据", value: counts.data || 0, level: counts.data ? "gray" : "", sub: "字段缺失，无法判定" }));
    wrap.appendChild(kpis);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const st = U.el("select");
    st.innerHTML = '<option value="all">全部状态</option><option value="risk">风险</option><option value="blocked">未达标项</option>' +
      '<option value="data">缺数据</option><option value="ready">可报检</option><option value="running">积累中</option>' +
      '<option value="terminal">已达最高职级</option><option value="unknown">待定</option>';
    st.value = S.status; st.onchange = function () { S.status = st.value; paint(); };
    bar.appendChild(st);

    const sg = U.el("select");
    sg.innerHTML = '<option value="all">全部阶段</option>' + (LC ? LC.STAGES : []).map(function (s) {
      return '<option value="' + s.key + '">' + esc(s.label) + "</option>";
    }).join("");
    sg.value = S.stage; stageSelect = sg;
    sg.onchange = function () { S.stage = sg.value; if (board) board.highlight(S.stage); paint(); };
    bar.appendChild(sg);

    const un = U.el("select");
    un.innerHTML = '<option value="all">全部班组</option>' + units.map(function (u) {
      return '<option value="' + esc(u) + '">' + esc(u) + "</option>";
    }).join("");
    un.value = S.unit; un.onchange = function () { S.unit = un.value; paint(); };
    bar.appendChild(un);

    const q = U.el("input");
    q.placeholder = "姓名 / 工号"; q.value = S.q;
    q.oninput = function () { S.q = q.value.trim(); paint(); };
    bar.appendChild(q);
    if (S.q || S.stage !== "all") {
      const chip = U.el("button", "fchip on", "清除筛选 ×");
      chip.title = "清除人员与阶段筛选";
      chip.onclick = function () { S.q = ""; S.stage = "all"; if (board) board.highlight("all"); location.hash = "#/lifecycle"; };
      bar.appendChild(chip);
    }
    bar.appendChild(U.el("span", "cnt", ""));
    wrap.appendChild(bar);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "晋升清单"));
    hd.appendChild(U.el("span", "hint", "按风险、未达标项、缺数据、可报检排序"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>人员</th><th>阶段</th><th>下一站</th><th>就绪</th><th>状态</th><th>未达标项 / 处置</th><th class="eta">预计达标</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    box.appendChild(tbl);
    card.appendChild(box);
    wrap.appendChild(card);
    if (!list.length) {
      wrap.appendChild(U.el("div", "dempty", "当前数据无法生成晋升规划。"));
      return;
    }

    function filtered() {
      return list.filter(function (r) {
        const x = r.x, p = r.p;
        if (S.status !== "all" && x.status !== S.status) return false;
        if (S.stage !== "all" && x.stage !== S.stage) return false;
        if (S.unit !== "all" && p.unit !== S.unit) return false;
        if (S.q && (p.name + " " + (p.id || "")).indexOf(S.q) < 0) return false;
        return true;
      }).sort(function (a, b) {
        return (a.x.rank || 9) - (b.x.rank || 9) || (a.p.order || 99) - (b.p.order || 99) || String(a.p.name).localeCompare(String(b.p.name));
      });
    }

    function paint() {
      const now = filtered();
      const cnt = bar.querySelector(".cnt"); if (cnt) cnt.textContent = now.length + " 人";
      tb.innerHTML = now.map(function (r) {
        const x = r.x, p = r.p;
        const sm = SM[x.status] || SM.unknown;
        const bl = (x.blockers || []).slice(0, 2).map(function (b) {
          return '<span class="tag ' + (b.level === "red" ? "red" : b.level === "amber" ? "amber" : "gray") + '">' + esc(b.label) + "</span>";
        }).join(" ");
        const more = (x.blockers || []).length > 2 ? ' <span class="mini gray">+' + ((x.blockers || []).length - 2) + "</span>" : "";
        const act = x.nextAction ? esc(x.nextAction.label) : "—";
        const showAct = act !== "—" && !(x.blockers || []).some(function (b) { return b.label && act.indexOf(esc(b.label)) >= 0; });
        let ready = '<span class="mini gray">—</span>';
        if (x.score !== null && x.score !== undefined) {
          const v = Math.max(0, Math.min(100, Number(x.score) || 0));
          const barCls = v >= 90 ? "ok" : v >= 70 ? "mid" : v >= 40 ? "warn" : "low";
          ready = '<div class="readyp" title="已完成 ' + (x.met || 0) + ' 项，共 ' + (x.known || 0) + ' 项可判定">' +
            '<span class="rdybar"><i class="' + barCls + '" style="width:' + v + '%"></i></span>' +
            "<b>" + v + '%</b> <span class="mini gray">' + (x.met || 0) + "/" + (x.known || 0) + "</span></div>";
        }
        return '<tr data-id="' + esc(p.id) + '">' +
          '<td><b>' + esc(p.name) + '</b> <span class="mini gray">' + esc(p.id || "") + "</span></td>" +
          "<td>" + esc(x.stageLabel || p.stageLabel || "—") + "</td>" +
          "<td>" + esc(x.nextLabel || "—") + "</td>" +
          "<td>" + ready + "</td>" +
          '<td><span class="tag ' + sm.cls + '">' + sm.t + "</span></td>" +
          "<td>" + (bl || '<span class="mini gray">—</span>') + more +
            (showAct ? '<div class="mini gray" style="margin-top:3px">处置：' + act + "</div>" : "") + "</td>" +
          '<td class="eta mini gray">' + esc(x.eta || "—") + "</td>" +
          "</tr>";
      }).join("");
      const etaCount = now.filter(function (r) { return r.x && r.x.eta; }).length;
      const hasEta = etaCount >= Math.max(3, Math.round(now.length * 0.1));
      Array.prototype.forEach.call(tbl.querySelectorAll(".eta"), function (n) {
        n.style.display = hasEta ? "" : "none";
      });
      Array.prototype.forEach.call(tb.querySelectorAll("tr"), function (tr) {
        tr.onclick = function () { location.hash = "#/person/" + encodeURIComponent(tr.getAttribute("data-id")) + "?tab=plan"; };
      });
    }
    paint();
  }

  root.SZLifecycleView = { render: render };
})(typeof window !== "undefined" ? window : this);
