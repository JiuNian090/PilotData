/* 事件追踪：把每个人身上挂的检查 / 谈心 / 学习 / 复盘 / 考核 / FNPT / 重点 / 拜师
   合成一条“事件流”，同一天同一件事只出现一次，涉及多人时用人员标签展开。
   这样检查计划、谈心记录不再各自重复一遍；点人员标签进档案的事件页。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const TYPES = [
    { k: "check", t: "检查", cls: "navy" },
    { k: "talk", t: "谈心", cls: "amber" },
    { k: "study", t: "学习", cls: "green" },
    { k: "incident", t: "事件", cls: "red" },
    { k: "assess", t: "考核", cls: "yellow" },
    { k: "fnpt", t: "FNPT", cls: "navy" },
    { k: "focus", t: "重点", cls: "amber" },
    { k: "mentor", t: "拜师", cls: "green" }
  ];
  const TYPE_MAP = {};
  TYPES.forEach(function (x) { TYPE_MAP[x.k] = x; });
  const S = { type: "all", pid: "", q: "" };

  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }
  function pidOf(p) { return p ? p.id : ""; }

  function render(wrap, ctx) {
    const D = ctx.D;
    const people = D.people || [];
    const u = U.qs ? U.qs() : {};
    S.type = TYPE_MAP[u.type] ? u.type : "all";
    S.pid = typeof u.person === "string" ? u.person : "";
    S.q = typeof u.q === "string" ? u.q : "";

    /* 从标准化库取事件，不再逐人扫 p.events；同一天 + 同一类型 + 同一标题 + 同一来源 = 同一条 */
    const db = D.db || (root.SZDB ? root.SZDB.build(D) : null);
    const map = new Map();
    (db ? db.events : []).forEach(function (e) {
      const p = db.person(e.personId);
      const key = [e.type || "", e.date || "", e.title || "", e.detail || "", e.source || ""].join("|");
      let g = map.get(key);
      if (!g) {
        g = { type: e.type || "other", label: e.label || "", date: e.date || "", title: e.title || "", detail: e.detail || "", source: e.source || "", people: [] };
        map.set(key, g);
      }
      if (p && !g.people.some(function (x) { return x.id === pidOf(p); })) {
        g.people.push({ id: pidOf(p), name: p.name, stage: p.stage, stageLabel: p.stageLabel });
      }
    });
    const all = Array.from(map.values());
    all.sort(function (a, b) { return String(b.date || "").localeCompare(String(a.date || "")) || String(a.title).localeCompare(String(b.title)); });

    const typeCount = {};
    all.forEach(function (e) { typeCount[e.type] = (typeCount[e.type] || 0) + 1; });
    const peopleSet = {};
    all.forEach(function (e) { e.people.forEach(function (x) { peopleSet[pidOf(x)] = 1; }); });
    const now = new Date();
    const d30 = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    const recent = all.filter(function (e) { return e.date && e.date >= d30; }).length;
    const sources = {};
    all.forEach(function (e) { if (e.source) sources[e.source] = 1; });

    const kpis = U.el("div", "grid kpis");
    kpis.appendChild(U.kpi({ label: "记录总数", value: all.length, sub: "按日期与事项去重" }));
    kpis.appendChild(U.kpi({ label: "涉及人员", value: Object.keys(peopleSet).length, sub: "占在册 " + people.length + " 人" }));
    kpis.appendChild(U.kpi({ label: "近 30 天", value: recent, level: recent ? "amber" : "", sub: "近 30 天记录" }));
    kpis.appendChild(U.kpi({ label: "来源表", value: Object.keys(sources).length, sub: "记录表来源" }));
    wrap.appendChild(kpis);

    const bar = U.el("div", "filters");
    const ty = U.el("select");
    ty.innerHTML = '<option value="all">全部类型</option>' + TYPES.map(function (t) {
      return '<option value="' + t.k + '">' + esc(t.t) + "（" + (typeCount[t.k] || 0) + "）</option>";
    }).join("");
    ty.value = S.type; ty.onchange = function () { S.type = ty.value; paint(); };
    bar.appendChild(ty);

    const q = U.el("input");
    q.type = "search"; q.placeholder = "姓名 / 工号 / 事件关键词"; q.value = S.q;
    q.oninput = function () { S.q = q.value.trim(); paint(); };
    bar.appendChild(q);

    if (S.pid) {
      const p = people.find(function (x) { return x.id === S.pid; });
      const chip = U.el("button", "fchip on", "人员：" + (p ? p.name : S.pid) + " ×");
      chip.title = "清除人员筛选";
      chip.onclick = function () { S.pid = ""; location.hash = U.hashFor("events", { type: S.type, q: S.q }); };
      bar.appendChild(chip);
    }
    bar.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    bar.appendChild(cnt);
    wrap.appendChild(bar);

    const card = U.el("section", "card");
    const hd = U.el("header");
    hd.appendChild(U.el("h3", null, "全部记录"));
    hd.appendChild(U.el("span", "hint", "按日期倒序"));
    card.appendChild(hd);
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.className = "tbl evtbl";
      tbl.innerHTML = '<colgroup><col style="width:96px"><col style="width:74px"><col><col style="width:196px"><col style="width:72px"></colgroup>' +
        '<thead><tr><th>日期</th><th>类型</th><th>事项</th><th>涉及人员</th><th>来源</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector("tbody");
    box.appendChild(tbl);
    card.appendChild(box);
    wrap.appendChild(card);

    function srcShort(s) {
      return { "学习记录": "学习", "检查计划": "检查", "事件复盘": "复盘", "分部考核记录": "考核", "FNPT训练验证统计": "FNPT" }[s] || s || "";
    }

    function rowsNow() {
      return all.filter(function (e) {
        if (S.type !== "all" && e.type !== S.type) return false;
        if (S.pid && !e.people.some(function (x) { return x.id === S.pid; })) return false;
        if (S.q) {
          const hay = [e.title, e.detail, e.source, e.label].concat(e.people.map(function (x) { return x.name + " " + x.id; })).join(" ").toLowerCase();
          if (hay.indexOf(S.q.toLowerCase()) < 0) return false;
        }
        return true;
      });
    }

    function paint() {
      const rows = rowsNow();
      cnt.textContent = rows.length === all.length ? "" : rows.length + " / " + all.length + " 条";
      tb.innerHTML = rows.map(function (e) {
        const t = TYPE_MAP[e.type] || { t: e.label || e.type || "事件", cls: "gray" };
        const ppl = e.people.map(function (x) {
          return '<a class="plink" href="#/person/' + encodeURIComponent(x.id) + '?tab=events">' + esc(x.name) + "</a>";
        }).join("");
        return "<tr>" +
          '<td class="dt">' + esc(e.date || "—") + "</td>" +
          '<td><button class="tag ' + t.cls + '" data-type="' + esc(e.type) + '">' + esc(t.t) + "</button></td>" +
          '<td><b>' + esc(e.title || "—") + "</b>" + (e.detail ? '<span class="mini gray sub">' + esc(e.detail) + "</span>" : "") + "</td>" +
          '<td><div class="ppl">' + (ppl || '<span class="mini gray">—</span>') + "</div></td>" +
          '<td class="mini gray" title="' + esc(e.source || "") + '">' + esc(srcShort(e.source) || "—") + "</td></tr>";
      }).join("");
      if (!rows.length) {
        tb.innerHTML = '<tr><td colspan="5"><div class="empty">' +
          (all.length ? "无匹配记录。" : "当前数据无记录。") +
          "</div></td></tr>";
      }
      [].forEach.call(tb.querySelectorAll("[data-type]"), function (b) {
        b.onclick = function () {
          S.type = b.getAttribute("data-type");
          location.hash = U.hashFor("events", { type: S.type, person: S.pid, q: S.q });
        };
      });
      if (U.adaptTables) U.adaptTables(card);
    }
    paint();
  }

  root.SZEvents = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
