/* 预警中心：四级分列、可筛选、可下钻、可导出。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const COLS = [
    { lv: "red", t: "红色 · 逾期 / 30 天内" },
    { lv: "amber", t: "橙色 · 31–60 天" },
    { lv: "yellow", t: "黄色 · 61–90 天" },
    { lv: "gray", t: "灰色 · 数据缺口" }
  ];

  function qs() {
    const h = location.hash || "";
    const i = h.indexOf("?");
    const o = {};
    if (i < 0) return o;
    h.slice(i + 1).split("&").forEach((kv) => {
      if (!kv) return;
      const [k, v] = kv.split("=");
      o[decodeURIComponent(k)] = decodeURIComponent(v || "");
    });
    return o;
  }
  function setQ(o) {
    const parts = Object.keys(o).filter((k) => o[k] && o[k] !== "all").map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(o[k]));
    location.hash = "#/alerts" + (parts.length ? "?" + parts.join("&") : "");
  }

  function csv(alerts) {
    const head = ["级别", "姓名", "员工号", "技术等级", "班组", "事项", "到期日", "剩余天数", "条款", "规则", "依据摘要", "建议动作"];
    const lines = [head.join(",")];
    alerts.forEach((a) => {
      const r = [U.LEVEL[a.level] ? U.LEVEL[a.level].t : a.level, a.who, a.empNo || "", a.grade || "", a.unit || "",
        a.topic, a.due || "", a.days === null || a.days === undefined ? "" : a.days, a.clause, a.ruleId,
        (a.evidence || "").replace(/\s+/g, " "), (a.action || "").replace(/\s+/g, " ")];
      lines.push(r.map((x) => {
        const s = String(x === null || x === undefined ? "" : x);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(","));
    });
    return lines.join("\r\n");
  }
  function download(name, text) {
    const blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" });
    const a = U.el("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  function card(a) {
    const n = U.el("div", "ac " + a.level);
    n.innerHTML =
      '<div class="who">' + U.esc(a.who) + ' <small>' + U.esc(a.grade || "") + (a.unit ? " · " + U.esc(a.unit) + "组" : "") + "</small></div>" +
      '<div class="tp">' + U.esc(a.topic) + "</div>" +
      '<div class="mt">' + U.clauseTag(a.clause) +
      (a.confidence === "doubt" ? U.doubtTag() : "") +
      '<span class="days' + (a.days < 0 ? " neg" : "") + '">' + U.esc(U.daysText(a.days)) + "</span></div>";
    n.onclick = () => U.alertDrawer(a);
    return n;
  }

  function render(root, ctx) {
    const all = (ctx.alerts || []).slice();
    const q = qs();
    const st = {
      level: q.level || "all",
      kind: q.kind || "all",
      unit: q.unit || "all",
      text: q.q || ""
    };
    const units = Array.from(new Set(all.map((a) => a.unit).filter(Boolean))).sort();

    const bar = U.el("div", "filters");
    const lvDefs = [["all", "全部"], ["red", "红"], ["amber", "橙"], ["yellow", "黄"], ["gray", "灰"]];
    lvDefs.forEach(([k, t]) => {
      const b = U.el("button", "fchip" + (k === st.level ? " on" : "") + (k !== "all" ? " " + k : ""), t +
        (k !== "all" ? ' <span style="opacity:.75">' + all.filter((a) => a.level === k).length + "</span>" : ""));
      b.onclick = () => setQ(Object.assign({}, st, { level: k }));
      bar.appendChild(b);
    });
    const ksel = U.el("select");
    ksel.innerHTML = '<option value="all">全部类别</option>' + Object.keys(U.KIND).map((k) =>
      '<option value="' + k + '">' + U.KIND[k] + "</option>").join("");
    ksel.value = st.kind;
    ksel.onchange = () => setQ(Object.assign({}, st, { kind: ksel.value }));
    bar.appendChild(ksel);

    const usel = U.el("select");
    usel.innerHTML = '<option value="all">全部班组</option>' + units.map((u) =>
      '<option value="' + U.esc(u) + '">' + U.esc(u) + "组</option>").join("");
    usel.value = st.unit;
    usel.onchange = () => setQ(Object.assign({}, st, { unit: usel.value }));
    bar.appendChild(usel);

    const search = U.el("input");
    search.type = "search";
    search.placeholder = "搜姓名 / 事项 / 条款";
    search.value = st.text;
    let timer = null;
    search.oninput = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setQ(Object.assign({}, st, { q: search.value.trim() })), 260);
    };
    bar.appendChild(search);

    const matched = all.filter((a) => {
      if (st.level !== "all" && a.level !== st.level) return false;
      if (st.kind !== "all" && a.kind !== st.kind) return false;
      if (st.unit !== "all" && a.unit !== st.unit) return false;
      if (st.text) {
        const hay = (a.who + " " + a.topic + " " + a.clause + " " + (a.evidence || "")).toLowerCase();
        if (hay.indexOf(st.text.toLowerCase()) < 0) return false;
      }
      return true;
    });

    bar.appendChild(U.el("span", "sp"));
    bar.appendChild(U.el("span", "cnt", "命中 " + matched.length + " 条 / 共 " + all.length + " 条"));
    const exp = U.el("button", "btn", "导出 CSV");
    exp.onclick = () => download("预警清单-" + new Date().toISOString().slice(0, 10) + ".csv", csv(matched));
    bar.appendChild(exp);

    root.appendChild(bar);

    const kb = U.el("div", "kanban");
    kb.style.marginTop = "14px";
    COLS.forEach((c) => {
      const col = U.el("div", "col");
      const h = U.el("header");
      h.innerHTML = U.levelTag(c.lv) +
        '<span class="n">' + matched.filter((a) => a.level === c.lv).length + "</span>";
      col.appendChild(h);
      const cl = U.el("div", "cl");
      const list = matched.filter((a) => a.level === c.lv)
        .sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
      if (!list.length) cl.appendChild(U.el("div", "empty", "—"));
      list.forEach((a) => cl.appendChild(card(a)));
      col.appendChild(cl);
      kb.appendChild(col);
    });
    root.appendChild(kb);
  }

  root.SZAlerts = { render };
})(typeof globalThis !== "undefined" ? globalThis : this);
