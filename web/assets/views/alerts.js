/* 预警中心：按级别分板块；横屏表格、竖屏卡片；顶部两级快筛；筛选写入 URL。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const SECTIONS = [
    { lv: "red", title: "红色 · 逾期或 30 天内", desc: "逾期未完成或 30 天内到期，先处理这些。", empty: "这一级暂时没有" },
    { lv: "amber", title: "橙色 · 31–60 天", desc: "31–60 天内到期，排进近期计划。", empty: "这一级暂时没有" },
    { lv: "yellow", title: "黄色 · 61–90 天", desc: "61–90 天内到期，提前准备检查与材料。", empty: "这一级暂时没有" },
    { lv: "gray", title: "灰色 · 数据缺口", desc: "补数据才能判定，不会误报；先补齐字段再看结论。", empty: "这一级暂时没有" }
  ];
  const LV_KEYS = SECTIONS.map((s) => s.lv);
  const LV_TABS = [{ k: "all", t: "全部" }].concat(SECTIONS.map((s) => ({ k: s.lv, t: U.LEVEL[s.lv].t })));
  const KIND_TABS = [{ k: "all", t: "全部" }].concat(Object.keys(U.KIND).map((k) => ({ k: k, t: U.KIND[k] })));

  /* 横竖屏监听只保留一份，避免路由重绘时重复注册。 */
  let boundMq = null;
  let boundHandler = null;

  function readState(all) {
    const q = U.qs();
    const units = Array.from(new Set(all.map((a) => a.unit).filter(Boolean))).sort();
    let level = q.level || "all";
    if (level !== "all" && LV_KEYS.indexOf(level) < 0) level = "all";
    let kind = q.kind || "all";
    if (kind !== "all" && !U.KIND[kind]) kind = "all";
    let unit = q.unit || "all";
    if (unit !== "all" && units.indexOf(unit) < 0) unit = "all";
    return { level: level, kind: kind, unit: unit, text: q.q || "", units: units };
  }

  function hashFor(st) {
    return U.hashFor("alerts", { level: st.level, kind: st.kind, unit: st.unit, q: st.text });
  }

  function syncHash(st) {
    U.syncHash(hashFor(st));
  }

  function hay(a) {
    return [a.who, a.grade, a.unit, a.topic, a.clause, a.ruleId, a.evidence]
      .map((x) => x || "").join(" ").toLowerCase();
  }

  /* skip 用于计算某一维度的分面计数：忽略该维度自身的筛选。 */
  function matches(a, st, skip) {
    if (skip !== "level" && st.level !== "all" && a.level !== st.level) return false;
    if (skip !== "kind" && st.kind !== "all" && a.kind !== st.kind) return false;
    if (skip !== "unit" && st.unit !== "all" && a.unit !== st.unit) return false;
    if (skip !== "text" && st.text && hay(a).indexOf(st.text.toLowerCase()) < 0) return false;
    return true;
  }

  function byDays(a, b) {
    const av = a.days === null || a.days === undefined ? 99999 : a.days;
    const bv = b.days === null || b.days === undefined ? 99999 : b.days;
    if (av !== bv) return av - bv;
    return String(a.who || "").localeCompare(String(b.who || ""), "zh");
  }

  function dayClass(a) {
    if (a.days === null || a.days === undefined) return "gray";
    if (a.days < 0) return "red";
    return U.LEVEL[a.level] ? a.level : "gray";
  }

  function gapReason(a) {
    if (a.needs) return "缺 " + a.needs;
    return a.evidence || "字段缺失，无法判定";
  }

  function daysHtml(a) {
    if (a.days === null || a.days === undefined) {
      if (a.level === "gray") {
        const reason = gapReason(a);
        return '<span class="chip gray">数据缺口</span>' +
          '<span class="mini" title="' + U.esc(reason) + '"> ' + U.esc(clip(reason, 36)) + "</span>";
      }
      return '<span class="mini">—</span>';
    }
    return '<span class="chip ' + dayClass(a) + '">' + U.esc(U.daysText(a.days)) + "</span>";
  }

  function clip(s, n) {
    const t = String(s || "").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n) + "…" : t;
  }

  function alertCard(a) {
    const n = U.el("div", "ac " + a.level);
    n.innerHTML =
      '<div class="who">' + U.esc(a.who) +
      (a.unit ? ' <span class="chip navy">' + U.esc(a.unit) + "</span>" : "") +
      (a.grade ? " <small>" + U.esc(a.grade) + "</small>" : "") +
      "</div>" +
      '<div class="tp">' + U.esc(a.topic) + "</div>" +
      '<div class="mt">' + (a.clause ? U.clauseTag(a.clause) : "") +
      (a.confidence === "doubt" ? U.doubtTag() : "") +
      '<span class="days">' + daysHtml(a) + "</span></div>";
    if (a.level === "gray" && (a.days === null || a.days === undefined)) {
      const days = n.querySelector(".days");
      if (days) {
        days.style.whiteSpace = "normal";
        days.style.textAlign = "right";
      }
    }
    n.onclick = () => U.alertDrawer(a);
    return n;
  }

  function alertTable(list) {
    const box = U.el("div", "tblwrap");
    /* 不设固定高度、不内部纵向滚动：整页滚动即可。 */
    box.style.maxHeight = "none";
    box.style.overflowY = "visible";
    box.style.overflowX = "auto";

    const tbl = U.el("table", "tbl");
    tbl.style.tableLayout = "fixed";
    tbl.innerHTML = "<thead><tr>" +
      '<th style="width:64px">姓名</th><th style="width:64px">班组</th><th style="width:104px">阶段</th>' +
      "<th>事项</th>" +
      '<th style="width:86px">条款</th><th style="width:96px">到期</th><th style="width:104px">剩余天数</th>' +
      "<th>动作摘要</th></tr></thead>";
    const tb = U.el("tbody");
    list.forEach((a) => {
      const tr = U.el("tr");
      tr.style.cursor = "pointer";
      tr.title = "点击查看依据与下一步";
      tr.innerHTML =
        "<td><b>" + U.esc(a.who) + "</b></td>" +
        "<td>" + U.esc(a.unit || "—") + "</td>" +
        "<td>" + U.esc(a.grade || "—") + "</td>" +
        '<td title="' + U.esc(a.topic || "") + '">' + U.esc(a.topic) +
        (a.confidence === "doubt" ? " " + U.doubtTag() : "") + "</td>" +
        '<td class="c">' + (a.clause ? U.clauseTag(a.clause) : "—") + "</td>" +
        "<td>" + U.esc(a.due || "—") + "</td>" +
        "<td>" + daysHtml(a) + "</td>" +
        '<td title="' + U.esc(a.action || "") + '">' + U.esc(clip(a.action, 56)) + "</td>";
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => {
        const td = tr.children[i];
        if (!td) return;
        td.style.whiteSpace = "nowrap";
        td.style.overflow = "hidden";
        td.style.textOverflow = "ellipsis";
      });
      tr.onclick = () => U.alertDrawer(a);
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    /* 本页表格不吸顶，避免和固定顶栏叠在一起；短列不换行。 */
    [].slice.call(tbl.querySelectorAll("thead th")).forEach((th) => {
      th.style.position = "static";
      th.style.whiteSpace = "nowrap";
      th.style.overflow = "hidden";
      th.style.textOverflow = "ellipsis";
    });
    box.appendChild(tbl);
    return box;
  }

  function section(def, list, portrait) {
    const sec = U.el("div", "card");
    const h = U.el("header");
    h.style.flexWrap = "wrap";
    h.innerHTML = '<span class="adot ' + def.lv + '"></span>' +
      "<h3>" + U.esc(def.title) + "</h3>" +
      '<span class="mini">' + list.length + " 条</span>" +
      '<span class="hint">' + U.esc(def.desc) + "</span>";
    sec.appendChild(h);

    if (!list.length) {
      sec.appendChild(U.el("div", "empty", def.empty));
      return sec;
    }

    const body = U.el("div", "body");
    if (portrait) {
      const grid = U.el("div", "sbg");
      /* v2.css 的 .sbg 固定 minmax(300px)，320px 窄屏会横向溢出；这里用 min() 兜底。 */
      grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(min(100%, 300px), 1fr))";
      list.forEach((a) => grid.appendChild(alertCard(a)));
      body.appendChild(grid);
    } else {
      body.appendChild(alertTable(list));
    }
    sec.appendChild(body);
    return sec;
  }

  function bindOrientation(host, ctx, media) {
    if (boundMq && boundHandler) {
      boundMq.removeEventListener("change", boundHandler);
    }
    boundMq = null;
    boundHandler = null;
    if (!media || !media.addEventListener) return;

    const mq = media;
    const handler = () => {
      /* app2 切屏时也会整页重排；延后一拍，若本视图已被替换就不再重复渲染。 */
      setTimeout(() => {
        if (!host.isConnected) {
          mq.removeEventListener("change", handler);
          if (boundMq === mq && boundHandler === handler) {
            boundMq = null;
            boundHandler = null;
          }
          return;
        }
        render(host, ctx); // 独立使用时的兜底：横屏表格 ↔ 竖屏卡片
      }, 0);
    };
    boundMq = mq;
    boundHandler = handler;
    mq.addEventListener("change", handler);
  }

  function render(host, ctx) {
    const all = (ctx.alerts || []).slice();
    const st = readState(all);
    const media = root.matchMedia ? root.matchMedia("(orientation: portrait)") : null;
    const portrait = media ? media.matches : (root.innerHeight >= root.innerWidth);
    const lvBtns = {};
    const kindBtns = {};
    let current = [];

    host.innerHTML = "";

    /* ---------- 顶部快筛：第一行级别，第二行类别，第三行检索/班组/计数/导出 ---------- */
    const bar = U.el("div", "filters");
    bar.style.flexDirection = "column";
    bar.style.alignItems = "stretch";

    const lvRow = U.el("div", "stabs");
    lvRow.style.marginLeft = "0";
    lvRow.style.maxWidth = "none";
    lvRow.style.justifyContent = "flex-start";
    LV_TABS.forEach((d) => {
      const b = U.el("button", "stab" + (st.level === d.k ? " on" : ""), U.esc(d.t) + " <b>0</b>");
      b.onclick = () => { if (!host.isConnected) return; st.level = d.k; apply(); };
      lvBtns[d.k] = b;
      lvRow.appendChild(b);
    });
    bar.appendChild(lvRow);

    const kindRow = U.el("div");
    kindRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
    KIND_TABS.forEach((d) => {
      const b = U.el("button", "fchip" + (st.kind === d.k ? " on" : ""), U.esc(d.t));
      b.onclick = () => { if (!host.isConnected) return; st.kind = d.k; apply(); };
      kindBtns[d.k] = b;
      kindRow.appendChild(b);
    });
    bar.appendChild(kindRow);

    const ctlRow = U.el("div");
    ctlRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";

    const search = U.el("input");
    search.type = "search";
    search.placeholder = "搜姓名 / 事项 / 条款 / 依据";
    search.value = st.text;
    let timer = null;
    search.oninput = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!host.isConnected) return;
        st.text = search.value.trim();
        apply();
      }, 260);
    };
    ctlRow.appendChild(search);

    const usel = U.el("select");
    usel.innerHTML = '<option value="all">全部班组</option>' + st.units.map((u) =>
      '<option value="' + U.esc(u) + '">' + U.esc(u) + "组</option>").join("");
    usel.value = st.unit;
    usel.onchange = () => { if (!host.isConnected) return; st.unit = usel.value; apply(); };
    ctlRow.appendChild(usel);

    ctlRow.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    ctlRow.appendChild(cnt);

    const reset = U.el("button", "btn ghost", "清除筛选");
    reset.onclick = () => {
      if (!host.isConnected) return;
      st.level = "all"; st.kind = "all"; st.unit = "all"; st.text = "";
      search.value = ""; usel.value = "all";
      apply();
    };
    ctlRow.appendChild(reset);

    const exp = U.el("button", "btn", "导出 CSV");
    exp.onclick = () => download("预警清单-" + new Date().toISOString().slice(0, 10) + ".csv", csv(current));
    ctlRow.appendChild(exp);
    bar.appendChild(ctlRow);
    host.appendChild(bar);

    const body = U.el("div", "grid");
    body.style.marginTop = "14px";
    body.style.gap = "14px";
    host.appendChild(body);

    function refreshCounts() {
      const base = all.filter((a) => matches(a, st, "level"));
      LV_TABS.forEach((d) => {
        const n = d.k === "all" ? base.length : base.filter((a) => a.level === d.k).length;
        lvBtns[d.k].innerHTML = U.esc(d.t) + " <b>" + n + "</b>";
      });
    }

    function apply() {
      current = all.filter((a) => matches(a, st));
      refreshCounts();
      LV_TABS.forEach((d) => { lvBtns[d.k].classList.toggle("on", st.level === d.k); });
      KIND_TABS.forEach((d) => { kindBtns[d.k].classList.toggle("on", st.kind === d.k); });
      cnt.textContent = "命中 " + current.length + " 条 / 共 " + all.length + " 条";
      const filtered = st.level !== "all" || st.kind !== "all" || st.unit !== "all" || !!st.text;
      reset.style.display = filtered ? "" : "none";
      syncHash(st);

      body.innerHTML = "";
      if (!current.length && filtered) {
        /* 全被筛空：给一个能一键回到全量的空态，而不是四个空分栏 */
        const c = U.el("div", "card");
        const e = U.el("div", "empty", "没有符合条件的预警");
        e.style.padding = "34px 16px";
        const b = U.el("button", "btn", "清除筛选，看全部");
        b.style.marginTop = "12px";
        b.onclick = () => { if (!host.isConnected) return; st.level = "all"; st.kind = "all"; st.unit = "all"; st.text = ""; search.value = ""; usel.value = "all"; apply(); };
        e.appendChild(b);
        c.appendChild(e);
        body.appendChild(c);
        return;
      }
      const shown = SECTIONS.filter((s) => st.level === "all" || s.lv === st.level);
      shown.forEach((def) => {
        const list = current.filter((a) => a.level === def.lv).sort(byDays);
        body.appendChild(section(def, list, portrait));
      });
    }

    apply();
    bindOrientation(host, ctx, media);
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

  root.SZAlerts = { render };
})(typeof globalThis !== "undefined" ? globalThis : this);



