/* 晋升通道：三条通道各占一页（副驾驶 / 机长 / 教员）。
   每页 = 通道 KPI + 阶段漏斗 + 阶段看板（卡片带标签与进度条）+ 卡点与待动作 + 通道专属清单。 */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const CH = {
    fo: {
      t: "副驾驶晋升",
      sub: "A1 → A2 → B → C → D → E · 每段差什么",
      stages: ["STU", "CP_A1", "CP_A2", "CP_B", "CP_C", "CP_D", "CP_E"]
    },
    cap: {
      t: "机长晋升",
      sub: "Z → A → C → D → E → F（高阶） · 分控线与拟升级",
      stages: ["CAP_Z", "CAP_A", "CAP_C", "CAP_D", "CAP_E", "CAP_F"]
    },
    ins: {
      t: "教员资格",
      sub: "教员等级 · 带飞学员 · 36 个月更新",
      stages: ["INS"]
    }
  };

  /* 各阶段晋升规则（摘要口径；条款以《飞行技术管理手册》R08-28 原文为准） */
  const RULES = {
    STU: { next: "A1 类副驾驶（初始训练后）", text: "完成初始训练与本场带飞检查后进入 A1；该阶段硬性项数据源未单列，以训练记录为准。" },
    CP_A1: { next: "A2 类副驾驶（自动晋级）", text: "建立航线运行经历：航线 ≥25h、100h 航线经历（本场训练检查合格后 120 天内）、跟班 2 个航段、本阶段起落 4 个。", clause: "3.4.4.3 建立航线运行经历" },
    CP_A2: { next: "B 类副驾驶（晋级检查）", text: "转 B 类积累起落 ≥30 个、本机型经历 ≥300h、完成报务培训与一体化培训。" },
    CP_B: { next: "C 类副驾驶（晋级检查）", text: "积累起落 ≥100 个、本机型经历 ≥600h、完成一体化培训。" },
    CP_C: { next: "D 类副驾驶（晋级检查）", text: "积累起落 ≥200 个、本机型经历 ≥1500h、完成一体化培训。" },
    CP_D: { next: "E 类副驾驶（升级训练）", text: "起落缺口 ≤0；升级次数满 3 次转资深副驾驶，不再进入升级训练；升级训练准入年龄 <45 岁。" },
    CP_E: { next: "巡航机长（Z）", text: "左座累计时间 ≥250h、左座累计起落 ≥80 个，并完成航线飞行技术检查。" },
    CAP_Z: { next: "A 类机长（首聘聘任）", text: "左座建立 25h/10 个起落的运行经历后可申请航线飞行技术检查；检查合格后按规定聘任 A 类机长。", clause: "3.4.4.6 机长聘任前的检查和审批" },
    CAP_A: { next: "C 类机长", text: "二检通过后 210 个日历日内完成转 C 类检查；超过 180 天为内控提醒；逾期降为 D 类副驾驶并视为终止一次升级训练。", clause: "3.4.4.8(4)e 二检后 210 日历日转 C" },
    CAP_C: { next: "D 类机长", text: "按机长技术等级划分与运行限制，满足 C 类机长的经历、检查与运行限制要求后进入 D 类。", clause: "3.4.4.8 机长技术等级划分及运行限制" },
    CAP_D: { next: "E 类机长", text: "按机长技术等级划分与运行限制，满足 D 类机长的经历、检查与运行限制要求后进入 E 类。", clause: "3.4.4.8 机长技术等级划分及运行限制" },
    CAP_E: { next: "F 类机长 / 教员", text: "进入高阶机长或教员通道，按高阶机长资格与教员等级要求执行。", clause: "3.4.4.8 机长技术等级划分及运行限制" },
    CAP_F: { next: "教员通道", text: "F 类机长按教员资格要求进入教员通道。" },
    INS: { next: "—", text: "教员资格每 36 个月更新一次（更新区间以手册为准），需保留带飞学员与检查记录。" }
  };

  function rulesOf(p) {
    const r = RULES[p.stage] || {};
    const next = r.next || "—";
    const cite = r.clause ? r.clause : "3.4.4.5 升级训练培训规定";
    const conds = (p.items || []).map(function (i) {
      const st = i.met === true ? "ok" : i.met === false ? "bad" : "unk";
      const icon = st === "ok" ? "✓" : st === "bad" ? "!" : "○";
      const need = i.need !== null && i.need !== undefined && i.need !== ""
        ? U.esc(String(i.need)) + (i.unit ? " " + U.esc(i.unit) : "") : "";
      return '<li class="rc-' + st + '"><span class="rc">' + icon + "</span><div>" + U.esc(i.name) +
        (need ? '<span class="mini gray">需 ' + need + "</span>" : "") + "</div></li>";
    }).join("");
    return '<div class="nextstage"><span class="k">下一阶段</span><b>' + U.esc(next) + "</b>" +
      (r.text ? '<div class="nstx">' + U.esc(r.text) + "</div>" : "") + "</div>" +
      (conds ? '<ul class="ruleconds">' + conds + "</ul>" : "") +
      '<div class="cite">依据《飞行技术管理手册》R08-28 · ' + U.esc(cite) + "（以手册原文为准）</div>";
  }

  /* ---------- 小工具 ---------- */

  function ratio(p) {
    const items = (p.items || []).filter(function (i) {
      return i.need !== null && i.need !== undefined && i.need !== 0 && i.need !== "";
    });
    if (!items.length) return null;
    return Math.round(items.filter(function (i) { return i.met; }).length / items.length * 100);
  }
  function unmet(p) { return (p.items || []).filter(function (i) { return i.met === false; }); }
  function hasItems(p) { return (p.items || []).length > 0; }
  function overdue(p) {
    const c = p.pipe && p.pipe.ctlLeft;
    return c !== null && c !== undefined && c < 0;
  }
  function days(p) {
    if (!p.stageSince) return null;
    const t = Date.parse(String(p.stageSince).slice(0, 10));
    if (isNaN(t)) return null;
    const base = Date.parse(String((root.DATA.meta || {}).today || "").slice(0, 10));
    return Math.round(((isNaN(base) ? Date.now() : base) - t) / 86400000);
  }
  function levelOf(p) {
    if (overdue(p)) return "red";
    const c = p.pipe && p.pipe.ctlLeft;
    if (c !== null && c !== undefined) return c <= 60 ? "amber" : c <= 90 ? "yellow" : "green";
    const r = ratio(p);
    if (r === null) return "gray";
    return r >= 100 ? "green" : "navy";
  }
  function itemText(i) {
    const cur = i.cur === null || i.cur === undefined || i.cur === "" ? "—" : i.cur;
    const need = i.need !== null && i.need !== undefined && i.need !== "" ? " / " + i.need + (i.unit || "") : "";
    return i.name + " " + cur + need;
  }

  /* ---------- 卡片 ---------- */

  function card(p, onOpen) {
    const n = U.el("button", "ccard");
    n.type = "button";
    const r = ratio(p);
    const un = unmet(p);
    const lv = levelOf(p);
    const dd = days(p);
    const chips = [];

    un.slice(0, 2).forEach(function (i) {
      chips.push('<span class="chip red">缺 ' + U.esc(itemText(i)) + "</span>");
    });
    if (un.length > 2) chips.push('<span class="chip red">+ ' + (un.length - 2) + " 项</span>");
    if (!un.length && hasItems(p)) chips.push('<span class="chip green">硬性项已齐</span>');
    if (!hasItems(p)) chips.push('<span class="chip gray">未录入硬性项</span>');
    if (overdue(p)) chips.push('<span class="chip red">超期 ' + Math.abs(p.pipe.ctlLeft) + " 天</span>");
    if (p.upg && p.upg.times >= 2) chips.push('<span class="chip amber">升级 ' + p.upg.times + " 次</span>");

    const foot = [];
    if (dd !== null && dd >= 0) foot.push("本阶段 " + dd + " 天");
    if (p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined) {
      foot.push(p.pipe.ctlLeft < 0 ? "分控线已过" : "分控线剩 " + p.pipe.ctlLeft + " 天");
    }
    if (p.upg && p.upg.totalH) foot.push("总经历 " + p.upg.totalH + "h");

    n.innerHTML =
      '<div class="ctop"><b>' + U.esc(p.name) + "</b>" +
        '<span class="chip gray">' + U.esc(p.unit || "—") + "</span></div>" +
      '<div class="cprog"><div class="tr"><div class="fl lv-' + lv + '" style="width:' + (r === null ? 0 : r) + '%"></div></div>' +
        "<span>" + (r === null ? "—" : r + "%") + "</span></div>" +
      '<div class="cchips">' + chips.join("") + "</div>" +
      (foot.length ? '<div class="cfoot"><span>' + U.esc(foot[0]) + "</span><span>" + U.esc(foot[foot.length - 1]) + "</span></div>" : "");

    n.onclick = function () { onOpen(p); };
    return n;
  }

  /* ---------- 抽屉 ---------- */

  function drawer(p, alerts) {
    const secs = [];
    const pos = '<dl class="posgrid">' +
      "<dt>本阶段</dt><dd>" + U.esc(p.stageLabel || "—") + "</dd>" +
      "<dt>起始</dt><dd>" + U.esc(p.stageSince || "—") +
        (p.sinceSrc ? ' <span class="mini gray">' + U.esc(p.sinceSrc) + "</span>" : "") + "</dd>" +
      "<dt>班组</dt><dd>" + U.esc(p.unit || "—") + "</dd>" +
      "<dt>工号</dt><dd>" + U.esc(p.id || "—") + "</dd></dl>";
    secs.push({ h: "位置", html: pos });

    const pipe = p.pipe || {};
    if (pipe.ctlName) {
      const tile = function (k, v, unit, tone) {
        return '<div class="stat' + (tone ? " " + tone : "") + '"><div class="k">' + k +
          '</div><div class="v">' + v + "<small>" + unit + "</small></div></div>";
      };
      const tiles = [];
      if (pipe.used !== null && pipe.used !== undefined) tiles.push(tile("已用", pipe.used, "天", ""));
      if (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined) {
        tiles.push(pipe.ctlLeft < 0 ? tile("已超期", Math.abs(pipe.ctlLeft), "天", "red")
          : tile("剩余", pipe.ctlLeft, "天", pipe.ctlLeft <= 60 ? "amber" : ""));
      }
      if (pipe.gap !== null && pipe.gap !== undefined) tiles.push(tile("起落差", pipe.gap, "个", pipe.gap > 0 ? "amber" : "green"));
      secs.push({
        h: "分控线",
        html: '<div class="ctlname">' + U.esc(pipe.ctlName) + "</div>" +
          (tiles.length ? '<div class="statrow">' + tiles.join("") + "</div>" : "") +
          (pipe.eta ? '<div class="note">按当前节奏预计 <b>' + U.esc(pipe.eta) + "</b> 达成</div>" : "")
      });
    }

    if (hasItems(p)) {
      const bad = p.items.filter(function (i) { return i.met !== true; });
      const ok = p.items.filter(function (i) { return i.met === true; });
      if (bad.length) secs.push({ h: "未满足（" + bad.length + " 项）", tone: "red", html: '<div class="itemlist">' + bad.map(U.itemRow).join("") + "</div>" });
      if (ok.length) secs.push({ h: "已满足（" + ok.length + " 项）", tone: "green", html: '<div class="itemlist">' + ok.map(U.itemRow).join("") + "</div>" });
    }

    if (p.upg) {
      const u = p.upg;
      secs.push({
        h: "拟升级",
        html: "总经历 <b>" + (u.totalH || "—") + "</b> h · 总起落 <b>" + (u.totalLdg || "—") + "</b> 个" +
          "<br>升级次数 <b>" + (u.times === null || u.times === undefined ? "—" : u.times) + "</b> / 3" +
          (u.lastCheck ? "<br>上次检查 " + U.esc(u.lastCheck) : "") +
          (u.remark ? "<br><span class='mini gray'>" + U.esc(u.remark) + "</span>" : "")
      });
    }
    if (p.teacher) {
      const t = p.teacher;
      secs.push({
        h: "教员",
        html: "等级 <b>" + U.esc(t.level || "—") + "</b> · 来源 " + U.esc(t.source || "—") +
          "<br>带飞学员 " + (t.students && t.students.length ? U.esc(t.students.join("、")) : "—")
      });
    }
    if (alerts.length) {
      secs.push({
        h: "预警（" + alerts.length + " 条）",
        tone: "red",
        html: alerts.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer"><div class="dot" style="background:var(--' + a.level + ')"></div>' +
            '<div><div class="tt">' + U.esc(a.topic) + '</div><div class="dd">' + U.esc(a.evidence || "") + "</div></div></div>";
        }).join("")
      });
    }
    /* 晋升规则放最下面：下一阶段 + 条件清单 + 依据 */
    secs.push({ h: "晋升规则", tone: "navy", html: rulesOf(p) });
    U.openDrawer({ title: p.name + " · " + p.stageLabel, sub: U.esc(p.unit) + " 班组 · 工号 " + U.esc(p.id || "—"), sections: secs });
    const body = document.getElementById("dwBody");
    [].slice.call(body.querySelectorAll(".li[data-rid]")).forEach(function (n) {
      n.onclick = function () {
        const a = alerts.filter(function (x) { return x.ruleId === n.getAttribute("data-rid"); })[0];
        if (a) U.alertDrawer(a);
      };
    });
  }

  /* ---------- 页面 ---------- */

  function render(wrap, ctx, key) {
    const D = ctx.D;
    const cfg = CH[key] || CH.fo;
    const people = D.people.filter(function (p) { return cfg.stages.indexOf(p.stage) >= 0; });
    const alerts = ctx.alerts || [];

    /* 1. KPI */
    const kpis = U.el("div", "grid kpis");
    const over = people.filter(overdue).length;
    const ready = people.filter(function (p) { return hasItems(p) && !unmet(p).length; }).length;
    const unknown = people.filter(function (p) { return p.status && p.status.key === "unknown"; }).length;
    const dist = cfg.stages.map(function (s) {
      const n = people.filter(function (p) { return p.stage === s; }).length;
      return n ? { s: s, n: n } : null;
    }).filter(Boolean);
    kpis.appendChild(U.kpi({ label: cfg.t, value: people.length, sub: dist.slice(0, 3).map(function (x) { return stageLabel(x.s).replace(" 类副驾驶", "").replace("（高阶）", "") + " " + x.n; }).join(" · ") }));
    kpis.appendChild(U.kpi({ label: "超分控线", value: over, level: over ? "red" : "", sub: over ? "本月必须处理" : "无超期" }));
    kpis.appendChild(U.kpi({ label: "硬性项已齐", value: ready, level: ready ? "green" : "", sub: "可直接报检" }));
    kpis.appendChild(U.kpi({ label: "数据不全", value: unknown, level: unknown ? "gray" : "", sub: "补数据才能判进度" }));
    wrap.appendChild(kpis);

    let stageFilter = null;

    /* 2. 阶段漏斗 */
    const fc = U.el("div", "card");
    fc.appendChild(header("阶段漏斗", people.length + " 人 · 拖到下一段要补什么"));
    const fb = U.el("div", "body");
    const funnel = U.el("div", "funnel");
    const maxN = Math.max.apply(null, dist.map(function (x) { return x.n; }).concat([1]));
    cfg.stages.forEach(function (s) {
      const list = people.filter(function (p) { return p.stage === s; });
      if (!list.length) {
        funnel.innerHTML += '<div class="fr empty-row"><span class="fn">' + U.esc(stageLabel(s)) + '</span><div class="fb"><i style="width:0"></i></div><span class="fv">0</span><span class="fp">—</span><span class="fo">—</span></div>';
        return;
      }
      const label = list[0].stageLabel || stageLabel(s);
      const ratios = list.map(ratio).filter(function (x) { return x !== null; });
      const avg = ratios.length ? Math.round(ratios.reduce(function (a, b) { return a + b; }, 0) / ratios.length) : null;
      const od = list.filter(overdue).length;
      const row = U.el("div", "fr");
      row.innerHTML =
        '<span class="fn">' + U.esc(label) + "</span>" +
        '<div class="fb"><i style="width:' + Math.round(list.length / maxN * 100) + '%"></i></div>' +
        '<span class="fv">' + list.length + "</span>" +
        '<span class="fp">' + (avg === null ? "—" : "均 " + avg + "%") + "</span>" +
        '<span class="fo' + (od ? " hot" : "") + '">' + (od ? "超 " + od : "—") + "</span>";
      row.style.cursor = "pointer";
      row.onclick = function () {
        stageFilter = stageFilter === s ? null : s;
        buildTabs();
        paint();
        kc.scrollIntoView({ block: "start", behavior: "smooth" });
      };
      funnel.appendChild(row);
    });
    fb.appendChild(funnel);
    fc.appendChild(fb);
    wrap.appendChild(fc);

    /* 3. 阶段看板：每段一条区，可切换「表格 / 卡片」 */
    const MODE_KEY = "szx_channel_mode_v1";
    const kc = U.el("div", "card");
    const kh = header("阶段看板");
    kh.classList.add("board-h");
    const tabs = U.el("div", "stabs");
    kh.appendChild(tabs);
    const ctl = U.el("div", "modebtn");
    ctl.innerHTML = '<button type="button" class="btn tiny" data-m="table">表格</button>' +
      '<button type="button" class="btn tiny" data-m="card">卡片</button>';
    kh.appendChild(ctl);
    kc.appendChild(kh);
    const kbody = U.el("div", "body");
    kc.appendChild(kbody);
    wrap.appendChild(kc);

    const open = function (p) {
      drawer(p, alerts.filter(function (a) { return a.pid === p.id; }));
    };

    function tableBlock(list) {
      const tbl = U.el("table", "tbl ch");
      tbl.innerHTML = "<thead><tr><th>姓名</th><th>班组</th><th>本阶段</th><th>进度</th><th>未达标项</th><th>分控线</th></tr></thead>";
      const tbody = U.el("tbody");
      list.forEach(function (p) {
        const r = ratio(p);
        const un = unmet(p);
        const lv = levelOf(p);
        const dd = days(p);
        const chips = [];
        un.slice(0, 2).forEach(function (i) { chips.push('<span class="chip red">缺 ' + U.esc(itemText(i)) + "</span>"); });
        if (un.length > 2) chips.push('<span class="chip red">+ ' + (un.length - 2) + "</span>");
        if (!un.length && hasItems(p)) chips.push('<span class="chip green">硬性项已齐</span>');
        if (!hasItems(p)) chips.push('<span class="chip gray">未录入硬性项</span>');
        const left = p.pipe && p.pipe.ctlLeft;
        const line = left === null || left === undefined ? "—"
          : left < 0 ? '<span class="chip red">超期 ' + (-left) + " 天</span>"
          : left <= 60 ? '<span class="chip amber">剩 ' + left + " 天</span>"
          : '<span class="chip gray">剩 ' + left + " 天</span>";
        const tr = U.el("tr");
        tr.innerHTML = '<td class="mname"><b>' + U.esc(p.name) + "</b></td>" +
          "<td>" + U.esc(p.unit || "—") + "</td>" +
          "<td>" + (dd === null ? "—" : dd + " 天") + "</td>" +
          "<td>" + (r === null ? '<span class="mini gray">—</span>'
            : '<div class="tprog"><div class="tr"><div class="fl lv-' + lv + '" style="width:' + r + '%"></div></div><span>' + r + "%</span></div>") + "</td>" +
          '<td class="tgap">' + chips.join("") + "</td>" +
          "<td>" + line + "</td>";
        tr.style.cursor = "pointer";
        tr.onclick = function () { open(p); };
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      return tbl;
    }

    function paint() {
      kbody.innerHTML = "";
      const mode = getMode();
      [].slice.call(ctl.querySelectorAll("button")).forEach(function (b) {
        b.className = "btn tiny" + (b.getAttribute("data-m") === mode ? " on" : "");
      });
      const stages = stageFilter ? cfg.stages.filter(function (s) { return s === stageFilter; }) : cfg.stages;
      stages.forEach(function (s) {
        const list = people.filter(function (p) { return p.stage === s; }).slice().sort(function (a, b) {
          const ra = ratio(a), rb = ratio(b);
          const x = ra === null ? -1 : ra, y = rb === null ? -1 : rb;
          if (y !== x) return y - x;                                   // 完成度高的在前
          const la = a.pipe ? a.pipe.ctlLeft : null, lb = b.pipe ? b.pipe.ctlLeft : null;
          if (la !== null && lb !== null && la !== lb) return la - lb; // 同样完成度，临期/超期的在前
          return 0;
        });
        const label = list.length ? list[0].stageLabel : stageLabel(s);
        const ratios = list.map(ratio).filter(function (x) { return x !== null; });
        const avg = ratios.length ? Math.round(ratios.reduce(function (a, b) { return a + b; }, 0) / ratios.length) : null;
        const blk = U.el("div", "stageblock");
        const head = U.el("div", "sbhead");
        head.innerHTML = "<b>" + U.esc(label) + '</b><span class="tag navy">' + list.length + " 人</span>" +
          '<div class="sbprog"><div class="tr"><div class="fl" style="width:' + (avg || 0) + '%"></div></div><span>' +
          (avg === null ? "—" : avg + "%") + "</span></div>";
        blk.appendChild(head);
        const body = U.el("div", mode === "card" ? "sbg" : "tblwrap");
        if (!list.length) body.appendChild(U.el("div", "empty", "—"));
        else if (mode === "card") list.forEach(function (p) { body.appendChild(card(p, open)); });
        else body.appendChild(tableBlock(list));
        blk.appendChild(body);
        kbody.appendChild(blk);
      });
    }

    function shortStage(s) {
      return stageLabel(s).replace(" 类副驾驶", "").replace("（高阶）", "");
    }
    function buildTabs() {
      tabs.innerHTML = "";
      const all = U.el("button", "stab" + (stageFilter === null ? " on" : ""), "全部<b>" + people.length + "</b>");
      all.onclick = function () { stageFilter = null; buildTabs(); paint(); };
      tabs.appendChild(all);
      cfg.stages.forEach(function (s) {
        const n = people.filter(function (p) { return p.stage === s; }).length;
        const b = U.el("button", "stab" + (stageFilter === s ? " on" : ""), U.esc(shortStage(s)) + "<b>" + n + "</b>");
        b.onclick = function () { stageFilter = stageFilter === s ? null : s; buildTabs(); paint(); };
        tabs.appendChild(b);
      });
    }

    const MQ_PORTRAIT = root.matchMedia ? root.matchMedia("(orientation: portrait)") : null;
    function userMode() {
      try { return localStorage.getItem(MODE_KEY); } catch (e) { return null; }
    }
    function getMode() {
      const m = userMode();
      if (m) return m;
      return MQ_PORTRAIT && MQ_PORTRAIT.matches ? "card" : "table";  // 竖屏默认卡片，横屏默认表格
    }
    function syncModeBtns() {
      const m = getMode();
      [].slice.call(ctl.querySelectorAll("button")).forEach(function (b) {
        b.classList.toggle("on", b.getAttribute("data-m") === m);
      });
    }
    if (MQ_PORTRAIT && MQ_PORTRAIT.addEventListener) {
      MQ_PORTRAIT.addEventListener("change", function () { if (!userMode()) { syncModeBtns(); paint(); } });
    }
    [].slice.call(ctl.querySelectorAll("button")).forEach(function (b) {
      b.onclick = function () {
        try { localStorage.setItem(MODE_KEY, b.getAttribute("data-m")); } catch (e) {}
        syncModeBtns();
        paint();
      };
    });
    buildTabs();
    syncModeBtns();
    paint();
    /* 4. 卡点 + 待动作 */
    const hasGap = people.some(function (p) { return unmet(p).length > 0; });
    const hasAct = people.some(function (p) {
      return overdue(p) || (p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined && p.pipe.ctlLeft <= 90);
    });
    if (hasGap || hasAct) {
      const grid = U.el("div", "grid two");
      if (hasGap) grid.appendChild(gapCard(people));
      if (hasAct) grid.appendChild(actionCard(people, alerts));
      wrap.appendChild(grid);
    }

    /* 5. 通道专属：拟升级 / 带飞 */
    if (key === "cap") wrap.appendChild(upgCard(people));
    if (key === "ins") wrap.appendChild(teachCard(people));
  }

  function header(t, hint) {
    const h = U.el("header");
    h.appendChild(U.el("h3", null, t));
    if (hint) h.appendChild(U.el("span", "hint", hint));
    return h;
  }

  function stageLabel(s) {
    return ({ STU: "学员", CP_A1: "A1 类副驾驶", CP_A2: "A2 类副驾驶", CP_B: "B 类副驾驶", CP_C: "C 类副驾驶", CP_D: "D 类副驾驶", CP_E: "E 类副驾驶",
      CAP_Z: "巡航机长（Z）", CAP_A: "A 类机长", CAP_C: "C 类机长", CAP_D: "D 类机长", CAP_E: "E 类机长", CAP_F: "F 类机长（高阶）", INS: "教员" })[s] || s;
  }

  function gapCard(people) {
    const counter = {};
    people.forEach(function (p) { unmet(p).forEach(function (i) { counter[i.name] = (counter[i.name] || 0) + 1; }); });
    const top = Object.keys(counter).map(function (k) { return { k: k, n: counter[k] }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
    const c = U.el("div", "card");
    c.appendChild(header("本通道卡点", "按未达标项聚合 · 点条看是谁"));
    const b = U.el("div", "body");
    if (!top.length) b.appendChild(U.el("div", "empty", "没有未达标项"));
    top.forEach(function (t) {
      const row = U.el("div", "li");
      row.innerHTML = '<div class="dot"></div><div style="flex:1;min-width:0"><div class="tt">' + U.esc(t.k) + "</div>" +
        '<div class="dd">' + t.n + " 人卡在这一项</div>" +
        '<div class="bar" style="grid-template-columns:1fr;margin-top:5px"><div class="tr" style="height:5px"><div class="fl" style="width:' +
        Math.round(t.n / Math.max(people.length, 1) * 100) + '%"></div></div></div></div>';
      row.onclick = function () {
        const who = people.filter(function (p) { return unmet(p).some(function (i) { return i.name === t.k; }); });
        U.openDrawer({
          title: t.k, sub: who.length + " 人未达标",
          sections: [{ h: "涉及人员", html: who.map(function (p) {
            return '<div class="itemrow"><b>' + U.esc(p.name) + "</b> " + U.esc(p.stageLabel) + " · " + U.esc(p.unit) + "</div>";
          }).join("") }]
        });
      };
      b.appendChild(row);
    });
    c.appendChild(b);
    return c;
  }

  function actionCard(people, alerts) {
    const list = people.filter(function (p) {
      return overdue(p) || (p.pipe && p.pipe.ctlLeft !== null && p.pipe.ctlLeft !== undefined && p.pipe.ctlLeft <= 90);
    }).sort(function (a, b) { return (a.pipe.ctlLeft || 0) - (b.pipe.ctlLeft || 0); }).slice(0, 8);
    const c = U.el("div", "card");
    c.appendChild(header("最需要动作", "按分控线剩余天数排序"));
    const b = U.el("div", "body");
    if (!list.length) b.appendChild(U.el("div", "empty", "没有临期人员"));
    list.forEach(function (p) {
      const row = U.el("div", "li");
      const left = p.pipe.ctlLeft;
      const cls = left < 0 ? "red" : left <= 60 ? "amber" : "yellow";
      row.innerHTML = '<div class="dot" style="background:var(--' + cls + ')"></div>' +
        '<div style="flex:1;min-width:0"><div class="tt">' + U.esc(p.name) + ' <span class="mini gray">' + U.esc(p.stageLabel) + "</span></div>" +
        '<div class="dd">' + U.esc(p.pipe.ctlName || "") + "</div></div>" +
        '<span class="chip ' + cls + '">' + (left < 0 ? "逾期 " + (-left) : "剩 " + left) + " 天</span>";
      row.onclick = function () { location.hash = "#/person/" + encodeURIComponent(p.id); };
      b.appendChild(row);
    });
    c.appendChild(b);
    return c;
  }

  function upgCard(people) {
    const list = people.filter(function (p) { return p.upg; });
    const c = U.el("div", "card");
    c.appendChild(header("拟升级观察", list.length + " 人有升级记录 · 点行看明细"));
    const b = U.el("div", "body");
    if (!list.length) { b.appendChild(U.el("div", "empty", "还没有拟升级记录")); c.appendChild(b); return c; }
    const wrap = U.el("div", "tblwrap");
    const tb = U.el("table", "tbl");
    tb.innerHTML = "<thead><tr><th>姓名</th><th>班组</th><th>阶段</th><th>总经历</th><th>总起落</th><th>升级次数</th><th>上次检查</th><th>备注</th></tr></thead>";
    const tbody = U.el("tbody");
    list.sort(function (a, b) { return (b.upg.times || 0) - (a.upg.times || 0); }).forEach(function (p) {
      const u = p.upg;
      const tr = U.el("tr");
      tr.innerHTML = "<td><b>" + U.esc(p.name) + "</b></td><td>" + U.esc(p.unit) + "</td><td>" + U.esc(p.stageLabel) + "</td><td>" +
        (u.totalH ? u.totalH + " h" : "—") + "</td><td>" + (u.totalLdg ? u.totalLdg + " 个" : "—") + "</td><td>" +
        (u.times === null || u.times === undefined ? "—" : u.times + " / 3") + "</td><td>" + (u.lastCheck ? U.esc(u.lastCheck) : "—") + "</td><td>" +
        (u.remark ? U.esc(u.remark) : "") + "</td>";
      tr.style.cursor = "pointer";
      tr.onclick = function () { location.hash = "#/person/" + encodeURIComponent(p.id); };
      tbody.appendChild(tr);
    });
    tb.appendChild(tbody);
    wrap.appendChild(tb);
    b.appendChild(wrap);
    c.appendChild(b);
    return c;
  }

  function teachCard(people) {
    const list = people.filter(function (p) { return p.teacher; });
    const c = U.el("div", "card");
    c.appendChild(header("带飞与教员等级", list.length + " 人 · 36 个月更新（区间以手册为准）"));
    const b = U.el("div", "body");
    if (!list.length) { b.appendChild(U.el("div", "empty", "还没有带飞记录")); c.appendChild(b); return c; }
    const wrap = U.el("div", "tblwrap");
    const tb = U.el("table", "tbl");
    tb.innerHTML = "<thead><tr><th>姓名</th><th>班组</th><th>阶段</th><th>教员等级</th><th>带飞学员</th><th>来源</th></tr></thead>";
    const tbody = U.el("tbody");
    list.forEach(function (p) {
      const t = p.teacher;
      const tr = U.el("tr");
      tr.innerHTML = "<td><b>" + U.esc(p.name) + "</b></td><td>" + U.esc(p.unit) + "</td><td>" + U.esc(p.stageLabel) + "</td><td>" +
        '<span class="chip navy">' + U.esc(t.level || "—") + "</span></td><td>" +
        (t.students && t.students.length ? U.esc(t.students.join("、")) : "—") + "</td><td>" + U.esc(t.source || "—") + "</td>";
      tr.style.cursor = "pointer";
      tr.onclick = function () { location.hash = "#/person/" + encodeURIComponent(p.id); };
      tbody.appendChild(tr);
    });
    tb.appendChild(tbody);
    wrap.appendChild(tb);
    b.appendChild(wrap);
    c.appendChild(b);
    return c;
  }

  root.SZChannel = { render: render, CH: CH, RULES: RULES, rulesOf: rulesOf };
})(typeof globalThis !== "undefined" ? globalThis : this);










