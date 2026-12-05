/* 资质监控台账：把 engine 的 p.cred 长表摊平成人 × 资质一张表。
   目的不是再画一个矩阵，而是回答三个问题：谁、哪一项、还剩多少天、证据在哪一列。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const ORDER = ["EN", "MED", "REC", "EMERG", "DG", "SEASON", "SEC", "TRI", "CAPYEAR", "CRM", "PASS", "PROF", "PBN", "LDG90", "TYPE"];
  const S = { type: "all", state: "all", unit: "all", q: "", person: "" };

  function stateTag(c) {
    if (c.state === "expired") return '<span class="tag red">已逾期</span>';
    if (c.state === "red") return '<span class="tag red">30 天内</span>';
    if (c.state === "amber") return '<span class="tag amber">31–60 天</span>';
    if (c.state === "yellow") return '<span class="tag yellow">61–90 天</span>';
    if (c.state === "missing") return '<span class="tag gray">缺数据</span>';
    if (c.state === "na") return '<span class="tag gray">未登记</span>';
    return '<span class="tag green">正常</span>';
  }
  function daysText(c) {
    if (c.days === null || c.days === undefined) return c.state === "missing" || c.state === "na" ? "—" : "无到期日";
    return c.days < 0 ? (-c.days) + " 天" : "剩 " + c.days + " 天";
  }
  function typeLabel(k, map) { return (map[k] || k); }

  function render(wrap, ctx) {
    const D = ctx.D;
    const people = D.people || [];
    const params = ctx.params || (U.qs ? U.qs() : {});
    if (params.person) S.person = String(params.person);
    if (params.state && ["all", "expired", "urgent", "amber", "yellow", "valid"].indexOf(String(params.state)) >= 0) S.state = String(params.state); else if (!params.person) S.state = "all";
    if (params.type && ORDER.indexOf(String(params.type)) >= 0) S.type = String(params.type);
    if (params.q) S.q = String(params.q);
    const labelMap = {};
    const db = D.db || (root.SZDB ? root.SZDB.build(D) : null);
    const all = (db ? db.credentials : []).map(function (r) {
      return { p: db.person(r.personId), c: r };
    });
    all.forEach(function (x) { labelMap[x.c.type] = x.c.label; });
    ORDER.forEach(function (k) { if (!labelMap[k]) labelMap[k] = k; });

    const units = [];
    people.forEach(function (p) { if (p.unit && units.indexOf(p.unit) < 0) units.push(p.unit); });
    units.sort();

    const dated = all.filter(function (x) { return x.c.state !== "missing" && x.c.days !== null; });
    const expired = dated.filter(function (x) { return x.c.days < 0; });
    const d30 = dated.filter(function (x) { return x.c.days >= 0 && x.c.days <= 30; });
    const d60 = dated.filter(function (x) { return x.c.days > 30 && x.c.days <= 60; });
    const d90 = dated.filter(function (x) { return x.c.days > 60 && x.c.days <= 90; });
    const missPeople = people.filter(function (p) { return (p.credMissing || []).length; }).length;
    const naPeople = people.filter(function (p) { return (p.cred || []).some(function (c) { return c.state === "na"; }); }).length;

    const kpis = U.el("div", "grid kpis five");
    const coveredPeople = people.filter(function (p) { return (p.cred || []).some(function (c) { return c.state !== "missing" && c.state !== "na"; }); }).length;
    kpis.appendChild(U.kpi({ label: "已录资质", value: all.filter(function (x) { return x.c.state !== "missing" && x.c.state !== "na"; }).length, sub: "含到期日 " + dated.length + " 条 · 覆盖 " + coveredPeople + " 人" }));
    kpis.appendChild(U.kpi({ label: "已逾期", value: expired.length, level: expired.length ? "red" : "", sub: expired.length ? "本月待处理" : "无逾期" }));
    kpis.appendChild(U.kpi({ label: "30 天内", value: d30.length, level: d30.length ? "red" : "", sub: "0–30 天到期" }));
    kpis.appendChild(U.kpi({ label: "31–90 天", value: d60.length + d90.length, level: (d60.length + d90.length) ? "amber" : "", sub: "31–60 天 " + d60.length + " · 61–90 天 " + d90.length }));
    kpis.appendChild(U.kpi({ label: "资质缺数据人数", value: missPeople, level: missPeople ? "gray" : "", sub: "缺到期证据" + (naPeople ? " · " + naPeople + " 人未登记" : "") }));
    wrap.appendChild(kpis);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const st = U.el("select");
    st.setAttribute("aria-label", "按到期状态筛选");
    st.innerHTML = '<option value="all">全部状态</option><option value="expired">已逾期</option><option value="urgent">逾期或 30 天内</option>' +
      '<option value="amber">31–60 天</option><option value="yellow">61–90 天</option><option value="valid">90 天以上</option>';
    st.value = S.state; st.onchange = function () { S.state = st.value; paint(); };
    bar.appendChild(st);

    const tt = U.el("select");
    tt.setAttribute("aria-label", "按资质类型筛选");
    tt.innerHTML = '<option value="all">全部资质</option>' + ORDER.map(function (k) { return '<option value="' + k + '">' + U.esc(labelMap[k]) + "</option>"; }).join("");
    tt.value = S.type; tt.onchange = function () { S.type = tt.value; paint(); };
    bar.appendChild(tt);

    const un = U.el("select");
    un.setAttribute("aria-label", "按班组筛选");
    un.innerHTML = '<option value="all">全部班组</option>' + units.map(function (u) { return '<option value="' + U.esc(u) + '">' + U.esc(u) + "</option>"; }).join("");
    un.value = S.unit; un.onchange = function () { S.unit = un.value; paint(); };
    bar.appendChild(un);

    const q = U.el("input");
    q.type = "search";
    q.placeholder = "姓名 / 工号"; q.value = S.q;
    q.setAttribute("aria-label", "搜索姓名或工号");
    let qt = null;
    q.oninput = function () { clearTimeout(qt); qt = setTimeout(function () { S.q = q.value.trim(); paint(); }, 180); };
    bar.appendChild(q);

    if (S.person) {
      const pp = people.find(function (x) { return String(x.id) === String(S.person); });
      const chip = U.el("button", "fchip on", "姓名：" + (pp ? pp.name : S.person) + " ×");
      chip.title = "清除人员筛选";
      chip.onclick = function () {
        S.person = "";
        location.hash = U.hashFor("creds", { type: S.type === "all" ? "" : S.type });
      };
      bar.appendChild(chip);
    }
    bar.appendChild(U.el("span", "sp"));

    const cnt = U.el("span", "cnt", "");
    cnt.setAttribute("aria-live", "polite");
    bar.appendChild(cnt);
    wrap.appendChild(bar);

    /* 明细表 */
    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "资质台账明细"));
    hd.appendChild(U.el("span", "hint", "按剩余天数升序"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = '<thead><tr><th>人员</th><th>班组</th><th>阶段</th><th>资质</th><th>到期 / 证据日</th><th>剩余</th><th>来源</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    box.appendChild(tbl);
    card.appendChild(box);
    wrap.appendChild(card);
    const moreBox = U.el("div", "more");
    wrap.appendChild(moreBox);

    /* 覆盖度 */
    const covCard = U.el("section", "card");
    const ch = U.el("header");
    ch.appendChild(U.el("h3", null, "资质覆盖度"));
    covCard.appendChild(ch);
    const cbox = U.el("div", "tblwrap");
    const ctbl = U.el("table", "tbl");
    ctbl.innerHTML = '<thead><tr><th>资质</th><th>已录</th><th>90 天内 / 逾期</th><th>缺失</th><th>覆盖率</th></tr></thead><tbody></tbody>';
    const ctb = ctbl.querySelector("tbody");
    cbox.appendChild(ctbl);
    covCard.appendChild(cbox);
    wrap.appendChild(covCard);

    function rowsNow() {
      return all.filter(function (x) {
        if (x.c.state === "missing" || x.c.state === "na") return false;
        if (S.person && String(x.p.id) !== String(S.person)) return false;
        if (S.type !== "all" && x.c.k !== S.type) return false;
        if (S.unit !== "all" && x.p.unit !== S.unit) return false;
        if (S.q && (x.p.name + " " + (x.p.id || "")).indexOf(S.q) < 0) return false;
        const d = x.c.days;
        if (S.state === "expired") return d !== null && d < 0;
        if (S.state === "urgent") return d !== null && d <= 30;
        if (S.state === "amber") return d !== null && d > 30 && d <= 60;
        if (S.state === "yellow") return d !== null && d > 60 && d <= 90;
        if (S.state === "valid") return d !== null && d > 90;
        return true;
      }).sort(function (a, b) {
        const x = a.c.days === null ? 999999 : a.c.days, y = b.c.days === null ? 999999 : b.c.days;
        return x - y || String(a.p.name).localeCompare(String(b.p.name), "zh");
      });
    }

    function paint() {
      const allRows = rowsNow();
      if (!S.limit) S.limit = (U.isNarrow && U.isNarrow()) ? 20 : 100000;
      const rows = allRows.slice(0, S.limit);
      cnt.textContent = allRows.length + " 条";
      tb.innerHTML = rows.map(function (x) {
        return '<tr style="cursor:pointer" data-id="' + U.esc(x.p.id) + '">' +
          "<td><b>" + U.esc(x.p.name) + '</b><span class="mini gray">' + U.esc(x.p.id || "") + "</span></td>" +
          "<td>" + U.esc(x.p.unit || "—") + "</td>" +
          '<td><span class="tag navy">' + U.esc(x.p.stageLabel) + "</span></td>" +
          "<td><b>" + U.esc(x.c.label) + "</b>" + (x.c.clause ? '<span class="mini gray">' + U.esc(x.c.clause) + "</span>" : "") + "</td>" +
          "<td>" + U.esc(x.c.expires || x.c.evidence || "—") +
            (x.c.basis === "computed" ? ' <span class="tag green">自动算</span>' : x.c.basis === "stated" ? ' <span class="tag navy">证书值</span>' : "") +
            (x.c.conflict ? ' <span class="tag red">日期冲突</span>' : "") + "</td>" +
          "<td>" + stateTag(x.c) + " " + U.esc(daysText(x.c)) + "</td>" +
          "<td>" + U.esc(x.c.source || "—") + "</td></tr>";
      }).join("");
      if (!rows.length) tb.innerHTML = '<tr><td colspan="7"><div class="empty">无匹配记录。未登记资质不产生到期预警，仅提示补录。</div></td></tr>';

      ctb.innerHTML = ORDER.map(function (k) {
        const list = all.filter(function (x) { return x.c.k === k && x.c.state !== "missing" && x.c.state !== "na"; });
        const urgent = list.filter(function (x) { return x.c.days !== null && x.c.days <= 90; }).length;
        const miss = all.filter(function (x) { return x.c.k === k && x.c.state === "missing"; }).length;
        const na = all.filter(function (x) { return x.c.k === k && x.c.state === "na"; }).length;
        const cov = people.length ? Math.round(list.length / people.length * 100) : 0;
        const cls = cov === 0 ? "gray" : cov < 50 ? "amber" : "green";
        return "<tr><td>" + U.esc(labelMap[k]) + "</td><td>" + list.length + "</td><td>" + urgent + "</td><td>" + miss + (na ? '<span class="mini gray"> / ' + na + " 未登记</span>" : "") + "</td>" +
          '<td><span class="tag ' + cls + '">' + cov + "%</span></td></tr>";
      }).join("");
      if (U.adaptTables) U.adaptTables(card);
      moreBox.innerHTML = "";
      if (allRows.length > rows.length) {
        const more = U.el("button", "btn ghost morebtn", "显示更多（剩余 " + (allRows.length - rows.length) + " 条）");
        more.onclick = function () { S.limit += 40; paint(); };
        moreBox.appendChild(more);
      }
    }

    tbl.addEventListener("click", function (e) {
      const tr = e.target.closest("tr[data-id]");
      if (!tr) return;
      const id = tr.getAttribute("data-id");
      if (id) location.hash = "#/person/" + encodeURIComponent(id) + "?tab=cred";
    });

    paint();
  }

  root.SZCredential = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);



