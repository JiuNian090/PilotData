/* 应用外壳：导航、路由、数据与规则页、无数据时的加载与导入遮罩。
   数据只来自 window.DATA（boot.js 或 data.js），本文件不做任何联网。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  /* 侧栏按“任务 + 阶段顺序”分组；每个二级入口是独立页面，
     不再把同类页面塞进一个 hub。旧 hub 地址仍可跳转到对应独立页。 */
  const NAV = [
  { g: "运行", items: [
    { k: "overview", t: "运行总览", ic: "◎", d: "在册人员、资质预警与数据状态", kw: "总览 概览 今日 结构 缺口" },
    { k: "alerts", t: "预警管理", ic: "⚠", d: "到期事项与数据缺口", kw: "到期 预警 红橙 处理" },
    { k: "audit", t: "审班提示", ic: "✈", d: "航班审班与机组搭配", kw: "航班 机组 审班 搭配" }
  ] },
  { g: "人员", items: [
    { k: "people", t: "人员名册", ic: "☰", d: "全员档案与筛选", kw: "人员 名册 档案 找人" },
    { k: "focus", t: "重点人员", ic: "◉", d: "关注级别与来源", kw: "重点 关注 类别 级别 来源 审班 管控" }
  ] },
  { g: "资质", items: [
    { k: "quals", t: "资质矩阵", ic: "▦", d: "九类运行资质与缺口", kw: "资质 矩阵 九类 缺口" },
    { k: "creds", t: "资质有效期", ic: "◷", d: "到期日、证据与来源", kw: "资质 监控 到期 临期 30 60 90 证据" },
    { k: "health", t: "健康与体检", ic: "♥", d: "BMI、血压与月度填报", kw: "健康 体检 BMI 血压" }
  ] },
  { g: "晋升", items: [
    { k: "lifecycle", t: "晋升路径", ic: "⇢", d: "阶段、未达标项与下一阶段", kw: "成长 生命周期 规划 卡点" },
    { k: "fo", t: "副驾驶晋升", ic: "①", d: "A1 至 E 级阶段要求", kw: "副驾驶 A1 A2 B C D E 晋升" },
    { k: "cap", t: "机长晋升", ic: "★", d: "Z 至 F 级阶段要求与分控线", kw: "机长 Z A C D E F 分控" },
    { k: "seat", t: "左座监控", ic: "◧", d: "左座经历与检查结果", kw: "左座 250 80 起落" },
    { k: "upg", t: "升级监控", ic: "↑", d: "拟升级人员与待补经历", kw: "拟升级 晋升次数 补充训练" },
    { k: "ins", t: "教员资格", ic: "✦", d: "教员等级、带飞与更新周期", kw: "教员 TRI 36 个月" }
  ] },
  { g: "记录", items: [
    { k: "events", t: "事件记录", ic: "◷", d: "检查、谈心、学习与考核", kw: "检查 谈心 学习 事件 复盘 考核" },
    { k: "team", t: "队伍管理", ic: "▣", d: "整改帮扶与工作任务", kw: "整改 任务 队伍" }
  ] },
  { g: "规则", items: [
    { k: "cycle", t: "规则说明", ic: "◇", d: "手册规则、阶段要求与判定条件", kw: "规则 说明 手册 条款 判定 阈值 后果 生命周期 要求" },
    { k: "training", t: "训练大纲", ic: "▤", d: "A320 训练大纲检索", kw: "训练 大纲 320 复训 应急 危险品 安保 CRM PBN" }
  ] },
  { g: "数据", items: [
    { k: "data", t: "数据源", ic: "⚙", d: "数据接入、更新与标准化", kw: "数据源 刷新 云端 本地 数据库" },
    { k: "quality", t: "数据质量", ic: "◍", d: "规则覆盖与字段完整性", kw: "质量 覆盖 缺数据 事件归属" }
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
    audit: ["审班提示", "本基地 320/330 · 只读参考"],
    overview: ["运行总览", "人员、资质与预警概况"],
    alerts: ["预警管理", "按剩余天数分为四级 · 含判定依据"],
    people: ["人员名册", "全员档案查询与导出"],
    focus: ["重点人员", "关注级别 · 关注类别 · 来源"],
    quals: ["资质矩阵", "九类运行资质 · 缺失与到期"],
    creds: ["资质有效期", "按到期日排序 · 含证据与来源"],
    health: ["健康与体检", "BMI、血压与月度填报"],
    lifecycle: ["晋升路径", "当前阶段、未达标项与下一阶段"],
    fo: ["副驾驶晋升", "A1 至 E 级阶段要求"],
    cap: ["机长晋升", "Z 至 F 级阶段要求 · 分控线"],
    ins: ["教员资格", "教员等级、带飞与更新周期"],
    upg: ["升级监控", "拟升级人员与待补经历"],
    seat: ["左座监控", "左座经历与检查结果"],
    events: ["事件记录", "检查、谈心、学习与考核"],
    team: ["队伍管理", "整改帮扶与工作任务"],
    cycle: ["规则说明", "手册规则、阶段要求与判定条件"],
    training: ["训练大纲", "A320 · CSN-FLT-01-02 · 全文检索"],
    data: ["数据源", "数据接入、更新与标准化"],
    quality: ["数据质量", "规则覆盖、字段完整性与事件归属"],
    directory: ["功能索引", "按业务分组"],
    person: ["人员档案", "阶段、资质、预警与晋升规则"]
  };

  /* 侧栏展开状态只记“用户手动改过哪组”；没记过的组默认收起，
     只有当前所在页面属于某组时才自动展开，避免遮住当前位置 */
  const NAV_OPEN_KEY = "szw5_nav_open_v2";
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

  function badgeTitle(k, n) {
    if (k === "alerts") return "红橙预警 " + n + " 条（按条计）";
    if (k === "people") return "在册 " + n + " 人";
    if (k === "creds") return "临近到期 " + n + " 条";
    if (k === "lifecycle") return "未达标项 " + n + " 人";
    if (k === "quality" || k === "cycle") return "无法判定 " + n + " 条";
    if (k === "events") return "有记录 " + n + " 人";
    return "";
  }

  /* 审班提示：单独放在“功能索引”上方，作为进入审班的醒目入口 */
  function auditScope() {
    try {
      if (root.SZAuditView && root.SZAuditView.scope) {
        const s = root.SZAuditView.scope();
        if (s === "unit" || s === "base") return s;
      }
    } catch (e) {}
    if (!(root.DATA && root.DATA.people && root.DATA.people.length)) return "base";
    try {
      const s = localStorage.getItem("sz_audit_scope_v1");
      if (s === "unit" || s === "base") return s;
    } catch (e) {}
    return "unit";
  }
  function auditInUnit(f) { return (f.crew || []).some(function (c) { return c.inLedger; }); }
  function auditScopeFlights(flights, scope) {
    return (flights || []).filter(function (f) {
      return !f.backup && (scope !== "unit" || auditInUnit(f));
    });
  }
  function auditAcks() {
    try { return JSON.parse(localStorage.getItem("sz_audit_acks_v1") || "{}") || {}; } catch (e) { return {}; }
  }
  function auditAckId(date, f) {
    return [date || "", f.row, f.fno || "", f.dep || "",
      (f.crew || []).map(function (c) { return c.id || c.name; }).sort().join(",")].join("|");
  }
  function auditPin(view, onPick) {
    const it = NAV_FLAT.filter(function (x) { return x.k === "audit"; })[0];
    if (!it) return null;
    const b = U.el("button", "navi navpin" + (view === "audit" ? " on" : ""));
    b.type = "button";
    let hasAudit = false;
    let sub = "导入任务表后查看";
    let scope = "base";
    try {
      const A = root.SZAuditData && root.SZAuditData.load && root.SZAuditData.load();
      const ds = (A && A.days) || [];
      hasAudit = !!(A && (ds.length || (A.flights || []).length));
      if (hasAudit) {
        scope = auditScope();
        let day = null, idx = 0;
        if (ds.length) {
          try {
            const q = U.qs ? U.qs() : {};
            idx = root.SZAuditData.pickDayIndex ? root.SZAuditData.pickDayIndex(A, q.day) : 0;
          } catch (e) {}
          day = ds[idx] || ds[0];
        }
        const date = (day && day.date) || A.date || "";
        const flights = auditScopeFlights(day ? day.flights : A.flights, scope);
        /* 导航摘要与「需提示」筛选对齐：按当前视角重算等级，只数未阅的需提示（note）。 */
        const acks = auditAcks();
        const lvl = (root.SZAuditData && root.SZAuditData.levelOf)
          ? function (f) { return root.SZAuditData.levelOf(f, scope); }
          : function (f) { return f.level; };
        let note = 0;
        flights.forEach(function (f) {
          if (lvl(f) !== "note") return;
          if (acks[auditAckId(date, f)]) return;
          note++;
        });
        sub = flights.length + " 班 · 需提示 " + note + " 班";
      }
    } catch (e) {}
    if (hasAudit) b.classList.add("has");
    b.title = it.t + " · " + (hasAudit ? (scope === "unit" ? "本单位" : "全基地") + " · " : "") + sub;
    b.innerHTML = '<span class="pin-ic" aria-hidden="true">' + U.esc(it.ic || "\u2708") + "</span>" +
      '<span class="pin-tx"><b>' + U.esc(it.t) + "</b><small>" + U.esc(sub) + "</small></span>" +
      '<span class="pin-go" aria-hidden="true">\u203a</span>';
    b.onclick = function () { resetScroll(); if (onPick) onPick(); location.hash = "#/" + it.k; };
    return b;
  }

  /* 大纲式导航：分组可折叠、当前组自动展开；每个入口带一句“什么时候用” */
  function navTree(view, onPick) {
    const tree = U.el("div", "navtree");
    const opened = readNavOpen();

    const PIN = "audit";
    const groupsEl = U.el("div", "navgroups");
    tree.appendChild(groupsEl);
    const recs = [];
    NAV.forEach(function (g) {
      const normal = g.items.filter(function (it) { return it.k !== PIN && canShowNav(it.k); });
      if (!normal.length) return;
      const sec = U.el("section", "ng");
      const hd = U.el("button", "ngh");
      hd.type = "button";
      hd.innerHTML = '<span class="car">\u25b8</span><span class="ngt">' + U.esc(g.g) + "</span>";
      hd.title = g.g;
      hd.setAttribute("aria-expanded", "false");
      const list = U.el("div", "ngl");
      const items = [];
      normal.forEach(function (it) {
        const b = U.el("button", "navi" + (it.k === view ? " on" : ""));
        b.type = "button";
        b.title = it.d || it.t;
        const badge = navBadge(it.k);
        b.innerHTML = '<span class="nic">' + U.esc(it.ic || "\u00b7") + "</span>" +
          '<span class="ntx"><b>' + U.esc(it.t) + "</b></span>" +
          (badge ? '<span class="nn' + (badge.hot ? " hot" : badge.warm ? " warm" : "") + '" title="' + U.esc(badgeTitle(it.k, badge.t)) + '">' + badge.t + "</span>" : "");
        b.onclick = function () { resetScroll(); if (onPick) onPick(); location.hash = "#/" + it.k; };
        list.appendChild(b);
        items.push({ it: it, b: b });
      });
      hd.onclick = function () {
        const isOpen = sec.classList.contains("open");
        sec.classList.toggle("open", !isOpen);
        hd.setAttribute("aria-expanded", isOpen ? "false" : "true");
        opened[g.g] = !isOpen;
        saveNavOpen(opened);
        if (tree.onChange) tree.onChange();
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
      recs.forEach(function (r) {
        const isHere = r.items.some(function (x) { return x.it.k === view; });
        const auto = opened[r.g.g] !== undefined ? !!opened[r.g.g] : isHere;
        r.sec.classList.toggle("open", auto);
        r.hd.setAttribute("aria-expanded", auto ? "true" : "false");
      });
    }
    tree.toggleAll = function () {
      const target = !allOpen();
      recs.forEach(function (r) {
        r.sec.classList.toggle("open", target);
        r.hd.setAttribute("aria-expanded", target ? "true" : "false");
        opened[r.g.g] = target;
      });
      saveNavOpen(opened);
      if (tree.onChange) tree.onChange();
      return target;
    };
    tree.allOpen = allOpen;
    apply();
    return tree;
  }


  const state = { alerts: [] };

  function srcInfo() {
    try { return JSON.parse(localStorage.getItem("szw5_data_src_v1") || "null"); } catch (e) { return null; }
  }

  const DATA_KEY = "szw5_data_v1", SRC_KEY = "szw5_data_src_v1", REP_KEY = "szw5_import_report_v1";
  function hasData() { return !!(root.DATA && root.DATA.people && root.DATA.people.length); }

  /* 只导入了审班任务表、没有人员台账：进站后只开放「审班提示」和「数据源」两个页面，
     其余入口（名册、预警、晋升）没有数据可算，直接不显示，避免点进去全是 0 或报错。 */
  function auditRoster() {
    try {
      const A = root.SZAuditData && root.SZAuditData.load && root.SZAuditData.load();
      return A && (A.flights || []).length ? A : null;
    } catch (e) { return null; }
  }
  function auditOnly() { return !hasData() && !!auditRoster(); }
  function canShowNav(k) { return !auditOnly() || k === "audit" || k === "data"; }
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

  /* 界面命名：取导入/云端文档名（去掉扩展名与路径）；没有台账时用审班任务表名；都没有才用通用名 */
  function docLabel() {
    const n = String(srcName() || "").replace(/^.*[\\/]/, "").replace(/\.(xlsx|xls|csv|dbt)$/i, "").trim();
    if (n && n !== "未导入") return n;
    const A = auditOnly() ? auditRoster() : null;
    const s = A && A.source ? String(A.source).replace(/^.*[\\/]/, "").replace(/\.(xlsx|xls|csv|dbt)$/i, "").trim() : "";
    return s || "飞行员资质台账";
  }

  /* 打印页眉的时间戳（本机时区，精确到分钟） */
  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " +
      p(d.getHours()) + ":" + p(d.getMinutes());
  }

  /* 统一把 ISO/文本时间格式化成“YYYY-MM-DD HH:mm”（本机时区） */
  function fmtAt(v) {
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
  }

  /* 清本机数据并离开：优先走 SZBoot.logout —— 它会连离线页面缓存一起清掉，
     共用机上退出后断网也翻不出上一个人的数据 */
  function wipeAndLeave(label, title, desc) {
    U.ask({
      title: title,
      desc: desc,
      options: [{ label: label, value: "ok", kind: "danger" }],
    }).then(function (v) {
      if (v !== "ok") return;
      const after = function () { if (isLocalFile) location.reload(); else location.href = "/?logout=1"; };
      if (root.SZBoot && root.SZBoot.logout) { root.SZBoot.logout().then(after, after); return; }
      clearLocalData();
      after();
    });
  }

  /* 数据源操作条：切换数据源 / 清除本机数据 / 退出登录 */
  function dataActions() {
    const bar = U.el("div", "dsacts");

    const sw = U.el("button", "btn", "切换数据源");
    sw.title = "返回登录页，重新选择进入方式";
    sw.onclick = function () {
      wipeAndLeave(
        isLocalFile ? "清空并重新载入" : "清空并回到登录页",
        "切换数据源",
        isLocalFile
          ? "将清空本机已保存的台账数据并重新载入页面，然后选择新的工作簿。"
          : "将清空本机台账数据并退出登录，返回登录页重新选择进入方式。云端表格不受影响。"
      );
    };

    const cl = U.el("button", "btn ghost danger-outline", "清除本机数据");
    cl.onclick = function () {
      wipeAndLeave(
        isLocalFile ? "清除并重新载入" : "清除并回到登录页",
        "清除本机数据并退出",
        isLocalFile
          ? "将清空本机已保存的台账数据并重新载入页面。"
          : "将清除本浏览器中的台账缓存并退出登录。云端表格不受影响。"
      );
    };

    const out = U.el("button", "btn ghost", "退出登录");
    if (isLocalFile) {
      out.disabled = true;
      out.title = "本地打开无登录验证，部署到云端后可用";
      out.style.opacity = ".45";
      out.style.cursor = "not-allowed";
    } else {
      out.onclick = function () {
        wipeAndLeave(
          "退出并清空本机数据",
          "退出登录",
          "退出会清空本浏览器里的台账缓存与离线页面（云端表格不受影响），下次进入需重新选择进入方式。共用电脑上请务必这样退出。"
        );
      };
    }

    const st = U.el("div", "dd");
    st.id = "dsState";
    st.style.marginTop = "8px";
    st.textContent = isLocalFile
      ? "本地打开，无登录验证，数据仅保存在本机。"
      : "切换数据源、清除本机数据、退出登录都会清空本机缓存；云端表格不受影响。";
    if (root.__GATE_KV__ === false) {
      st.textContent += " 当前部署未绑定 KV：登录限流与本地票据只能按单实例近似，完整形态需绑定 LEDGER（见 docs/部署-密码门.md）。";
    }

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
    burger.setAttribute("aria-label", "打开导航");
    burger.onclick = function () { openMNav(); };
    bar.appendChild(burger);
    const grp = root.SZNav.groupOf(view);
    const ttl = U.el("div", "ttl");
    let crumb = "";
    if (auditOnly()) {
      crumb = '<div class="crumb"><b>\u4ec5\u5ba1\u73ed\u6a21\u5f0f</b></div>';
    } else if (view === "directory") {
      crumb = '<div class="crumb"><a href="#/overview">首页</a><span>/</span><b>功能索引</b></div>';
    } else if (view === "person") {
      crumb = '<div class="crumb"><a href="#/directory">功能索引</a><span>/</span><a href="#/people">人员名册</a><span>/</span><b>人员档案</b></div>';
    } else if (grp) {
      crumb = '<div class="crumb"><a href="#/directory">功能索引</a><span>/</span><a href="#/directory">' + U.esc(grp) + "</a><span>/</span><b>" + U.esc(t[0]) + "</b></div>";
    }
    ttl.innerHTML = crumb + "<h1>" + U.esc(t[0]) + '</h1><div class="sub">' + U.esc(t[1]) + "</div>";
    ttl.title = "双击回到顶部";
    ttl.ondblclick = function () { window.scrollTo({ top: 0, behavior: "smooth" }); };
    bar.appendChild(ttl);
    bar.appendChild(U.el("span", "sp"));
    /* 数据截至：工作簿的截止日（meta.asOf）。阶段/缺口/预警仍按今天重算，
       所以这里显示的是“数据到哪天”，不是“今天几号”。 */
    const asOf = root.DATA && root.DATA.meta && (root.DATA.meta.asOf || root.DATA.meta.today);
    if (asOf) {
      const pill = U.el("span", "pill asof");
      pill.innerHTML = '<span class="lab">\u6570\u636e\u622a\u81f3 </span><span class="lab-s">\u622a\u81f3 </span><b>' + U.esc(asOf) + "</b>";
      pill.title = "工作簿数据的截止日期；阶段、缺口与预警按今天重新计算";
      bar.appendChild(pill);
    }
    if (view === "audit" && root.SZAuditView && root.SZAuditView.topbar) {
      try { const sc = root.SZAuditView.topbar(); if (sc) bar.appendChild(sc); } catch (e) {}
    }
    const D = root.DATA;
    const pr = U.el("button", "btn", "打印 / PDF");
    pr.title = "审班页输出「发群提醒」卡片；其他页打印当前页，可在打印对话框中选择另存为 PDF";
    pr.onclick = () => {
      /* 审班页：把长表换成一屏卡片（手机截图/保存图片即可发群），不再打印大片空白 */
      if (view === "audit" && root.SZAuditView && root.SZAuditView.printCard) {
        try { if (root.SZAuditView.printCard()) return; } catch (e) {}
      }
      if (U.printPage) U.printPage(); else window.print();
    };
    bar.appendChild(pr);
    return bar;
  }

  /* 目录工具栏：整组展开/收起 + 功能索引 */
  function navRow(tree, onPick) {
    const row = U.el("div", "navrow");
    const dir = U.el("a", "navdir", '<span>\u25a6</span><b>功能索引</b>');
    dir.href = "#/directory";
    if (onPick) dir.onclick = onPick;
    /* 仅审班模式没有「功能索引」那一大页，入口不显示，避免点出 404 */
    if (auditOnly()) dir.hidden = true;
    row.appendChild(dir);
    const exp = U.el("button", "navexp", tree.allOpen && tree.allOpen() ? "收起" : "展开");
    exp.type = "button";
    exp.title = "展开或收起分组";
    exp.onclick = function () { exp.textContent = tree.toggleAll() ? "收起" : "展开"; };
    tree.onChange = function () { exp.textContent = tree.allOpen() ? "收起" : "展开"; };
    row.appendChild(exp);
    return row;
  }

  /* 标题只在管理员会话时带小胶囊；本机模式不冒充管理员 */
  function brandTitle() {
    let role = null;
    try { role = root.SZSession && root.SZSession.role ? root.SZSession.role() : null; } catch (e) {}
    return '<b>飞行技术台账' + (role === "admin" ? '<em class="adm">管理员</em>' : '') + '</b>';
  }

  /* 侧栏底部：数据源 / 更新人 / 数据更新时间（取自 WPS 工作簿元数据） */
  function sideMeta() {
    if (!hasData()) return null;
    const meta = (root.DATA && root.DATA.meta) || {};
    const name = srcName();
    const rawBy = String(meta.updatedBy || "").trim();
    const by = rawBy && rawBy !== "未记录" && rawBy !== "脚本" ? rawBy : "未记录";
    const byText = /^\d{1,12}$/.test(by) ? by + "（WPS）" : by;
    const at = meta.updatedAt ? fmtAt(meta.updatedAt) : "—";
    const box = U.el("div", "side-meta");
    box.setAttribute("aria-label", "数据源信息");
    const row = function (label, value, title) {
      const r = U.el("div", "sm-row");
      r.appendChild(U.el("span", "", label));
      const b = U.el("b", "", value);
      if (title) b.title = title;
      r.appendChild(b);
      return r;
    };
    box.appendChild(row("数据源", name, name));
    box.appendChild(row("更新人", byText, by));
    box.appendChild(row("更新时间", at, at));
    return box;
  }

  function side(view) {
    const el = U.el("aside", "side");
    el.innerHTML = '<div class="brand"><div class="mk"><img src="./assets/icon-192.png" alt="" width="38" height="38"></div><div>' + brandTitle() + '<small>' + U.esc(docLabel()) + '</small></div></div>';
    const scroll = U.el("div", "navscroll");
    const pin = auditPin(view);
    if (pin) scroll.appendChild(pin);
    const tree = navTree(view);
    scroll.appendChild(navRow(tree));
    scroll.appendChild(tree);
    el.appendChild(scroll);
    const meta = sideMeta();
    if (meta) el.appendChild(meta);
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
    head.innerHTML = '<div>' + brandTitle() + '<div style="font-size:11.5px;opacity:.75;margin-top:2px">' + U.esc(docLabel()) + '</div></div>';
    const x = U.el("button", "mx", "\u00d7");
    x.setAttribute("aria-label", "\u5173\u95ed\u5bfc\u822a");
    x.onclick = closeMNav;
    head.appendChild(x);
    mnavEl.appendChild(head);
    const scroll = U.el("div", "navscroll");
    const pin = auditPin(view, closeMNav);
    if (pin) scroll.appendChild(pin);
    const tree = navTree(view, closeMNav);
    scroll.appendChild(navRow(tree, closeMNav));
    scroll.appendChild(tree);
    mnavEl.appendChild(scroll);
    const meta = sideMeta();
    if (meta) mnavEl.appendChild(meta);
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
    if (auditOnly()) { auditDataPage(main); return; }
    const D = root.DATA;
    const src = srcInfo();
      const wrap = U.el("div", "grid");
    wrap.style.gap = "14px";

    /* 数据源面板 */
    const info = U.el("div");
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
      ? "WPS 多维表格云端快照"
      : srcKind === "xlsx"
        ? "本机 Excel 工作簿"
        : "随站点发布的内置数据";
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
    const refresh = U.el("button", "btn ds-refresh", "同步");
    refresh.type = "button";
    refresh.title = "立即从云端同步一次最新数据，不受 1 小时缓存限制";
    refresh.onclick = function () {
      if (!root.SZBoot || !root.SZBoot.refresh) { toast("当前页面不支持同步，请按 Ctrl+F5 重新加载。", true); return; }
      refresh.disabled = true;
      const old = refresh.textContent;
      refresh.textContent = "同步中…";
      root.SZBoot.refresh().then(function (r) {
        refresh.disabled = false;
        refresh.textContent = old;
        if (r && r.changed) return; // 已经在重开页面
        if (r && r.ok) { toast("已更新至最新数据（获取时间 " + fmtAt(r.at) + "）。"); return; }
        if (r && r.reason === "not-cloud") { toast("本地 Excel 不自动更新，请切换数据源后重新导入。", true); return; }
        if (r && r.reason === "no-cloud") { toast("云端暂无数据，请先在 WPS 中执行推送。", true); return; }
        toast("未连接云端，请稍后重试。", true);
      });
    };
    if (head) head.appendChild(refresh);

    let synced = "";
    try { synced = sessionStorage.getItem("szw5_synced_at") || ""; sessionStorage.removeItem("szw5_synced_at"); } catch (e) {}
    if (synced && srcKind === "cloud") {
      setTimeout(function () { toast("已同步最新云端数据（" + fmtAt(synced) + "）。"); }, 300);
    }

    info.appendChild(dataActions());
    wrap.appendChild(U.card({ title: "数据源", hint: "当前使用的数据来源，每 1 小时检查更新", body: info }));

    /* 审班数据源：独立于人员台账，只影响审班提示；紧跟在“数据源”板块下面 */
    if (root.SZAuditView && root.SZAuditView.dataSourceCard) {
      try {
        const auBody = root.SZAuditView.dataSourceCard({ toast: toast });
        wrap.appendChild(U.card({ title: "审班数据源", hint: "独立于人员台账，仅存本机", body: auBody }));
      } catch (e) { /* 审班模块异常不影响数据页 */ }
    }

    /* 标准化库：清洗后的实体视图，页面按“问题”查这里，不再各扫一张工作表 */
    if (D.db) {
      const s = D.db.stats || {};
      const dw = U.el("div");
      const kd = U.el("div", "grid kpis");
      kd.appendChild(U.kpi({ label: "人员", value: s.people || 0, sub: "主档 + 阶段" }));
      kd.appendChild(U.kpi({ label: "资质记录", value: s.credentials || 0, sub: (s.credentialPeople || 0) + " 人有到期证据" }));
      kd.appendChild(U.kpi({ label: "事件", value: s.events || 0, sub: (s.eventPeople || 0) + " 人有记录" }));
      kd.appendChild(U.kpi({ label: "飞行经历", value: s.flights || 0, sub: (s.flightKnown || 0) + " 人有最近飞行日期" }));
      dw.appendChild(kd);
      const dh = U.el("div", "mini gray");
      dh.style.marginTop = "8px";
      dh.textContent = "资质：有效 " + ((s.cred && s.cred.valid) || 0) + " · 待核 " + ((s.cred && s.cred.unverified) || 0) +
        " · 缺失 " + ((s.cred && s.cred.missing) || 0) + " · 30 天内 " + ((s.cred && s.cred.d30) || 0) +
        "；经历：180 天未航线 " + ((s.exp && s.exp.route180) || 0) + " · 无最近飞行日期 " + ((s.exp && s.exp.routeUnknown) || 0) +
        "。统计范围：全部标准化数据。";
      dw.appendChild(dh);
      wrap.appendChild(U.card({ title: "标准化数据层", body: dw }));
    }

    main.appendChild(wrap);
  }

  /* 仅审班模式的数据页：只放「人员台账未导入」说明 + 审班数据源 + 重点人员名单管理。
     导入整份台账后回到完整模式（审班表保留），不必退出重进。 */
  function auditDataPage(wrap) {
    const grid = U.el("div", "grid");
    grid.style.gap = "14px";
    const box = U.el("div");
    box.innerHTML = '<div class="mini gray" style="line-height:1.7">当前只导入了审班任务表，没有人员台账。审班提示按「任务表 + 重点人员名单」运行；人员名册、资质预警与晋升要导入整份台账后才会出现。</div>';
    const bar = U.el("div", "dsacts");
    bar.style.marginTop = "12px";
    const b = U.el("button", "btn primary", "导入整份台账");
    const f = U.el("input");
    f.type = "file"; f.accept = ".xlsx"; f.style.display = "none";
    b.onclick = function () { f.click(); };
    f.onchange = function () { if (f.files && f.files[0]) runImport(f.files[0], function (m, bad) { toast(m, bad); }); };
    bar.appendChild(b);
    bar.appendChild(f);
    box.appendChild(bar);
    grid.appendChild(U.card({ title: "人员台账", hint: "尚未导入", body: box }));

    /* 审班数据源卡片本身就带重点人员名单的上传/替换/清除和管理员统计 */
    if (root.SZAuditView && root.SZAuditView.dataSourceCard) {
      try {
        const auBody = root.SZAuditView.dataSourceCard({ toast: toast });
        grid.appendChild(U.card({ title: "审班数据源", hint: "独立于人员台账，仅存本机", body: auBody }));
      } catch (e) { /* 审班模块异常不影响数据页 */ }
    }
    wrap.appendChild(grid);
  }

  async function runImport(f, say) {
    try {
      if (!root.SZXlsx || !root.SZIngest || !root.SZEngine) { say("页面缺少解析脚本，请刷新后再试。", true); return; }
      say("正在解析 " + f.name + "…");
      const sheets = await root.SZXlsx.readSheets(f);
      say("正在校验 " + sheets.list.length + " 张表…");
      const res = root.SZIngest.run(sheets.list);
      if (!res.ok) { say("未解析出人员，请检查「人员基础信息」表头是否位于首行。", true); return; }
      say("解析完成（" + sheets.list.length + " 张表 / " + res.stats.people + " 人），正在计算…");
      const data = root.SZEngine.computeEngine(res.tables);
      if (root.SZRaw) data.raw = root.SZRaw.pick(res.tables);
      if (data.meta) data.meta.asOf = data.meta.today;
      if (!data.people || !data.people.length) { say("未生成人员数据。", true); return; }
      const now = new Date(), zz = function (x) { return String(x).padStart(2, "0"); };
      const at = now.getFullYear() + "-" + zz(now.getMonth() + 1) + "-" + zz(now.getDate()) +
        " " + zz(now.getHours()) + ":" + zz(now.getMinutes());
      try {
        localStorage.setItem("szw5_data_v1", JSON.stringify(data));
        /* local:true 是关键：没有它，boot.js 会把「刚导入的数据」当成超过 5 分钟的
           老缓存，刷新后悄悄换回 data.js，用户以为导入丢了。 */
        localStorage.setItem("szw5_data_src_v1", JSON.stringify({ kind: "xlsx", local: true, name: f.name, at: at }));
        localStorage.setItem("szw5_import_report_v1", JSON.stringify(root.SZIngest.report(res, { file: f.name })));
      } catch (e) { say("浏览器存储空间不足，无法保存（" + (e.message || e) + "）。", true); return; }
      say("已生成 " + data.people.length + " 人数据，正在打开…");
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
    if (!auditOnly() && (!root.DATA || !root.DATA.people)) return; // 交给 boot.js 的引导页
    const full = (location.hash || "#/audit").replace(/^#\/?/, "");
    const key = full.split("?")[0] || "audit";
    const pm = key.match(/^person\/(.+)$/);
    const isPerson = !!pm;
    /* 仅审班模式只开放两个页面：其余地址一律送回审班页 */
    if (auditOnly() && key !== "audit" && key !== "data") { location.replace("#/audit"); return; }
    /* 数据被清空（例如清掉审班表）后不要再往空壳上渲染，回到导入引导页 */
    if (!hasData() && !auditOnly()) { location.reload(); return; }
    if (!isPerson) root.__backHash = location.hash || "#/audit";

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
    wrap.id = "main";
    wrap.tabIndex = -1;
    main.appendChild(wrap);

    /* 打印页眉：屏幕上是隐藏的，@media print 才显示；签字栏供经理手签后扫描 */
    const ph = U.el("div", "printhead");
    ph.innerHTML = '<div class="ph-t">飞行技术台账 · ' + U.esc(docLabel()) + '</div>' +
      '<div class="ph-s"></div>' +
      '<div class="ph-sign">审核签字：____________________　　日期：____________________</div>';
    wrap.appendChild(ph);

    if (isPerson) {
      let id = pm[1], tab = "";
      try { id = decodeURIComponent(id); } catch (e) { /* 保持原样 */ }
      tab = (U.qs() || {}).tab || "overview";
      wrap.insertAdjacentHTML("beforeend", root.SZPerson.render(id, tab));
      U.adaptTables(wrap);
      if (U.a11y) U.a11y(main);
      app.appendChild(sideEl);
      app.appendChild(main);
      document.title = "人员档案 · " + docLabel();
      resetScroll();
      return;
    }

    const C = (k) => function (w, c) { return root.SZChannel.render(w, { D: root.DATA, alerts: state.alerts }, k); };
    const VIEWS = {
      audit: root.SZAuditView, overview: root.SZCockpit, alerts: root.SZAlerts,
      people: root.SZRoster, focus: root.SZFocus, quals: root.SZMatrix, creds: root.SZCredential, health: root.SZHealth,
      lifecycle: root.SZLifecycleView,
      fo: C("fo"), cap: C("cap"), ins: C("ins"),
      upg: function (w) { return root.SZPromotion.renderUpg(w, { D: root.DATA, alerts: state.alerts }); },
      seat: function (w) { return root.SZPromotion.renderSeat(w, { D: root.DATA, alerts: state.alerts }); },
      events: root.SZEvents, team: root.SZTeam,
      cycle: root.SZCycleView, training: root.SZTrainingView, quality: root.SZQuality,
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
      const ppl = (root.DATA && root.DATA.people) || [];
      const auRow = auditOnly() ? auditRoster() : null;
      sub.textContent = (TITLES[key] || TITLES.overview)[0] + " · 数据源 " +
        (ppl.length ? srcName() : (auRow && auRow.source ? auRow.source : "未导入")) + " · " +
        (ppl.length ? "在册 " + ppl.length + " 人" : "仅审班") + " · 打印 " + stamp();
    }
    const tb = document.querySelector(".topbar");
    if (tb) document.documentElement.style.setProperty("--top-h", tb.offsetHeight + "px");
    if (U.adaptTables) U.adaptTables(document);
    if (U.a11y) U.a11y(document);
    document.title = (TITLES[key] || TITLES.overview)[0] + " · " + docLabel();
    resetScroll();
  }


  /* 跳到主要内容：body 会被整体重建，所以在每次搭壳时补一次 */
  function ensureSkip() {
    if (document.querySelector(".skip-link")) return;
    const a = document.createElement("a");
    a.className = "skip-link";
    a.href = "#main";
    a.textContent = "跳到主要内容";
    document.body.insertBefore(a, document.body.firstChild);
  }

  /* 无数据：先搭一个空壳，再用遮罩挡住，只留"导入"这一件事 */
  function skeleton() {
    const app = document.createElement("div");
    app.className = "app"; app.id = "app";
    document.body.innerHTML = "";
    document.body.appendChild(app);
    ensureSkip();
    app.appendChild(side("overview"));
    const main = U.el("main", "main");
    main.appendChild(topbar("overview"));
    const wrap = U.el("div", "wrap");
    wrap.id = "main";
    wrap.tabIndex = -1;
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
    card.innerHTML = '<h2>尚未导入数据</h2>' +
      '<p class="ng-p">本站点仅提供页面程序，不含数据。请导入整份台账工作簿（.xlsx，48 张表）。</p>' +
      '<div class="ng-drop" id="ngDrop"><b>选择整份工作簿</b><span>.xlsx · 导入全部工作表</span></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" id="ngPick">选择整份工作簿</button>' +
      '<button class="btn ghost" id="ngAuditPick">只导入审班任务表</button></div>' +
      '<div class="ng-note" style="margin-top:6px">只导入审班表时，进入后只开放「审班提示」和「数据源」两页；人员台账可以之后在数据源页补导入。</div>' +
      '<div class="ng-state" id="ngState"></div>' +
      '<div class="ng-note">文件仅在本机解析，不上传。导入后保存在本机，下次打开可直接进入。</div>';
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

    /* 只有飞行任务表时：先导入审班表，进入后只开审班页 */
    const af = U.el("input");
    af.type = "file"; af.accept = ".xlsx"; af.style.display = "none";
    host.appendChild(af);
    const apick = document.getElementById("ngAuditPick");
    if (apick) apick.onclick = function () { af.click(); };
    af.onchange = async function () {
      const file = af.files && af.files[0];
      if (!file) return;
      if (!root.SZAuditData || !root.SZAuditData.parseFile) { say("页面缺少审班解析脚本，请刷新后再试。", true); return; }
      say("正在解析审班任务表 " + file.name + "…");
      try {
        const d = await root.SZAuditData.parseFile(file, root.DATA);
        root.SZAuditData.save(d);
        say("已导入 " + ((d.flights || []).length) + " 班，正在打开…");
        setTimeout(function () { location.reload(); }, 260);
      } catch (e) { say("解析失败：" + (e && e.message ? e.message : e), true); }
    };
  }

  /* 线上还没有数据时：只显示「正在加载」，绝不出现导入界面。
     boot.js 会把云端快照取回来再刷新；取不到时由 boot.js 给出兜底页。 */
  function loadingGate() {
    const host = U.el("div", "needgate");
    const card = U.el("div", "ngcard");
    card.innerHTML = '<h2>正在加载数据</h2>' +
      '<div class="ng-spin" aria-hidden="true"></div>' +
      '<p class="ng-p">正在获取云端最新快照，通常需要数秒。</p>' +
      '<p class="ng-note" id="ngWait">如长时间停留，请返回登录页重试。</p>' +
      '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="ngBack">返回登录页</button></div>';
    host.appendChild(card);
    document.body.appendChild(host);
    const back = document.getElementById("ngBack");
    if (back) back.onclick = function () { location.href = "/?logout=1"; };
  }

  function start() {
    // 先自检：脚本没凑齐时给一张写清缺了谁的卡片，避免只留白屏 + .LEVEL/.qs 这类天书报错
    if (root.SZBoot && root.SZBoot.selfCheck) {
      const missing = root.SZBoot.selfCheck();
      if (missing.length) { root.SZBoot.reportMissing(missing); return; }
    }
    /* 只导入了审班任务表：直接进审班页，不摆“请导入整份台账”的遮罩 */
    if (auditOnly()) {
      state.alerts = [];
      mountShell("#/audit");
      return;
    }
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
    mountShell("#/audit");
  }

  /* 搭外壳：清 body、放 skip-link、就位身份与名单，然后按 hash 渲染。
     默认落在审班提示（#/audit）；仅审班模式也走这里。 */
  function mountShell(defaultHash) {
    const app = document.createElement("div");
    app.className = "app";
    app.id = "app";
    document.body.innerHTML = "";
    document.body.appendChild(app);
    ensureSkip();
    if (!location.hash) {
      /* 冷启动（含门禁登录后跳回 /）：默认审班提示，并把筛选重置到「需提示」，
         不让上次留在「全部/待处理」的记忆影响首屏。 */
      root.__coldEntry = true;
      try { history.replaceState(null, "", location.pathname + location.search + defaultHash); }
      catch (e) { location.hash = defaultHash; }
    }
    /* 身份（管理员/普通）与精简名单先就位，再渲染：否则普通用户会先看到管理员按钮/两列原因。 */
    const readySession = root.SZSession && root.SZSession.ensure ? root.SZSession.ensure() : Promise.resolve();
    const readyFocus = root.SZFocusData && root.SZFocusData.ensure ? root.SZFocusData.ensure() : Promise.resolve();
    Promise.all([readySession, readyFocus]).then(function () {
      // 名单晚到时，按最新名单重算本机审班提示
      try { if (root.SZAuditData && root.SZAuditData.load) root.SZAuditData.load(); } catch (e) {}
      route();
    }, function () { route(); });
    window.addEventListener("hashchange", route);
    window.addEventListener("resize", function () {
      const tb = document.querySelector(".topbar");
      if (tb) document.documentElement.style.setProperty("--top-h", tb.offsetHeight + "px");
      if (U.adaptTables) U.adaptTables(document);
    if (U.a11y) U.a11y(document);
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







