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
    secs.push({
      h: "位置",
      html: U.esc(p.stageLabel) + " · 起始 <b>" + U.esc(p.stageSince || "—") + "</b>" +
        (p.sinceSrc ? ' <span class="mini gray">（' + U.esc(p.sinceSrc) + "）</span>" : "") +
        "<br>" + U.esc(p.unit) + " 班组 · 工号 " + U.esc(p.id || "—")
    });
    const pipe = p.pipe || {};
    if (pipe.ctlName) {
      secs.push({
        h: "分控线",
        html: U.esc(pipe.ctlName) +
          (pipe.used !== null && pipe.used !== undefined ? "：已用 <b>" + pipe.used + "</b> 天" : "") +
          (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined
            ? "，剩余 <b>" + pipe.ctlLeft + "</b> 天" : "") +
          (pipe.gap !== null && pipe.gap !== undefined ? "<br>起落还差 <b>" + pipe.gap + "</b> 个" : "") +
          (pipe.eta ? "<br>按当前节奏预计 <b>" + U.esc(pipe.eta) + "</b> 达成" : "")
      });
    }
    if (hasItems(p)) {
      const rows = p.items.map(function (i) {
        const tag = i.met ? '<span class="tag green">达标</span>' : i.met === false ? '<span class="tag red">未达标</span>' : '<span class="tag gray">未知</span>';
        const cur = i.cur === null || i.cur === undefined || i.cur === "" ? "—" : i.cur;
        const need = i.need !== null && i.need !== undefined && i.need !== "" ? " / " + i.need + (i.unit ? " " + U.esc(i.unit) : "") : "";
        return '<div class="itemrow">' + tag + " " + U.esc(i.name) + " <b>" + cur + "</b>" + need + "</div>";
      }).join("");
      secs.push({ h: "硬性项（" + unmet(p).length + " 项未达标）", html: rows });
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
        html: alerts.map(function (a) {
          return '<div class="li" data-rid="' + U.esc(a.ruleId) + '" style="cursor:pointer"><div class="dot" style="background:var(--' + a.level + ')"></div>' +
            '<div><div class="tt">' + U.esc(a.topic) + '</div><div class="dd">' + U.esc(a.evidence || "") + "</div></div></div>";
        }).join("")
      });
    }
    U.openDrawer({ title: p.name + " · " + p.stageLabel, sub: U.esc(p.unit) + " 班组", sections: secs });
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
    const kh = header("阶段看板", "按完成度排序 · 点阶段标签只看该段 · 点行或卡片看依据");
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

    /* 3.5 关键过渡：拟升级 / 左座（只有副驾驶通道有） */
    if (key === "fo") {
      const kt = U.el("div", "card");
      kt.appendChild(header("关键过渡", "拟升级与左座——副驾驶转机长的两道关口"));
      const ktb = U.el("div", "body");
      kt.appendChild(ktb);
      wrap.appendChild(kt);

      const upgList = people.filter(function (p) { return p.upg; })
        .slice().sort(function (a, b) {
          const x = (a.upg.times || 0), y = (b.upg.times || 0);
          if (y !== x) return y - x;
          return (a.name || "").localeCompare(b.name || "", "zh-Hans-CN");
        });
      const seatList = people.filter(function (p) { return p.seat; });

      function ktCard(title, sub, cols, rows, onRow) {
        const c = U.el("div", "ktcard");
        const h = U.el("div", "kt-head");
        h.innerHTML = "<b>" + U.esc(title) + '</b><span class="tag navy">' + rows.length + " 人</span>" +
          '<span class="hint">' + U.esc(sub) + "</span>";
        c.appendChild(h);
        const box = U.el("div", "tblwrap");
        const tbl = U.el("table", "tbl kt");
        tbl.innerHTML = "<thead><tr>" + cols.map(function (x) { return "<th" + (x.c ? ' class="' + x.c + '"' : "") + ">" + U.esc(x.t) + "</th>"; }).join("") + "</tr></thead>";
        const tb = U.el("tbody");
        rows.forEach(function (p) {
          const tr = U.el("tr");
          tr.innerHTML = onRow(p);
          tr.style.cursor = "pointer";
          tr.onclick = function () { drawer(p, alerts.filter(function (a) { return a.pid === p.id; })); };
          tb.appendChild(tr);
        });
        if (!rows.length) tb.innerHTML = '<tr><td colspan="' + cols.length + '"><div class="empty">暂无</div></td></tr>';
        tbl.appendChild(tb);
        box.appendChild(tbl);
        c.appendChild(box);
        return c;
      }

      const upgCols = [
        { t: "姓名", c: "kt-nm" }, { t: "班组", c: "kt-un" }, { t: "阶段", c: "kt-st" },
        { t: "总经历", c: "kt-n" }, { t: "总起落", c: "kt-n" }, { t: "升级次数", c: "kt-n" },
        { t: "还需补充", c: "kt-n" }, { t: "上次检查", c: "kt-dt" }, { t: "模拟机 / 本场", c: "kt-dt" },
        { t: "备注", c: "kt-rm" }
      ];
      ktb.appendChild(ktCard("拟升级人员监控", "按升级次数排序 · 次数多、缺口大要先动", upgCols, upgList, function (p) {
        const u = p.upg || {};
        const need = [];
        if (u.needH && u.totalH && u.needH > u.totalH) need.push((u.needH - u.totalH) + " h");
        if (u.needLdg && u.totalLdg && u.needLdg > u.totalLdg) need.push((u.needLdg - u.totalLdg) + " 个");
        const sim = [u.sim, u.simDate].filter(Boolean).join(" ");
        const fld = [u.field, u.fieldDate].filter(Boolean).join(" ");
        const lv = u.times >= 2 ? "red" : u.times === 1 ? "amber" : "gray";
        return '<td class="kt-nm"><b>' + U.esc(p.name) + "</b></td>" +
          '<td class="kt-un">' + U.esc(p.unit || "—") + "</td>" +
          '<td class="kt-st"><span class="tag navy">' + U.esc(p.stageLabel) + "</span></td>" +
          '<td class="kt-n">' + (u.totalH ? Math.round(u.totalH).toLocaleString("en-US") + " h" : "—") + "</td>" +
          '<td class="kt-n">' + (u.totalLdg || "—") + "</td>" +
          '<td class="kt-n"><span class="chip ' + lv + '">' + (u.times || 0) + " 次</span></td>" +
          '<td class="kt-n">' + (need.length ? U.esc(need.join(" / "))
            : (u.needH || u.needLdg) ? '<span class="chip green">已满足</span>' : '<span class="mini gray">—</span>') + "</td>" +
          '<td class="kt-dt">' + U.esc(u.lastCheck || "—") + "</td>" +
          '<td class="kt-dt">' + U.esc(sim || fld || "—") + "</td>" +
          '<td class="kt-rm">' + U.esc(u.remark || "—") + "</td>";
      }));

      const seatCols = [
        { t: "姓名", c: "kt-nm" }, { t: "班组", c: "kt-un" }, { t: "左座开始", c: "kt-dt" },
        { t: "小时", c: "kt-n" }, { t: "起落", c: "kt-n" }, { t: "检查", c: "kt-st" },
        { t: "检查日期", c: "kt-dt" }, { t: "结果", c: "kt-st" }
      ];
      ktb.appendChild(ktCard("左座人员监控", "左座 250 h / 80 起落达标才可转 C 类机长", seatCols, seatList, function (p) {
        const x = p.seat || {};
        function bar(cur, need) {
          const v = Math.min(100, Math.round((cur || 0) / (need || 1) * 100));
          const cls = v >= 100 ? "green" : v >= 60 ? "amber" : "red";
          return '<div class="tprog"><div class="tr"><div class="fl lv-' + cls + '" style="width:' + v + '%"></div></div><span>' +
            (cur || 0) + " / " + (need || "—") + "</span></div>";
        }
        const res = String(x.checkResult || "");
        const rcls = /通过/.test(res) && !/未/.test(res) ? "green" : /未通过|不合格/.test(res) ? "red" : "gray";
        return '<td class="kt-nm"><b>' + U.esc(p.name) + "</b></td>" +
          '<td class="kt-un">' + U.esc(p.unit || "—") + "</td>" +
          '<td class="kt-dt">' + U.esc(x.start || "—") + "</td>" +
          '<td class="kt-n">' + bar(x.h, x.needH) + "</td>" +
          '<td class="kt-n">' + bar(x.ldg, x.needLdg) + "</td>" +
          '<td class="kt-st">' + U.esc(x.checkType || "—") + "</td>" +
          '<td class="kt-dt">' + U.esc(x.checkDate || "—") + "</td>" +
          '<td class="kt-st"><span class="chip ' + rcls + '">' + U.esc(res || "—") + "</span></td>";
      }));
    }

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
      const all = U.el("button", "stab" + (stageFilter === null ? " on" : ""), "全部 " + people.length);
      all.onclick = function () { stageFilter = null; buildTabs(); paint(); };
      tabs.appendChild(all);
      cfg.stages.forEach(function (s) {
        const n = people.filter(function (p) { return p.stage === s; }).length;
        const b = U.el("button", "stab" + (stageFilter === s ? " on" : ""), U.esc(shortStage(s)) + " " + n);
        b.onclick = function () { stageFilter = stageFilter === s ? null : s; buildTabs(); paint(); };
        tabs.appendChild(b);
      });
    }

    function getMode() {
      try { return localStorage.getItem(MODE_KEY) || "table"; } catch (e) { return "table"; }
    }
    [].slice.call(ctl.querySelectorAll("button")).forEach(function (b) {
      b.onclick = function () {
        try { localStorage.setItem(MODE_KEY, b.getAttribute("data-m")); } catch (e) {}
        paint();
      };
    });
    buildTabs();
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
      row.onclick = function () { drawer(p, alerts.filter(function (a) { return a.pid === p.id; })); };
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
      tr.onclick = function () { drawer(p, []); };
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
      tr.onclick = function () { drawer(p, []); };
      tbody.appendChild(tr);
    });
    tb.appendChild(tbody);
    wrap.appendChild(tb);
    b.appendChild(wrap);
    c.appendChild(b);
    return c;
  }

  root.SZChannel = { render: render, CH: CH };
})(typeof globalThis !== "undefined" ? globalThis : this);






