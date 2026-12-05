/* 资质矩阵：人 × 九类运行资质 + 英语有效期，空格一眼看出。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const Q = [
    ["rnp", "RNP"], ["c3", "三类"], ["km", "昆明"], ["dl", "大连"], ["fbop", "FBOP"],
    ["enea", "ENEA"], ["esea", "ESEA"], ["rnea", "RNEA"], ["rsea", "RSEA"]
  ];
  const S = { unit: "all", stage: "all", lack: false, sort: "lack", dir: -1 };
  const DEFAULTS = { unit: "all", stage: "all", lack: false, sort: "lack", dir: -1 };
  const SORTABLE = ["name", "stage", "lack", "en", "alert"].concat(Q.map(function (q) { return "q_" + q[0]; }));
  function hasFilter() { return S.unit !== "all" || S.stage !== "all" || S.lack; }

  function cellOf(v) {
    if (v === "具备") return { cls: "on", t: "●", tip: "具备" };
    if (v === "不涉及") return { cls: "na", t: "–", tip: "不涉及" };
    if (!v) return { cls: "unk", t: "?", tip: "未填" };
    return { cls: "off", t: "○", tip: String(v) };
  }
  function enClass(left) {
    if (left === null || left === undefined) return "gray";
    if (left < 0 || left <= 30) return "red";
    if (left <= 60) return "amber";
    if (left <= 90) return "yellow";
    return "green";
  }
  function lackCount(p) {
    return Q.filter(function (q) {
      const v = (p.quals || {})[q[0]];
      return v !== "具备" && v !== "不涉及";
    }).length;
  }

  function render(main, ctx) {
    const D = ctx.D;
    const HUB = !!(ctx.params && ctx.params.tab);
    const alerts = ctx.alerts || [];
    const byPid = {};
    alerts.forEach(function (a) { (byPid[a.pid] = byPid[a.pid] || []).push(a); });

    const units = [];
    D.people.forEach(function (p) { if (units.indexOf(p.unit) < 0) units.push(p.unit); });
    units.sort();
    const stages = [];
    const seen = {};
    D.people.forEach(function (p) {
      if (seen[p.stage]) return; seen[p.stage] = 1;
      stages.push({ v: p.stage, t: p.stageLabel, o: p.order });
    });
    stages.sort(function (a, b) { return a.o - b.o; });

    /* 筛选状态从地址栏复原：#/quals?unit=三分部&stage=CP_A1&lack=1&sort=name */
    const su0 = U.qs();
    S.unit = units.indexOf(su0.unit) >= 0 ? su0.unit : "all";
    S.stage = stages.some(function (s) { return s.v === su0.stage; }) ? su0.stage : "all";
    S.lack = U.on(su0.lack);
    S.sort = SORTABLE.indexOf(su0.sort) >= 0 ? su0.sort : DEFAULTS.sort;
    S.dir = su0.dir === "asc" ? 1 : su0.dir === "desc" ? -1 : (su0.sort ? 1 : DEFAULTS.dir);

    /* 资质监控入口：矩阵回答“有没有”，台账回答“还有多少天”。 */
    const ur = [], missP = [];
    D.people.forEach(function (p) {
      (p.cred || []).forEach(function (c) {
        if (c.state !== "missing" && c.days !== null && c.days <= 90) ur.push(c);
      });
      if ((p.credMissing || []).length) missP.push(p);
    });
    const credBar = U.el("div", "filters");
    credBar.innerHTML = '<a class="btn pri" href="#/creds">资质有效期' + (ur.length ? " · " + ur.length + " 项临近到期或逾期" : "") + "</a>" +
      '<span class="hint">到期日与证据见资质有效期。' +
      (missP.length ? "当前 <b>" + missP.length + "</b> 人缺到期证据。" : "") + "</span>";
    main.appendChild(credBar);

    /* 覆盖度（紧凑条） */
    const cov = U.el("div", "covstrip");
    const n = D.people.length;
    Q.forEach(function (q) {
      const has = D.people.filter(function (p) { return (p.quals || {})[q[0]] === "具备"; }).length;
      const na = D.people.filter(function (p) { return (p.quals || {})[q[0]] === "不涉及"; }).length;
      const emp = D.people.filter(function (p) { return !(p.quals || {})[q[0]]; }).length;
      const off = n - has - na - emp;
      const parts = [];
      if (off) parts.push("无 " + off);
      if (na) parts.push("不涉及 " + na);
      if (emp) parts.push("未填 " + emp);
      const it = U.el("div", "cov");
      it.innerHTML = '<div class="cn">' + q[1] + '</div><div class="cv">' + has + '</div>' +
        '<div class="cs">' + (parts.length ? parts.join(" · ") : "全部具备") + "</div>";
      cov.appendChild(it);
    });
    main.appendChild(cov);

    /* 筛选 */
    const bar = U.el("div", "filters");
    const su = U.el("select");
    su.innerHTML = '<option value="all">全部班组</option>' + units.map(function (u) { return '<option value="' + U.esc(u) + '">' + U.esc(u) + " 组</option>"; }).join("");
    su.value = S.unit; su.onchange = function () { S.unit = su.value; paint(); };
    bar.appendChild(su);
    const ss = U.el("select");
    ss.innerHTML = '<option value="all">全部阶段</option>' + stages.map(function (s) { return '<option value="' + U.esc(s.v) + '">' + U.esc(s.t) + "</option>"; }).join("");
    ss.value = S.stage; ss.onchange = function () { S.stage = ss.value; paint(); };
    bar.appendChild(ss);
    const lk = U.el("button", "fchip" + (S.lack ? " on" : ""), "只看有缺项");
    lk.onclick = function () { S.lack = !S.lack; lk.classList.toggle("on", S.lack); paint(); };
    bar.appendChild(lk);
    const reset = U.el("button", "btn ghost", "清除筛选");
    reset.onclick = function () {
      S.unit = "all"; S.stage = "all"; S.lack = false; S.sort = DEFAULTS.sort; S.dir = DEFAULTS.dir;
      su.value = "all"; ss.value = "all"; lk.classList.remove("on");
      paint();
    };
    bar.appendChild(reset);
    bar.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    bar.appendChild(cnt);
    const lg = U.el("span", "legend",
      '<span class="qc on">●</span>具备　<span class="qc off">○</span>无　<span class="qc na">–</span>不涉及　<span class="qc unk">?</span>未填');
    bar.appendChild(lg);
    main.appendChild(bar);

    /* 表格 */
    const card = U.el("div", "card");
    const khead = U.el("div", "cardhead");
    khead.innerHTML = '<h3>全员资质矩阵</h3>';
    card.appendChild(khead);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl matrix2");
    const head = U.el("thead");
    const htr = U.el("tr");
    const HCOLS = [{ k: "name", t: "姓名 / 工号", cls: "mx-nm" }, { k: "stage", t: "阶段", cls: "mx-st" }]
      .concat(Q.map(function (q) { return { k: "q_" + q[0], t: q[1], cls: "mx-q" }; }))
      .concat([
        { k: "lack", t: "缺项", cls: "mx-lack" },
        { k: "en", t: "英语", cls: "mx-en" },
        { k: "alert", t: "预警", cls: "mx-al" }
      ]);
    HCOLS.forEach(function (c) {
      const th = U.el("th", c.cls, U.esc(c.t));
      th.setAttribute("data-k", c.k);
      th.onclick = function () {
        if (S.sort === c.k) S.dir = -S.dir;
        else { S.sort = c.k; S.dir = c.k === "lack" ? -1 : 1; }
        paint();
      };
      htr.appendChild(th);
    });
    head.appendChild(htr);
    tbl.appendChild(head);
    const tb = U.el("tbody");
    tbl.appendChild(tb);
    box.appendChild(tbl);
    card.appendChild(box);
    main.appendChild(card);

    function rowsNow() {
      return D.people.filter(function (p) {
        if (S.unit !== "all" && p.unit !== S.unit) return false;
        if (S.stage !== "all" && p.stage !== S.stage) return false;
        if (!S.lack) return true;
        return lackCount(p) > 0;
      });
    }

    function sortVal(p, k) {
      if (k === "name") return p.name;
      if (k === "stage") return (p.order || 0) * 1000;
      if (k === "lack") return lackCount(p);
      if (k === "en") return p.enLeft === null || p.enLeft === undefined ? 999999 : p.enLeft;
      if (k === "alert") return (byPid[p.id] || []).length;
      if (k.indexOf("q_") === 0) {
        const v = (p.quals || {})[k.slice(2)];
        return v === "具备" ? 0 : v === "不涉及" ? 1 : v ? 2 : 3;
      }
      return 0;
    }

    function paint() {
      const rows = rowsNow().slice().sort(function (a, b) {
        const x = sortVal(a, S.sort), y = sortVal(b, S.sort);
        let d = (typeof x === "string") ? String(x).localeCompare(String(y), "zh-Hans-CN") : (x || 0) - (y || 0);
        if (!d) d = String(a.name).localeCompare(String(b.name), "zh-Hans-CN");
        return d * S.dir;
      });
      cnt.textContent = rows.length === D.people.length ? "" : rows.length + " / " + D.people.length + " 人";
      reset.style.display = hasFilter() ? "" : "none";
      U.syncHash(U.hashFor(HUB ? "people" : "quals", {
        tab: HUB ? "quals" : "",
        unit: S.unit,
        stage: S.stage,
        lack: S.lack,
        sort: S.sort === DEFAULTS.sort && S.dir === DEFAULTS.dir ? "" : S.sort,
        dir: S.sort === DEFAULTS.sort && S.dir === DEFAULTS.dir ? "" : (S.dir < 0 ? "desc" : "asc")
      }));
      [].slice.call(htr.children).forEach(function (th) {
        const k = th.getAttribute("data-k");
        const c = HCOLS.filter(function (x) { return x.k === k; })[0];
        th.className = c.cls + (k === S.sort ? " on " + (S.dir > 0 ? "asc" : "desc") : "");
      });
      tb.innerHTML = "";
      rows.forEach(function (p) {
        const list = byPid[p.id] || [];
        const tr = U.el("tr");
        tr.style.cursor = "pointer";
        const cells = Q.map(function (q) {
          const c = cellOf((p.quals || {})[q[0]]);
          return '<td class="mc"><span class="qc ' + c.cls + '" title="' + U.esc(q[1] + "：" + c.tip) + '">' + c.t + "</span></td>";
        }).join("");
        const lack = lackCount(p);
        const lackCell = lack ? '<span class="chip ' + (lack >= 3 ? "red" : "amber") + '">' + lack + "</span>"
          : '<span class="chip green">已具备</span>';
        const en = p.enExp || p.enLeft !== null && p.enLeft !== undefined
          ? '<span class="chip ' + enClass(p.enLeft) + '">' + U.esc((p.enLevel || "—").replace("ICAO ", "")) + " · " + U.esc(U.daysText(p.enLeft)) + "</span>"
          : '<span class="chip gray">未填</span>';
        const w = list.length ? '<span class="adot ' + list[0].level + '"></span>' + list.length : '<span class="mini gray">—</span>';
        tr.innerHTML = '<td class="mx-nm" title="' + U.esc((p.unit || "") + " 组 · " + (p.id || "")) + '"><b>' + U.esc(p.name) + '</b><i>' + U.esc(p.id || "") + "</i></td>" +
          '<td class="mx-st"><span class="tag navy">' + U.esc(p.stageLabel) + "</span></td>" + cells +
          '<td class="mx-lack">' + lackCell + "</td>" +
          '<td class="mx-en">' + en + "</td>" +
          '<td class="mx-al">' + w + "</td>";
        tr.onclick = function () { detail(p, list); };
        tb.appendChild(tr);
      });
      if (!rows.length) tb.innerHTML = '<tr><td colspan="' + HCOLS.length + '"><div class="empty">无匹配人员</div></td></tr>';
      if (U.adaptTables) U.adaptTables(card);
    }
    paint();

    function detail(p, list) {
      const secs = [];
      const qh = Q.map(function (q) {
        const v = (p.quals || {})[q[0]];
        const c = cellOf(v);
        return '<div class="itemrow"><span class="qc ' + c.cls + '">' + c.t + "</span> " + q[1] + "：<b>" + U.esc(v || "未填") + "</b></div>";
      }).join("");
      secs.push({ h: "九类运行资质", html: qh });
      const creds = (p.cred || []).filter(function (c) { return c.state !== "missing"; }).slice(0, 10);
      if (creds.length) {
        secs.push({
          h: "到期资质（前 10 项）",
          html: creds.map(function (c) {
            const cls = c.state === "expired" || c.state === "red" ? "red" : c.state === "amber" ? "amber" : c.state === "yellow" ? "yellow" : "green";
            return '<div class="itemrow"><span class="tag ' + cls + '">' + U.esc(c.days === null || c.days === undefined ? "无到期日" : U.daysText(c.days)) + "</span> " + U.esc(c.label) +
              ' <b>' + U.esc(c.expires || "—") + "</b>" + (c.source ? '<span class="mini gray">' + U.esc(c.source) + "</span>" : "") + "</div>";
          }).join("") + (p.credUrgent ? '<div class="note">其中 <b>' + p.credUrgent + "</b> 项已逾期或 30 天内到期。</div>" : "")
        });
      }
      secs.push({
        h: "英语与年龄",
        html: "ICAO <b>" + U.esc(p.enLevel || "—") + " 级</b>" +
          (p.enExp ? "，到期 <b>" + U.esc(p.enExp) + "</b>（" + U.esc(U.daysText(p.enLeft)) + "）" : "，到期日未填") +
          "<br>出生 " + U.esc(p.birth || "未填") + (p.age ? "（" + p.age + " 岁）" : "")
      });
      if (list.length) {
        secs.push({ h: "预警（" + list.length + " 条）", html: list.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer"><div class="dot" style="background:var(--' + a.level + ')"></div>' +
            '<div><div class="tt">' + U.esc(a.topic) + '</div><div class="dd">' + U.esc(a.evidence || "") + "</div></div></div>";
        }).join("") });
      }
      U.openDrawer({
        title: p.name + " · " + p.stageLabel, sub: U.esc(p.unit) + " 班组 · " + U.esc(p.id || ""), sections: secs,
        /* 返回时抽屉会重绘，事件要绑在 onRender 里，否则回退后预警点不开 */
        onRender: function (b) {
          [].slice.call(b.querySelectorAll(".li[data-rid]")).forEach(function (n) {
            n.onclick = function () {
              const a = list.filter(function (x) { return x.ruleId === n.getAttribute("data-rid"); })[0];
              if (a) U.alertDrawer(a);
            };
          });
        }
      });
    }
  }

  root.SZMatrix = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);

