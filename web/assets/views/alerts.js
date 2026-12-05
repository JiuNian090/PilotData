/* 预警中心：按业务类别分板块、类别内按级别；类别总览 + 明细；横屏表格、竖屏卡片；筛选写入 URL。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const SECTIONS = [
    { lv: "red", title: "红色 · 逾期或 30 天内", empty: "无记录" },
    { lv: "amber", title: "橙色 · 31–60 天", empty: "无记录" },
    { lv: "yellow", title: "黄色 · 61–90 天", empty: "无记录" },
    { lv: "gray", title: "灰色 · 数据缺口", empty: "无记录" }
  ];
  const LV_KEYS = SECTIONS.map((s) => s.lv);
  const LV_TABS = [{ k: "all", t: "全部" }].concat(SECTIONS.map((s) => ({ k: s.lv, t: U.LEVEL[s.lv].t })));
  const KIND_TABS = [{ k: "all", t: "全部" }].concat(Object.keys(U.KIND).map((k) => ({ k: k, t: U.KIND[k] })));

  /* 先按“业务类别”归堆，再在类别内按剩余天数排。
     这样“哪一类、哪些人、缺什么”一眼能看到，而不是红橙黄灰全混在一起。 */
  const CATS = [
    {
      k: "cred", t: "资质", tone: "navy",
      desc: "体检、英语、复训、应急、危险品、安保等",
      empty: "无记录或均在有效期内",
      test: (a) => /^(MED|EN_|PROF|RECURRENT|EMERG|DG_|SEC_|SEASON|CRM_|PBN|PASS_|TRI_|CAP_YEAR)/.test(a.ruleId || "")
    },
    {
      k: "exp", t: "飞行经历", tone: "amber",
      desc: "90 天 3 起落、A1 月度 10 小时、机长 180 天航线",
      empty: "无记录或字段缺失",
      test: (a) => /^(LDG_90D|FLT_)/.test(a.ruleId || "")
    },
    {
      k: "prog", t: "检查与晋升", tone: "yellow",
      desc: "阶段硬性项、分控线、升级次数、教员更新",
      empty: "无未达标项",
      test: (a) => /^(ITEM_|CP_|CAP_|UPG_|TEACHER_)/.test(a.ruleId || "")
    },
    {
      k: "risk", t: "风险与管控", tone: "red",
      desc: "整改逾期、重点人员退出、检查计划到期",
      empty: "无到期事项",
      test: (a) => /^(RECTIFY|FOCUS|CHECKPLAN)/.test(a.ruleId || "")
    },
    {
      k: "data", t: "数据字段", tone: "gray",
      desc: "出生日期、英语到期、阶段起始、状态",
      empty: "无缺失字段记录",
      test: (a) => a.level === "gray" || /^(MISS_|STALE_|STATUS_|AGE_BROKEN)/.test(a.ruleId || "")
    }
  ];
  const CAT_TABS = [{ k: "all", t: "全部类别" }].concat(CATS.map((c) => ({ k: c.k, t: c.t })));
  function catOf(a) {
    if (a.level === "gray") return "data";
    for (let i = 0; i < CATS.length; i++) if (CATS[i].test(a)) return CATS[i].k;
    return "data";
  }
  function catDef(k) { return CATS.filter((c) => c.k === k)[0] || CATS[CATS.length - 1]; }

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
    let cat = q.cat || "all";
    if (cat !== "all" && CAT_TABS.every((c) => c.k !== cat)) cat = "all";
    let unit = q.unit || "all";
    if (unit !== "all" && units.indexOf(unit) < 0) unit = "all";
    return { level: level, kind: kind, cat: cat, unit: unit, text: q.q || "", pid: q.pid || "", units: units };
  }

  function hashFor(st) {
    return U.hashFor("alerts", { level: st.level, kind: st.kind, cat: st.cat, unit: st.unit, q: st.text, pid: st.pid });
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
    if (skip !== "cat" && st.cat !== "all" && catOf(a) !== st.cat) return false;
    if (skip !== "unit" && st.unit !== "all" && a.unit !== st.unit) return false;
    if (skip !== "text" && st.text && hay(a).indexOf(st.text.toLowerCase()) < 0) return false;
    if (skip !== "pid" && st.pid && String(a.pid) !== String(st.pid)) return false;
    return true;
  }

  function byDays(a, b) {
    const av = a.days === null || a.days === undefined ? 99999 : a.days;
    const bv = b.days === null || b.days === undefined ? 99999 : b.days;
    if (av !== bv) return av - bv;
    return String(a.who || "").localeCompare(String(b.who || ""), "zh");
  }
  const LV_ORDER = { red: 0, amber: 1, yellow: 2, gray: 3 };
  function bySeverity(a, b) {
    const la = LV_ORDER[a.level] === undefined ? 9 : LV_ORDER[a.level];
    const lb = LV_ORDER[b.level] === undefined ? 9 : LV_ORDER[b.level];
    if (la !== lb) return la - lb;
    return byDays(a, b);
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

    const tbl = U.el("table", "tbl alerts");
    tbl.style.tableLayout = "fixed";
    tbl.innerHTML = "<thead><tr>" +
      '<th style="width:66px">级别</th><th style="width:64px">姓名</th><th style="width:76px">班组</th><th style="width:140px">阶段</th>' +
      "<th>事项</th>" +
      '<th style="width:132px">条款</th><th style="width:88px">到期</th><th style="width:96px">剩余天数</th>' +
      '<th style="width:210px">动作摘要</th></tr></thead>';
    const tb = U.el("tbody");
    list.forEach((a) => {
      const tr = U.el("tr");
      tr.style.cursor = "pointer";
      tr.title = "查看判定依据";
      tr.innerHTML =
        '<td><span class="adot ' + U.esc(a.level) + '"></span> ' + U.esc((U.LEVEL[a.level] && U.LEVEL[a.level].t) || a.level) + "</td>" +
        "<td><b>" + U.esc(a.who) + "</b></td>" +
        "<td>" + U.esc(a.unit || "—") + "</td>" +
        "<td>" + U.esc(a.grade || "—") + "</td>" +
        '<td title="' + U.esc(a.topic || "") + '">' + U.esc(a.topic) +
        (a.confidence === "doubt" ? " " + U.doubtTag() : "") + "</td>" +
        '<td class="c">' + (a.clause ? U.clauseTag(a.clause) : "—") + "</td>" +
        "<td>" + U.esc(a.due || "—") + "</td>" +
        "<td>" + daysHtml(a) + "</td>" +
        '<td title="' + U.esc(a.action || "") + '"><span class="act">' + U.esc(a.action || "—") + "</span></td>";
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

  function levelCounts(list) {
    const c = { red: 0, amber: 0, yellow: 0, gray: 0 };
    list.forEach((a) => { if (c[a.level] !== undefined) c[a.level]++; });
    return c;
  }

  /* 级别数量：零值显示短横线，非零显示同色数字球 */
  function lvBall(n, lv) {
    if (!n) return '<span class="lvnb">\u2014</span>';
    return '<span class="lvball ' + lv + '">' + n + "</span>";
  }

  function summaryCard(list, onPick) {
    const c = U.el("div", "card");
    const h = U.el("header");
    h.innerHTML = "<div><h3>类别总览</h3></div>";
    c.appendChild(h);
    const body = U.el("div", "body");
    const box = U.el("div", "tblwrap");
    const tbl = U.el("table", "tbl");
    tbl.innerHTML = "<thead><tr><th>类别</th><th>条数</th><th>涉及人数</th><th>红</th><th>橙</th><th>黄</th><th>灰</th><th>主要事项</th></tr></thead>";
    const tb = U.el("tbody");
    CATS.forEach((def) => {
      const rows = list.filter((a) => catOf(a) === def.k);
      const lc = levelCounts(rows);
      const people = new Set(rows.map((a) => a.pid || a.who)).size;
      const topics = {};
      rows.forEach((a) => { topics[a.topic] = (topics[a.topic] || 0) + 1; });
      const top = Object.keys(topics).sort((a, b) => topics[b] - topics[a]).slice(0, 3)
        .map((t) => t + " " + topics[t]).join(" · ");
      const tr = U.el("tr");
      tr.style.cursor = "pointer";
      tr.innerHTML = "<td><b>" + U.esc(def.t) + "</b></td>" +
        "<td><b>" + rows.length + "</b></td><td>" + (rows.length ? people : "—") + "</td>" +
        '<td class="c">' + lvBall(lc.red, "red") + "</td>" +
        '<td class="c">' + lvBall(lc.amber, "amber") + "</td>" +
        '<td class="c">' + lvBall(lc.yellow, "yellow") + "</td>" +
        '<td class="c">' + lvBall(lc.gray, "gray") + "</td>" +
        '<td title="' + U.esc(def.desc) + '">' + U.esc(clip(top || def.empty || def.desc, 72)) + "</td>";
      tr.onclick = () => onPick(def.k);
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    box.appendChild(tbl);
    body.appendChild(box);
    c.appendChild(body);
    return c;
  }

  function sectionCat(def, list, portrait) {
    const sec = U.el("div", "card");
    const h = U.el("header");
    h.style.flexWrap = "wrap";
    const lc = levelCounts(list);
    const people = new Set(list.map((a) => a.pid || a.who)).size;
    h.innerHTML = '<span class="adot ' + (def.tone || "navy") + '"></span>' +
      "<h3>" + U.esc(def.t) + "</h3>" +
      '<span class="mini">' + list.length + " 条 · " + people + " 人</span>" +
      (lc.red ? '<span class="tag red">红 ' + lc.red + "</span>" : "") +
      (lc.amber ? '<span class="tag amber">橙 ' + lc.amber + "</span>" : "") +
      (lc.gray ? '<span class="tag gray">灰 ' + lc.gray + "</span>" : "");
    sec.appendChild(h);

    if (!list.length) {
      sec.appendChild(U.el("div", "empty", def.empty || "无记录"));
      return sec;
    }

    const body = U.el("div", "body");
    if (portrait) {
      const grid = U.el("div", "sbg");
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
    const catBtns = {};
    let current = [];

    host.innerHTML = "";

    /* ---------- 顶部快筛：级别 → 检索/班组/导出；类别与类型收进“分类筛选” ---------- */
    const bar = U.el("div", "filters");
    bar.style.flexDirection = "column";
    bar.style.alignItems = "stretch";

    const lvRow = U.el("div", "stabs");
    lvRow.style.marginLeft = "0";
    lvRow.style.maxWidth = "none";
    lvRow.style.justifyContent = "flex-start";
    lvRow.appendChild(U.el("span", "flabel", "级别"));
    LV_TABS.forEach((d) => {
      const b = U.el("button", "stab" + (st.level === d.k ? " on" : ""), U.esc(d.t) + " <b>0</b>");
      b.onclick = () => { if (!host.isConnected) return; st.level = d.k; apply(); };
      lvBtns[d.k] = b;
      lvRow.appendChild(b);
    });
    bar.appendChild(lvRow);

    const catRow = U.el("div", "catrow");
    catRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
    catRow.appendChild(U.el("span", "flabel", "类别"));
    CAT_TABS.forEach((d) => {
      const b = U.el("button", "fchip" + (st.cat === d.k ? " on" : ""), U.esc(d.t) + " <b>0</b>");
      b.onclick = () => { if (!host.isConnected) return; st.cat = d.k; apply(); };
      catBtns[d.k] = b;
      catRow.appendChild(b);
    });

    const kindRow = U.el("div", "kindrow");
    kindRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
    kindRow.appendChild(U.el("span", "flabel", "类型"));
    KIND_TABS.forEach((d) => {
      const b = U.el("button", "fchip" + (st.kind === d.k ? " on" : ""), U.esc(d.t));
      b.onclick = () => { if (!host.isConnected) return; st.kind = d.k; apply(); };
      kindBtns[d.k] = b;
      kindRow.appendChild(b);
    });

    const adv = U.el("details", "advf");
    const advSum = U.el("summary", null, "分类筛选");
    adv.appendChild(advSum);
    adv.appendChild(catRow);
    adv.appendChild(kindRow);
    bar.appendChild(adv);

    const ctlRow = U.el("div");
    ctlRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";

    const search = U.el("input");
    search.type = "search";
    search.placeholder = "姓名 / 事项 / 条款 / 依据";
    search.setAttribute("aria-label", "搜索姓名、事项、条款或依据");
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

    if (st.pid) {
      const one = all.find((a) => String(a.pid) === String(st.pid));
      const chip = U.el("button", "fchip on", "姓名：" + U.esc((one && one.who) || st.pid) + " ×");
      chip.title = "清除人员筛选";
      chip.onclick = () => { if (!host.isConnected) return; st.pid = ""; apply(); };
      ctlRow.appendChild(chip);
    }

    const usel = U.el("select");
    usel.setAttribute("aria-label", "按班组筛选");
    usel.innerHTML = '<option value="all">全部班组</option>' + st.units.map((u) =>
      '<option value="' + U.esc(u) + '">' + U.esc(u) + "组</option>").join("");
    usel.value = st.unit;
    usel.onchange = () => { if (!host.isConnected) return; st.unit = usel.value; apply(); };
    ctlRow.appendChild(usel);

    ctlRow.appendChild(U.el("span", "sp"));
    const cnt = U.el("span", "cnt", "");
    cnt.setAttribute("aria-live", "polite");
    ctlRow.appendChild(cnt);

    const reset = U.el("button", "btn ghost", "清除筛选");
    reset.onclick = () => {
      if (!host.isConnected) return;
      st.level = "all"; st.kind = "all"; st.cat = "all"; st.unit = "all"; st.text = ""; st.pid = "";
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
      const baseCat = all.filter((a) => matches(a, st, "cat"));
      CAT_TABS.forEach((d) => {
        const n = d.k === "all" ? baseCat.length : baseCat.filter((a) => catOf(a) === d.k).length;
        catBtns[d.k].innerHTML = U.esc(d.t) + " <b>" + n + "</b>";
      });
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
      CAT_TABS.forEach((d) => { catBtns[d.k].classList.toggle("on", st.cat === d.k); });
      cnt.textContent = current.length === all.length
        ? all.length + " 条"
        : current.length + " / " + all.length + " 条";
      advSum.textContent = "分类筛选" + ((st.cat !== "all" || st.kind !== "all") ? " · 已选" : "");
      const filtered = st.level !== "all" || st.kind !== "all" || st.cat !== "all" || st.unit !== "all" || !!st.text || !!st.pid;
      reset.style.display = filtered ? "" : "none";
      syncHash(st);

      body.innerHTML = "";
      if (!current.length && filtered) {
        /* 全被筛空：给一个能一键回到全量的空态 */
        const c = U.el("div", "card");
        const e = U.el("div", "empty", "无匹配记录");
        e.style.padding = "34px 16px";
        const b = U.el("button", "btn", "清除筛选");
        b.style.marginTop = "12px";
        b.onclick = () => { if (!host.isConnected) return; st.level = "all"; st.kind = "all"; st.cat = "all"; st.unit = "all"; st.text = ""; st.pid = ""; search.value = ""; usel.value = "all"; apply(); };
        e.appendChild(b);
        c.appendChild(e);
        body.appendChild(c);
        return;
      }

      const pick = (k) => { if (!host.isConnected) return; st.cat = k; apply(); };
      const shown = st.cat === "all"
        ? CATS.filter((def) => current.some((a) => catOf(a) === def.k))
        : [catDef(st.cat)];
      body.appendChild(summaryCard(all.filter((a) => matches(a, st, "cat")), pick));
      const limit = st.limit || (U.isNarrow && U.isNarrow() ? 10 : 100000);
      shown.forEach((def) => {
        const list = current.filter((a) => catOf(a) === def.k).sort(bySeverity);
        body.appendChild(sectionCat(def, list.slice(0, limit), portrait));
        if (list.length > limit) {
          const more = U.el("button", "btn ghost morebtn", "显示更多（剩余 " + (list.length - limit) + " 条）");
          more.style.margin = "10px 0 0";
          more.onclick = function () { if (!host.isConnected) return; st.limit = limit + 20; apply(); };
          body.appendChild(more);
        }
      });
      if (U.adaptTables) U.adaptTables(host);
    }

    apply();
    bindOrientation(host, ctx, media);
  }

  function csv(alerts) {
    const head = ["类别", "级别", "姓名", "员工号", "技术等级", "班组", "事项", "到期日", "剩余天数", "条款", "规则", "依据摘要", "建议动作"];
    const lines = [head.join(",")];
    alerts.forEach((a) => {
      const r = [catDef(catOf(a)).t, U.LEVEL[a.level] ? U.LEVEL[a.level].t : a.level, a.who, a.empNo || "", a.grade || "", a.unit || "",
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
