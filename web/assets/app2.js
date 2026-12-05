/* 应用外壳：导航、路由、数据与规则页、无数据时的加载与导入遮罩。
   数据只来自 window.DATA（boot.js 或 data.js），本文件不做任何联网。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  /* 侧栏按“任务 + 阶段顺序”分组；每个二级入口是独立页面，
     不再把同类页面塞进一个 hub。旧 hub 地址仍可跳转到对应独立页。 */
  const NAV = [
    { g: "今日工作", hint: "先看今天要处理的", items: [
      { k: "overview", t: "总览", ic: "◎", d: "今日运行、人员结构、资质与经历缺口", kw: "总览 概览 今日 结构 缺口" },
      { k: "alerts", t: "预警中心", ic: "⚠", d: "红橙黄灰分级，点条目看规则依据", kw: "到期 预警 红橙 处理" },
      { k: "audit", t: "审班提示", ic: "✈", d: "航班审班、机组搭配与风险提示", kw: "航班 机组 审班 搭配" }
    ] },
    { g: "人员", hint: "从名册到资质、到期、健康", items: [
      { k: "people", t: "人员名册", ic: "☰", d: "全员档案 · 筛选 · 导出", kw: "人员 名册 档案 找人" },
      { k: "quals", t: "资质矩阵", ic: "▦", d: "九类运行资质 × 人 · 缺口", kw: "资质 矩阵 九类 缺口" },
      { k: "creds", t: "资质到期", ic: "◷", d: "人 × 资质 · 30/60/90 天 · 证据", kw: "到期 临期 30 60 90 证据" },
      { k: "health", t: "健康与体检", ic: "♥", d: "BMI · 血压 · 月度填报", kw: "健康 体检 BMI 血压" }
    ] },
    { g: "成长路径", hint: "按阶段顺序：副驾驶 → 机长 → 左座 → 升级 → 教员", items: [
      { k: "lifecycle", t: "全生命周期", ic: "⇢", d: "阶段 → 下一站 → 卡点 → 动作", kw: "成长 生命周期 规划 卡点" },
      { k: "fo", t: "副驾驶晋升", ic: "①", d: "A1 → A2 → B → C → D → E", kw: "副驾驶 A1 A2 B C D E 晋升" },
      { k: "cap", t: "机长晋升", ic: "★", d: "Z → A → C → D → E → F · 分控线", kw: "机长 Z A C D E F 分控" },
      { k: "seat", t: "左座监控", ic: "◧", d: "左座 250 h / 80 起落", kw: "左座 250 80 起落" },
      { k: "upg", t: "拟升级监控", ic: "↑", d: "晋升次数 · 补充训练", kw: "拟升级 晋升次数 补充训练" },
      { k: "ins", t: "教员资格", ic: "✦", d: "教员等级 · 36 个月更新", kw: "教员 TRI 36 个月" }
    ] },
    { g: "事件与队伍", hint: "检查、谈心、学习、整改", items: [
      { k: "events", t: "事件追踪", ic: "◷", d: "检查 · 谈心 · 学习 · 复盘 · 考核", kw: "检查 谈心 学习 事件 复盘 考核" },
      { k: "team", t: "队伍事务", ic: "▣", d: "重点人员 · 整改 · 工作任务", kw: "重点 整改 任务 队伍" }
    ] },
    { g: "规则与数据", hint: "要求是什么、数据从哪来、质量如何", items: [
      { k: "cycle", t: "全生命周期要求", ic: "◇", d: "14 阶段流程图 · 54 项要求 · 法规依据", kw: "要求 法规 生命周期 流程 180天 课程" },
      { k: "data", t: "数据源与刷新", ic: "⚙", d: "数据从哪来、怎么更新、标准化库", kw: "数据源 刷新 云端 本地 数据库" },
      { k: "quality", t: "数据质量", ic: "◍", d: "规则覆盖 · 事件归属 · 缺哪张表哪一列", kw: "质量 覆盖 缺数据 事件归属" }
    ] }
  ];
  const NAV_FLAT = [];
  const NAV_INDEX = {};
  NAV.forEach(function (g) {
    g.items.forEach(function (it) {
      NAV_FLAT.push(it);
      it.g = g.g;
      it.gHint = g.hint;
      NAV_INDEX[it.k] = it;
    });
  });
  root.SZNav = {
    groups: NAV,
    flat: NAV_FLAT,
    itemOf: function (k) { return NAV_INDEX[k] || null; },
    groupOf: function (k) { return NAV_INDEX[k] ? NAV_INDEX[k].g : ""; },
    titleOf: function (k) { return NAV_INDEX[k] ? NAV_INDEX[k].t : ""; },
    descOf: function (k) { return NAV_INDEX[k] ? NAV_INDEX[k].d : ""; }
  };
  const TITLES = {
    audit: ["审班提示", "只读信息提示 · 不做审批 · 不替代天健/南航智飞"],
    overview: ["预警概览", "分部健康度 · 今日必办"],
    alerts: ["预警中心", "按剩余天数分四级 · 点任一条看依据"],
    people: ["人员名册", "全员档案 · 筛选 · 导出 · 点人进详情"],
    quals: ["资质矩阵", "九类运行资质 × 人 · 到期与缺口"],
    creds: ["资质到期", "人 × 资质 · 30/60/90 天 · 证据列"],
    health: ["健康与体检", "月度 BMI · 血压 · 锻炼/饮酒/抽烟 · 与体检结论相关"],
    lifecycle: ["全生命周期", "阶段 → 下一站 → 卡点 → 下一动作 · 就绪度与 ETA"],
    fo: ["副驾驶晋升", "A1 → A2 → B → C → D → E · 每段差什么"],
    cap: ["机长晋升", "Z → A → C → D → E → F · 分控线与拟升级"],
    ins: ["教员资格", "教员等级 · 带飞学员 · 36 个月更新"],
    upg: ["拟升级监控", "晋升次数 · 还需补充 · 模拟机与本场"],
    seat: ["左座监控", "左座 250 h / 80 起落 · 检查与结果"],
    events: ["事件追踪", "检查 · 谈心 · 学习 · 复盘 · 考核，按人合并去重"],
    team: ["队伍事务", "重点人员 · 整改 · 工作任务"],
    cycle: ["全生命周期要求", "阶段流程图 · 资质/经历/起落/课程 · 法规依据与数据来源"],
    data: ["数据源与刷新", "数据从哪来 · 怎么更新 · 标准化库"],
    quality: ["数据质量", "规则覆盖 · 事件归属 · 资质覆盖 · 缺哪张表哪一列"],
    directory: ["功能目录", "按任务找入口 · 分组大纲 · 每个页面什么时候用"],
    person: ["人员详情", "阶段 · 硬性项 · 预警记录 · 晋升规则"]
  };

  /* 侧栏展开状态只记“用户手动改过哪组”，没记过的组跟随当前页面自动展开 */
  const NAV_OPEN_KEY = "szw5_nav_open_v1";
  function readNavOpen() {
    try { const v = JSON.parse(localStorage.getItem(NAV_OPEN_KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  function saveNavOpen(o) { try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(o)); } catch (e) {} }
  function navBadge(k) {
    const D = root.DATA || {};
    const hot = state.alerts.filter(function (a) { return a.level === "red" || a.level === "amber"; }).length;
    if (k === "alerts") return hot ? { t: hot, hot: true } : null;
    if (k === "people") return D.people && D.people.length ? { t: D.people.length } : null;
    if (k === "creds") {
      const n = (D.people || []).reduce(function (s, p) { return s + (p.credUrgent || 0); }, 0);
      return n ? { t: n, warm: true } : null;
    }
    if (k === "lifecycle") {
      const n = D.planStats ? D.planStats.blocked : 0;
      return n ? { t: n, warm: true } : null;
    }
    if (k === "quality" || k === "cycle") {
      const n = D.ruleCoverage ? D.ruleCoverage.blocked : 0;
      return n ? { t: n, warm: true } : null;
    }
    if (k === "events") {
      const n = (D.people || []).reduce(function (s, p) { return s + ((p.events || []).length ? 1 : 0); }, 0);
      return n ? { t: n } : null;
    }
    return null;
  }

  /* 大纲式导航：分组可折叠、可搜索、当前组自动展开；每个入口带一句“什么时候用” */
  function navTree(view, onPick) {
    const tree = U.el("div", "navtree");
    const opened = readNavOpen();
    let q = "";

    const tools = U.el("div", "navtools");
    const inp = U.el("input", "navsearch");
    inp.type = "search";
    inp.placeholder = "搜功能：资质 / 预警 / 事件";
    inp.setAttribute("aria-label", "搜索功能");
    const exp = U.el("button", "navexp", "展开");
    exp.type = "button";
    tools.appendChild(inp);
    tools.appendChild(exp);
    tree.appendChild(tools);

    const groupsEl = U.el("div", "navgroups");
    tree.appendChild(groupsEl);
    const recs = [];
    NAV.forEach(function (g) {
      const sec = U.el("section", "ng");
      const hd = U.el("button", "ngh");
      hd.type = "button";
      hd.innerHTML = '<span class="car">\u25b8</span><span class="ngt">' + U.esc(g.g) + '</span><span class="ngn">' + g.items.length + "</span>";
      hd.title = g.hint || g.g;
      const list = U.el("div", "ngl");
      const items = [];
      g.items.forEach(function (it) {
        const b = U.el("button", "navi" + (it.k === view ? " on" : ""));
        b.type = "button";
        b.title = it.d || it.t;
        const badge = navBadge(it.k);
        b.innerHTML = '<span class="nic">' + U.esc(it.ic || "\u00b7") + "</span>" +
          '<span class="ntx"><b>' + U.esc(it.t) + '</b><small>' + U.esc(it.d || "") + "</small></span>" +
          (badge ? '<span class="nn' + (badge.hot ? " hot" : badge.warm ? " warm" : "") + '">' + badge.t + "</span>" : "");
        b.onclick = function () { resetScroll(); if (onPick) onPick(); location.hash = "#/" + it.k; };
        list.appendChild(b);
        items.push({ it: it, b: b });
      });
      hd.onclick = function () {
        const isOpen = sec.classList.contains("open");
        sec.classList.toggle("open", !isOpen);
        opened[g.g] = !isOpen;
        saveNavOpen(opened);
        exp.textContent = allOpen() ? "收起" : "展开";
      };
      sec.appendChild(hd);
      sec.appendChild(list);
      groupsEl.appendChild(sec);
      recs.push({ g: g, sec: sec, hd: hd, items: items });
    });

    function allOpen() {
      return recs.every(function (r) { return r.sec.classList.contains("open") || r.sec.hidden; });
    }
    function apply() {
      const query = q.toLowerCase();
      recs.forEach(function (r) {
        let hit = 0;
        r.items.forEach(function (x) {
          const hay = (x.it.t + " " + (x.it.d || "") + " " + (x.it.kw || "") + " " + r.g.g + " " + r.g.hint).toLowerCase();
          const ok = !query || hay.indexOf(query) >= 0;
          x.b.hidden = !ok;
          if (ok) hit++;
        });
        const groupHit = !query || (r.g.g + " " + (r.g.hint || "")).toLowerCase().indexOf(query) >= 0;
        r.sec.hidden = !!query && !hit && !groupHit;
        const auto = query ? true
          : (opened[r.g.g] !== undefined ? !!opened[r.g.g] : r.g.g === (root.SZNav.groupOf(view) || "今日工作"));
        r.sec.classList.toggle("open", auto);
      });
      exp.textContent = allOpen() ? "收起" : "展开";
    }
    inp.oninput = function () { q = inp.value.trim(); apply(); };
    exp.onclick = function () {
      const target = !allOpen();
      recs.forEach(function (r) { r.sec.classList.toggle("open", target); opened[r.g.g] = target; });
      saveNavOpen(opened);
      exp.textContent = target ? "收起" : "展开";
    };
    apply();
    return tree;
  }


  const state = { alerts: [], cat: null, catQ: "", catKind: "all", catLimit: 60 };

  function srcInfo() {
    try { return JSON.parse(localStorage.getItem("szw5_data_src_v1") || "null"); } catch (e) { return null; }
  }

  const DATA_KEY = "szw5_data_v1", SRC_KEY = "szw5_data_src_v1", REP_KEY = "szw5_import_report_v1";
  function hasData() { return !!(root.DATA && root.DATA.people && root.DATA.people.length); }
  function clearLocalData() {
    try { localStorage.removeItem(DATA_KEY); localStorage.removeItem(SRC_KEY); localStorage.removeItem(REP_KEY); } catch (e) {}
  }
  const isLocalFile = location.protocol === "file:";

  /* 数据源显示名：优先本机导入的文件名；回落到构建时记录的原始工作簿名 */
  function srcName() {
    const src = srcInfo();
    if (src && src.name && !/\.js$/i.test(src.name)) return src.name;
    const m = root.DATA && root.DATA.meta && root.DATA.meta.source;
    if (m) return String(m).split(/[\\/]/).pop();
    return src && src.name ? src.name : "\u672a\u5bfc\u5165";
  }

  /* 打印页眉的时间戳（本机时区，精确到分钟） */
  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " +
      p(d.getHours()) + ":" + p(d.getMinutes());
  }

  /* 数据源操作条：切换数据源 / 清除本机数据 / 退出登录 */
  function dataActions() {
    const bar = U.el("div", "dsacts");

    const sw = U.el("button", "btn", "切换数据源");
    sw.title = "回到登录页，重新选择「密码进入」或「选择 Excel 进入」";
    sw.onclick = function () {
      U.ask({
        title: "切换数据源？",
        desc: isLocalFile
          ? "会清空这台电脑里保存的台账数据，然后重新载入页面，再选择一份工作簿。"
          : "会先清空这台电脑里保存的台账数据并退出登录，回到登录页重新选择进入方式。云端表格本身不受影响。",
        options: [{ label: isLocalFile ? "清空并重新载入" : "清空并回到登录页", value: "ok", kind: "danger" }],
      }).then(function (v) {
        if (v !== "ok") return;
        clearLocalData();
        if (isLocalFile) location.reload();
        else location.href = "/?logout=1";
      });
    };

    const cl = U.el("button", "btn ghost", "清除本机数据");
    cl.onclick = function () {
      U.ask({
        title: "清除本机数据并退出？",
        desc: isLocalFile
          ? "会清空这台电脑里保存的台账数据，然后重新载入页面。"
          : "会清掉这台浏览器里的台账缓存并退出登录，回到登录页重新选择进入方式。云端表格本身不受影响。",
        options: [{ label: isLocalFile ? "清除并重新载入" : "清除并回到登录页", value: "ok", kind: "danger" }],
      }).then(function (v) {
        if (v !== "ok") return;
        clearLocalData();
        if (isLocalFile) location.reload();
        else location.href = "/?logout=1";
      });
    };

    const out = U.el("button", "btn ghost", "退出登录");
    if (isLocalFile) {
      out.disabled = true;
      out.title = "本地双击打开没有密码门，部署到云端后才可用";
      out.style.opacity = ".45";
      out.style.cursor = "not-allowed";
    } else {
      out.onclick = function () {
        U.ask({
          title: "退出登录",
          desc: "退出后需要重新选择进入方式（密码进入需要重新输入密码）。是否同时清空这台电脑上保存的台账数据？",
          options: [
            { label: "保留数据，退出", value: "keep", kind: "primary" },
            { label: "清空数据，退出", value: "clear", kind: "danger" },
          ],
        }).then(function (v) {
          if (!v) return;
          if (v === "clear") clearLocalData();
          location.href = "/?logout=1";
        });
      };
    }

    const st = U.el("div", "dd");
    st.id = "dsState";
    st.style.marginTop = "8px";
    st.textContent = isLocalFile
      ? "本地打开：没有密码门，数据只在这台电脑。"
      : "切换数据源会退出登录并清空本机数据；退出登录不影响云端表格。";

    bar.appendChild(sw);
    bar.appendChild(cl);
    bar.appendChild(out);
    bar.appendChild(st);
    return bar;
  }

  function topbar(view) {
    const t = TITLES[view] || TITLES.overview;
    const src = srcInfo();
    const bar = U.el("div", "topbar");
    const burger = U.el("button", "mnav-btn", "\u2630");
    burger.setAttribute("aria-label", "\u6253\u5f00\u5bfc\u822a");
    burger.onclick = function () { openMNav(); };
    bar.appendChild(burger);
    const grp = root.SZNav.groupOf(view);
    const ttl = U.el("div", "ttl");
    let crumb = "";
    if (view === "directory") {
      crumb = '<div class="crumb"><a href="#/overview">首页</a><span>/</span><b>功能目录</b></div>';
    } else if (view === "person") {
      crumb = '<div class="crumb"><a href="#/directory">功能目录</a><span>/</span><a href="#/people">人员名册</a><span>/</span><b>人员详情</b></div>';
    } else if (grp) {
      crumb = '<div class="crumb"><a href="#/directory">功能目录</a><span>/</span><a href="#/directory">' + U.esc(grp) + "</a><span>/</span><b>" + U.esc(t[0]) + "</b></div>";
    }
    ttl.innerHTML = crumb + "<h1>" + U.esc(t[0]) + '</h1><div class="sub">' + U.esc(t[1]) + "</div>";
    ttl.title = "双击回到顶部";
    ttl.ondblclick = function () { window.scrollTo({ top: 0, behavior: "smooth" }); };
    bar.appendChild(ttl);
    bar.appendChild(U.el("span", "sp"));
    if (view === "audit" && root.SZAuditView && root.SZAuditView.topbar) {
      try { const sc = root.SZAuditView.topbar(); if (sc) bar.appendChild(sc); } catch (e) {}
    }
    const D = root.DATA;
    const pr = U.el("button", "btn", "打印 / PDF");
    pr.title = "打印当前页；在打印对话框里选“另存为 PDF”";
    pr.onclick = () => { if (U.printPage) U.printPage(); else window.print(); };
    bar.appendChild(pr);
    return bar;
  }

  function footInfo() {
    const D = root.DATA || {};
    const meta = D.meta || {};
    const srcTxt = D.people && D.people.length ? srcName() : "—";
    /* “数据更新”= 数据源里最新的“最后修改/更新时间”（名册 + 其它工作表）。
       引擎的 meta 已按同一规则算好；静态 data.js 若带 raw，再按页面内数据即时算一次，取较新的。 */
    let upd = { at: meta.updatedAt || "", by: meta.updatedBy || "", src: meta.updatedSource || "" };
    try {
      const lu = root.SZEngine && root.SZEngine.latestUpdate;
      if (lu && D.people && D.people.length) {
        const cur = lu(D.people, D.raw || {});
        if (cur && cur.at && (!upd.at || cur.at > upd.at)) {
          upd = { at: cur.at, by: cur.by || upd.by, src: cur.src || upd.src };
        }
      }
    } catch (e) { /* 数据不完整时退回 meta */ }
    const upRaw = upd.at || "—";
    /* 只有日期没有时分时，不显示 00:00；鼠标悬停看完整时间、更新人与来源 */
    const up = / 00:00$/.test(upRaw) ? upRaw.slice(0, 10) : upRaw;
    const tip = [upRaw, upd.by ? "更新人 " + upd.by : "", upd.src ? "来源 " + upd.src : ""]
      .filter(Boolean).join(" · ");
    return '<div class="fi">' +
      '<span class="fl">数据源</span><span class="fv" title="' + U.esc(srcTxt) + '">' + U.esc(srcTxt) + "</span>" +
      '<span class="fl">数据更新</span><span class="fv" title="' + U.esc(tip) + '">' + U.esc(up) + "</span>" +
      '<span class="fl">在册</span><span class="fv">' + ((D.people || []).length) + " 人</span>" +
      "</div>";
  }

  function side(view) {
    const el = U.el("aside", "side");
    el.innerHTML = '<div class="brand"><div class="mk">SZ</div><div><b>飞行技术台账</b><small>深圳飞行五分部</small></div></div>';
    const dir = U.el("a", "navdir", '<span>\u25a6</span><b>全部功能</b><i>\u2192</i>');
    dir.href = "#/directory";
    el.appendChild(dir);
    el.appendChild(navTree(view));
    el.appendChild(U.el("div", "foot", footInfo() + '<div class="fr">规则 ' +
      ((root.SZRules && root.SZRules.RULE_COUNT) || 50) + ' 条 · 手册 ' +
      String((root.SZRules && root.SZRules.meta.manual) || "R08-28").replace("CSN-FLT-02 ", "") +
      "</div><div class=\"fr\">数据不出本机</div>"));
    return el;
  }

  /* 竖屏抽屉导航（与桌面侧栏同一套分组） */
  let mnavEl = null, mmaskEl = null;
  function buildMNav(view) {
    if (mnavEl) { mnavEl.remove(); mnavEl = null; }
    if (mmaskEl) { mmaskEl.remove(); mmaskEl = null; }
    mmaskEl = U.el("div", "mnav-mask");
    mmaskEl.onclick = closeMNav;
    mnavEl = U.el("aside", "mnav");
    const head = U.el("div", "mh");
    head.innerHTML = '<div><b>飞行技术台账</b><div style="font-size:11.5px;opacity:.75;margin-top:2px">深圳飞行五分部</div></div>';
    const x = U.el("button", "mx", "\u00d7");
    x.setAttribute("aria-label", "\u5173\u95ed\u5bfc\u822a");
    x.onclick = closeMNav;
    head.appendChild(x);
    mnavEl.appendChild(head);
    const dir = U.el("a", "navdir", '<span>\u25a6</span><b>全部功能</b><i>\u2192</i>');
    dir.href = "#/directory";
    dir.onclick = function () { closeMNav(); };
    mnavEl.appendChild(dir);
    mnavEl.appendChild(navTree(view, closeMNav));
    const manual = (root.SZRules && root.SZRules.meta && root.SZRules.meta.manual) || "R08-28";
    mnavEl.appendChild(U.el("div", "foot", footInfo() + '<div class="fr">规则 ' +
      ((root.SZRules && root.SZRules.RULE_COUNT) || 50) + ' 条 · 手册 ' +
      String(manual).replace("CSN-FLT-02 ", "") + '</div><div class="fr">数据不出本机</div>'));
    document.body.appendChild(mmaskEl);
    document.body.appendChild(mnavEl);
  }
  function openMNav() {
    if (!mnavEl) return;
    mmaskEl.classList.add("on");
    mnavEl.classList.add("on");
  }
  function closeMNav() {
    if (!mnavEl) return;
    mmaskEl.classList.remove("on");
    mnavEl.classList.remove("on");
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMNav(); });

  /* 轻提示：2.6 秒后自动淡出，不打断操作 */
  function toast(msg, bad) {
    let el = document.getElementById("dsToast");
    if (!el) { el = U.el("div", "ds-toast"); el.id = "dsToast"; document.body.appendChild(el); }
    el.textContent = msg;
    el.className = "ds-toast show" + (bad ? " bad" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = "ds-toast"; }, 2600);
  }

  /* ---------------- 数据页 ---------------- */
  function dataPage(main) {
    const D = root.DATA;
    const src = srcInfo();
      const wrap = U.el("div", "grid");
    wrap.style.gap = "14px";

    /* 数据源面板 */
    const info = U.el("div");
    const fmtAt = (v) => {
      const s = String(v || "");
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
      if (!m) return s;
      if (/Z$|[+-]\d{2}:\d{2}$/.test(s)) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
          const p = (n) => (n < 10 ? "0" + n : String(n));
          return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
            " " + p(d.getHours()) + ":" + p(d.getMinutes());
        }
      }
      return m[1] + "-" + m[2] + "-" + m[3] + " " + m[4] + ":" + m[5];
    };
    const srcKind = src && src.kind;
    const srcRaw = (src && src.at) || (D.meta && D.meta.builtAt) || "";
    const srcAt = srcRaw ? fmtAt(srcRaw) : "—";
    const updAt = D.meta && D.meta.updatedAt ? fmtAt(D.meta.updatedAt) : "—";
    const updBy = String((D.meta && D.meta.updatedBy) || "").trim();
    const shownBy = updBy && updBy !== "未记录" && updBy !== "脚本" ? updBy : "";
    const byText = shownBy
      ? U.esc(shownBy) + (/^\d{1,12}$/.test(shownBy) ? ' <small>（WPS 昵称）</small>' : "")
      : "未记录";
    const kindTag = srcKind === "cloud"
      ? '<span class="tag cloud">云端</span>'
      : srcKind === "xlsx"
        ? '<span class="tag local">本地</span>'
        : '<span class="tag gray">内置</span>';
    const kindName = srcKind === "cloud"
      ? "云端快照 · WPS 多维表格自动同步，文件不上传"
      : srcKind === "xlsx"
        ? "本机 Excel 工作簿 · 只在这台电脑解析"
        : "随站点内置的数据 · 仅本地开发使用";
    info.className = "ds-panel";
    info.innerHTML =
      '<div class="ds-head">' +
      '<div class="ds-meta">' +
      '<div class="ds-name">' + U.esc(D.people && D.people.length ? srcName() : "未导入") + kindTag + "</div>" +
      '<div class="ds-kind">' + U.esc(kindName) + "</div>" +
      "</div>" +
      "</div>" +
      '<div class="ds-grid">' +
      '<div class="ds-kv"><span>获取时间</span><b>' + U.esc(srcAt) + "</b></div>" +
      '<div class="ds-kv"><span>最后修改时间</span><b>' + U.esc(updAt) + "</b></div>" +
      '<div class="ds-kv"><span>最后修改人</span><b>' + byText + "</b></div>" +
      '<div class="ds-kv"><span>数据规模</span><b>' + (D.people || []).length + " 人 · " +
      (D.meta && D.meta.updatedCount || 0) + " 条近期变更</b></div>" +
      "</div>";
    const head = info.querySelector(".ds-head");
    const refresh = U.el("button", "btn ds-refresh", "刷新");
    refresh.type = "button";
    refresh.title = "立即从云端取一次最新数据，不受 5 分钟缓存限制";
    refresh.onclick = function () {
      if (!root.SZBoot || !root.SZBoot.refresh) { toast("这版页面不支持刷新，先按 Ctrl+F5 强刷一次", true); return; }
      refresh.disabled = true;
      const old = refresh.textContent;
      refresh.textContent = "刷新中…";
      root.SZBoot.refresh().then(function (r) {
        refresh.disabled = false;
        refresh.textContent = old;
        if (r && r.changed) return; // 已经在重开页面
        if (r && r.ok) { toast("已是最新（获取时间 " + fmtAt(r.at) + "）"); return; }
        if (r && r.reason === "not-cloud") { toast("本地 Excel 不会自动更新，切换数据源可重新导入", true); return; }
        if (r && r.reason === "no-cloud") { toast("云端还没有数据，先在 WPS 里跑一次推送", true); return; }
        toast("没连上云端，稍后再试", true);
      });
    };
    if (head) head.appendChild(refresh);

    let synced = "";
    try { synced = sessionStorage.getItem("szw5_synced_at") || ""; sessionStorage.removeItem("szw5_synced_at"); } catch (e) {}
    if (synced && srcKind === "cloud") {
      setTimeout(function () { toast("已同步到最新云端数据（" + fmtAt(synced) + "）"); }, 300);
    }

    info.appendChild(dataActions());
    wrap.appendChild(U.card({ title: "数据源", hint: "当前页面正在使用的数据 · 开着页面每 5 分钟自动检查更新", body: info }));

    /* 标准化库：清洗后的实体视图，页面按“问题”查这里，不再各扫一张工作表 */
    if (D.db) {
      const s = D.db.stats || {};
      const dw = U.el("div");
      const kd = U.el("div", "grid kpis");
      kd.appendChild(U.kpi({ label: "人员", value: s.people || 0, sub: "主档 + 阶段" }));
      kd.appendChild(U.kpi({ label: "资质记录", value: s.credentials || 0, sub: (s.credentialPeople || 0) + " 人有证据" }));
      kd.appendChild(U.kpi({ label: "事件", value: s.events || 0, sub: (s.eventPeople || 0) + " 人可追踪" }));
      kd.appendChild(U.kpi({ label: "飞行经历", value: s.flights || 0, sub: (s.flightKnown || 0) + " 人有最近飞行日期" }));
      dw.appendChild(kd);
      const dh = U.el("div", "mini gray");
      dh.style.marginTop = "8px";
      dh.textContent = "资质：有效 " + ((s.cred && s.cred.valid) || 0) + " · 待核 " + ((s.cred && s.cred.unverified) || 0) +
        " · 缺失 " + ((s.cred && s.cred.missing) || 0) + " · 30 天内 " + ((s.cred && s.cred.d30) || 0) +
        "；经历：180 天未航线 " + ((s.exp && s.exp.route180) || 0) + " · 无最近飞行日期 " + ((s.exp && s.exp.routeUnknown) || 0) +
        "。页面只读这一份标准化库，不再逐表重复解析。";
      dw.appendChild(dh);
      wrap.appendChild(U.card({ title: "标准化数据层", hint: "人员 / 资质 / 事件 / 飞行经历 / 风险 / 规划 · 一次清洗，多页复用", body: dw }));
    }

    /* 审班数据源：独立于人员台账，只影响审班提示 */
    if (root.SZAuditView && root.SZAuditView.dataSourceCard) {
      try {
        const auBody = root.SZAuditView.dataSourceCard({ toast: toast });
        wrap.appendChild(U.card({ title: "审班数据源", hint: "独立于人员台账 · 仅本机 · 新表覆盖旧表", body: auBody }));
      } catch (e) { /* 审班模块异常不影响数据页 */ }
    }

    /* 规则说明 */
    const cat = root.SZRuleCatalog;
    const rw = U.el("div");
    if (!cat) {
      rw.appendChild(U.el("div", "empty", "规则目录未加载。"));
    } else {
      const bar = U.el("div", "filters");
      bar.style.marginBottom = "10px";
      const search = U.el("input");
      search.type = "search";
      search.placeholder = "按条款号 / 主题 / 关键词筛";
      search.value = state.catQ;
      search.oninput = () => { state.catQ = search.value.trim(); state.catLimit = 60; paintCat(tbody); };
      bar.appendChild(search);
      const ks = U.el("select");
      ks.innerHTML = '<option value="all">全部章节</option>' + cat.sources.map((s, i) =>
        '<option value="' + i + '">' + U.esc(s) + "</option>").join("");
      ks.onchange = () => { state.catKind = ks.value; state.catLimit = 60; paintCat(tbody); };
      bar.appendChild(ks);
      bar.appendChild(U.el("span", "sp"));
      bar.appendChild(U.el("span", "cnt", "共 " + ((cat.counts && cat.counts.total) || (cat.rows || []).length) + " 条 · 其中 " + ((cat.counts && cat.counts.doubt) || 0) + " 条口径待确认"));
      rw.appendChild(bar);

      const box = U.el("div", "tblwrap");
      const tbl = U.el("table", "tbl");
      tbl.innerHTML = "<thead><tr><th>条款</th><th>主题</th><th>判定条件</th><th>阈值</th><th>对象</th><th>后果</th></tr></thead>";
      const tbody = U.el("tbody");
      tbl.appendChild(tbody);
      box.appendChild(tbl);
      rw.appendChild(box);
      const more = U.el("button", "btn", "加载更多");
      more.onclick = () => { state.catLimit += 60; paintCat(tbody); };
      rw.appendChild(more);
      paintCat(tbody);
    }
    wrap.appendChild(U.card({ title: "规则说明", hint: "267 条来自手册，41 条已能自动判定", body: rw }));

    main.appendChild(wrap);

    function paintCat(tbody) {
      tbody.innerHTML = "";
      const rows = (cat.rows || []).filter((r) => {
        if (state.catKind !== "all" && String(r[6]) !== state.catKind) return false;
        if (!state.catQ) return true;
        const hay = (r[0] + " " + r[1] + " " + r[2] + " " + r[3]).toLowerCase();
        return hay.indexOf(state.catQ.toLowerCase()) >= 0;
      });
      rows.slice(0, state.catLimit).forEach((r) => {
        const tr = U.el("tr");
        tr.innerHTML = '<td class="c">' + U.esc(r[0]) + "</td><td>" + U.esc(r[1]) +
          (r[7] ? ' <span class="tag doubt">待确认</span>' : "") + "</td><td>" + U.esc(r[2]) +
          "</td><td>" + U.esc(r[3]) + "</td><td>" + U.esc(r[4]) + "</td><td>" + U.esc(r[5]) + "</td>";
        tbody.appendChild(tr);
      });
      if (!rows.length) tbody.innerHTML = '<tr><td colspan="6"><div class="empty">没有匹配的规则</div></td></tr>';
    }
  }

  async function runImport(f, say) {
    try {
      if (!root.SZXlsx || !root.SZIngest || !root.SZEngine) { say("页面缺少解析脚本，请刷新后再试。", true); return; }
      say("正在解析 " + f.name + " …");
      const sheets = await root.SZXlsx.readSheets(f);
      say("正在校验 " + sheets.list.length + " 张表 …");
      const res = root.SZIngest.run(sheets.list);
      if (!res.ok) { say("没解析出人员，检查「人员基础信息」表头是否在首行。", true); return; }
      say("解析完成（" + sheets.list.length + " 张表 / " + res.stats.people + " 人），正在计算 …");
      const data = root.SZEngine.computeEngine(res.tables);
      if (root.SZRaw) data.raw = root.SZRaw.pick(res.tables);
      if (!data.people || !data.people.length) { say("没算出人员。", true); return; }
      try {
        localStorage.setItem("szw5_data_v1", JSON.stringify(data));
        localStorage.setItem("szw5_data_src_v1", JSON.stringify({ kind: "xlsx", name: f.name, at: new Date().toISOString().slice(0, 16).replace("T", " ") }));
        localStorage.setItem("szw5_import_report_v1", JSON.stringify(root.SZIngest.report(res, { file: f.name })));
      } catch (e) { say("浏览器存储已满，无法保存（" + (e.message || e) + "）。", true); return; }
      say("已算出 " + data.people.length + " 人，正在打开 …");
      setTimeout(() => location.reload(), 260);
    } catch (e) {
      say("解析失败：" + (e && e.message ? e.message : e), true);
    }
  }


  /* ---------------- 路由 ---------------- */
  /* 切页时把导航与页面滚动都归零：侧栏/抽屉可能各自滚动，整页也可能被滚过 */
  function resetScroll() {
    try {
      window.scrollTo(0, 0);
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
      [".side", ".mnav", ".side .navtree", ".mnav .navtree"].forEach(function (sel) {
        Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { el.scrollTop = 0; });
      });
    } catch (e) { /* 忽略：滚动复位失败不应阻断路由 */ }
  }

  function route() {
    if (!root.DATA || !root.DATA.people) return; // 交给 boot.js 的引导页
    const full = (location.hash || "#/overview").replace(/^#\/?/, "");
    const key = full.split("?")[0] || "overview";
    const pm = key.match(/^person\/(.+)$/);
    const isPerson = !!pm;
    if (!isPerson) root.__backHash = location.hash || "#/overview";

    /* 旧 hub 地址（#/people?tab=quals 等）跳到独立页；旧独立地址保持原样 */
    const params = U.qs();
    const TAB2 = {
      people: { quals: "quals", creds: "creds", health: "health", roster: "people" },
      growth: { plan: "lifecycle", fo: "fo", cap: "cap", ins: "ins", upg: "upg", seat: "seat" },
      events: { stream: "events", team: "team" },
      rules: { cycle: "cycle", data: "data", quality: "quality" }
    };
    if (!isPerson && params.tab && TAB2[key] && TAB2[key][params.tab]) {
      const target = TAB2[key][params.tab];
      const q = Object.assign({}, params);
      delete q.tab;
      const qs = Object.keys(q).filter(function (k) { return q[k] !== "" && q[k] !== null && q[k] !== undefined; })
        .map(function (k) { return k + "=" + encodeURIComponent(q[k]); }).join("&");
      location.replace("#/" + target + (qs ? "?" + qs : ""));
      return;
    }
    if (!isPerson && (key === "growth" || key === "rules")) {
      location.replace("#/" + (key === "growth" ? "lifecycle" : "cycle"));
      return;
    }

    const app = document.getElementById("app");
    app.innerHTML = "";
    const sideEl = side(isPerson ? "people" : key);
    const main = U.el("main", "main");
    main.appendChild(topbar(isPerson ? "person" : key));
    const wrap = U.el("div", "wrap");
    main.appendChild(wrap);

    /* 打印页眉：屏幕上是隐藏的，@media print 才显示；签字栏供经理手签后扫描 */
    const ph = U.el("div", "printhead");
    ph.innerHTML = '<div class="ph-t">飞行技术台账 · 深圳飞行五分部</div>' +
      '<div class="ph-s"></div>' +
      '<div class="ph-sign">审核签字：____________________　　日期：____________________</div>';
    wrap.appendChild(ph);

    if (isPerson) {
      let id = pm[1], tab = "";
      try { id = decodeURIComponent(id); } catch (e) { /* 保持原样 */ }
      tab = (U.qs() || {}).tab || "overview";
      wrap.insertAdjacentHTML("beforeend", root.SZPerson.render(id, tab));
      U.adaptTables(wrap);
      app.appendChild(sideEl);
      app.appendChild(main);
      document.title = "人员详情 · 飞行技术台账";
      resetScroll();
      return;
    }

    const C = (k) => function (w, c) { return root.SZChannel.render(w, { D: root.DATA, alerts: state.alerts }, k); };
    const VIEWS = {
      audit: root.SZAuditView, overview: root.SZCockpit, alerts: root.SZAlerts,
      people: root.SZRoster, quals: root.SZMatrix, creds: root.SZCredential, health: root.SZHealth,
      lifecycle: root.SZLifecycleView,
      fo: C("fo"), cap: C("cap"), ins: C("ins"),
      upg: function (w) { return root.SZPromotion.renderUpg(w, { D: root.DATA, alerts: state.alerts }); },
      seat: function (w) { return root.SZPromotion.renderSeat(w, { D: root.DATA, alerts: state.alerts }); },
      events: root.SZEvents, team: root.SZTeam,
      cycle: root.SZCycleView, quality: root.SZQuality,
      directory: root.SZDirectory
    };
    if (key === "data") {
      dataPage(wrap);
    } else if (typeof VIEWS[key] === "function") {
      VIEWS[key](wrap, { D: root.DATA, alerts: state.alerts, params: params });
    } else if (VIEWS[key] && VIEWS[key].render) {
      VIEWS[key].render(wrap, { D: root.DATA, alerts: state.alerts, params: params });
    } else { location.hash = "#/overview"; return; }

    app.appendChild(sideEl);
    app.appendChild(main);
    buildMNav(key);
    const sub = ph.querySelector(".ph-s");
    if (sub) {
      sub.textContent = (TITLES[key] || TITLES.overview)[0] + " · 数据源 " + srcName() +
        " · 在册 " + ((root.DATA.people || []).length) + " 人 · 打印 " + stamp();
    }
    const tb = document.querySelector(".topbar");
    if (tb) document.documentElement.style.setProperty("--top-h", tb.offsetHeight + "px");
    if (U.adaptTables) U.adaptTables(document);
    document.title = (TITLES[key] || TITLES.overview)[0] + " · 飞行技术台账";
    resetScroll();
  }

  /* 无数据：先搭一个空壳，再用遮罩挡住，只留"导入"这一件事 */
  function skeleton() {
    const app = document.createElement("div");
    app.className = "app"; app.id = "app";
    document.body.innerHTML = "";
    document.body.appendChild(app);
    app.appendChild(side("overview"));
    const main = U.el("main", "main");
    main.appendChild(topbar("overview"));
    const wrap = U.el("div", "wrap");
    const ph = U.el("div", "card");
    ph.style.height = "320px";
    wrap.appendChild(ph);
    main.appendChild(wrap);
    app.appendChild(main);
    return document.body;
  }

  function needDataGate() {
    const host = U.el("div", "needgate");
    const card = U.el("div", "ngcard");
    card.innerHTML = '<div class="ng-k">NO DATA SOURCE</div>' +
      '<h2>还没有数据源</h2>' +
      '<p class="ng-p">这个站点只发网页、不发数据。请导入整份台账工作簿（.xlsx，48 张表），才能看到驾驶舱、预警、人员与资质。</p>' +
      '<div class="ng-drop" id="ngDrop"><b>把整份工作簿拖到这里，或点击选择</b><span>.xlsx · 一次导入全部工作表</span></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="ngPick">选择 Excel 文件</button></div>' +
      '<div class="ng-state" id="ngState"></div>' +
      '<div class="ng-note">文件不会上传；解析、计算、存储都在这个浏览器里。<br>导入成功后本机记住这份数据，下次打开直接进页面。</div>';
    host.appendChild(card);
    document.body.appendChild(host);

    const f = U.el("input");
    f.type = "file"; f.accept = ".xlsx"; f.style.display = "none";
    host.appendChild(f);
    const say = function (m, err) {
      const st = document.getElementById("ngState");
      if (st) { st.textContent = m; st.style.color = err ? "var(--red)" : "var(--muted)"; }
    };
    const drop = document.getElementById("ngDrop");
    drop.onclick = function () { f.click(); };
    const pick = document.getElementById("ngPick");
    if (pick) pick.onclick = function () { f.click(); };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add("on"); };
    drop.ondragleave = function () { drop.classList.remove("on"); };
    drop.ondrop = function (e) {
      e.preventDefault(); drop.classList.remove("on");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) runImport(e.dataTransfer.files[0], say);
    };
    f.onchange = function () { if (f.files && f.files[0]) runImport(f.files[0], say); };
  }

  /* 线上还没有数据时：只显示「正在加载」，绝不出现导入界面。
     boot.js 会把云端快照取回来再刷新；取不到时由 boot.js 给出兜底页。 */
  function loadingGate() {
    const host = U.el("div", "needgate");
    const card = U.el("div", "ngcard");
    card.innerHTML = '<div class="ng-k">LOADING</div>' +
      '<h2>正在加载台账…</h2>' +
      '<div class="ng-spin" aria-hidden="true"></div>' +
      '<p class="ng-p">正在从云端取最新数据。第一次打开、或者数据刚更新时，需要几秒钟。</p>' +
      '<p class="ng-note" id="ngWait">如果一直停在这里，点下面的按钮回到登录页重试。</p>' +
      '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="ngBack">回到登录页</button></div>';
    host.appendChild(card);
    document.body.appendChild(host);
    const back = document.getElementById("ngBack");
    if (back) back.onclick = function () { location.href = "/?logout=1"; };
  }

  function start() {
    if (!hasData()) {
      skeleton();
      if (location.protocol === "file:") needDataGate();
      else loadingGate();
      return;
    }
    root.DATA.__alerts = root.SZRules ? root.SZRules.evaluate(root.DATA) : (root.DATA.alertsAll || []);
    state.alerts = root.DATA.__alerts;
    if (root.DATA.__alerts.length && root.DATA.__alerts[0].ruleId) {
      // 用规则层结果替换引擎内置预警（引擎的 alertsAll 保留但不再展示）
      root.DATA.alertsAll = root.DATA.__alerts;
    }
    if (root.SZRules && root.SZRules.coverage) {
      const cov = root.SZRules.coverage(root.DATA, state.alerts) || [];
      const cnt = { total: cov.length, fired: 0, clear: 0, blocked: 0, na: 0 };
      cov.forEach(function (r) { if (cnt[r.status] !== undefined) cnt[r.status]++; });
      root.DATA.ruleCoverage = cnt;
    }
    if (root.SZDB) root.DATA.db = root.SZDB.build(root.DATA);
    const app = document.createElement("div");
    app.className = "app";
    app.id = "app";
    document.body.innerHTML = "";
    document.body.appendChild(app);
    if (!location.hash) {
      try { history.replaceState(null, "", location.pathname + location.search + "#/overview"); }
      catch (e) { location.hash = "#/overview"; }
    }
    route();
    window.addEventListener("hashchange", route);
    window.addEventListener("resize", function () {
      const tb = document.querySelector(".topbar");
      if (tb) document.documentElement.style.setProperty("--top-h", tb.offsetHeight + "px");
      if (U.adaptTables) U.adaptTables(document);
    });
    if (root.matchMedia) {
      const mq = root.matchMedia("(orientation: portrait)");
      const onTurn = function () { route(); };
      if (mq.addEventListener) mq.addEventListener("change", onTurn);
      else if (mq.addListener) mq.addListener(onTurn);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(typeof globalThis !== "undefined" ? globalThis : this);







