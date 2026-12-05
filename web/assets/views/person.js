/* 人员详情页：参照 OA（云枢）详情页——顶部标题栏、标签页、左侧字段表单、右侧状态栏。
   路由：#/person/<id>[?tab=overview|items|alerts|quals|rules] */
(function (root) {
  "use strict";
  const U = root.SZUI;

  const QUAL = [
    ["rnp", "RNP"], ["c3", "三类"], ["km", "昆明"], ["dl", "大连"],
    ["fbop", "FBOP"], ["enea", "ENEA"], ["esea", "ESEA"], ["rnea", "RNEA"], ["rsea", "RSEA"]
  ];

  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }
  function dash(v) { return v === null || v === undefined || v === "" ? "—" : esc(v); }
  function find(id) {
    const D = root.DATA || {};
    return (D.people || []).find(function (p) { return String(p.id) === String(id); });
  }
  function alertsOf(p) {
    return (root.DATA.__alerts || []).filter(function (a) { return String(a.pid) === String(p.id); });
  }

  function frow(label, value) {
    return '<div class="fitem"><span class="dl">' + label + '</span><span class="dv">' + value + "</span></div>";
  }

  function overview(p) {
    const pipe = p.pipe || {}, upg = p.upg || {};
    const html = [];
    const al = alertsOf(p);
    const items = p.items || [];
    const unmet = items.filter(function (i) { return i.met === false; }).length;
    const unknown = items.filter(function (i) { return i.met !== true && i.met !== false; }).length;
    const x = p.plan || (root.SZLifecycle ? root.SZLifecycle.plan(p) : null);
    const next = x && x.nextAction ? x.nextAction.label : "";
    html.push('<h5 class="dsub">当前状态</h5><div class="statrow">' +
      '<div class="stat' + (al.length ? " red" : "") + '"><div class="k">预警</div><div class="v">' + al.length + '<small>条</small></div></div>' +
      '<div class="stat' + (unmet ? " amber" : "") + '"><div class="k">硬性项未满足</div><div class="v">' + unmet + (unknown ? ' <small>另 ' + unknown + ' 项待判定</small>' : "") + "</div></div>" +
      '<div class="stat' + (p.credUrgent ? " amber" : "") + '"><div class="k">到期资质</div><div class="v">' + (p.credUrgent || 0) + '<small>项</small></div></div>' +
      "</div>");
    if (next) html.push('<div class="note" style="margin:8px 0 14px">下一步：' + esc(next) + "</div>");
    html.push('<h5 class="dsub">基本信息</h5><div class="dform">');
    html.push(frow("员工号", dash(p.id)));
    html.push(frow("班组", dash(p.unit)));
    html.push(frow("出生日期", dash(p.birth) + (p.age ? " <span class=\"mini gray\">" + p.age + " 岁" + (p.ageEst ? "（估算）" : "") + "</span>" : "")));
    html.push(frow("英语等级", dash(p.enLevel) + " 级" + (p.enExp ? ' <span class="mini gray">' + esc(p.enExp) + " 到期</span>" : "")));
    html.push(frow("总经历", p.totalH ? Math.round(p.totalH) + " h" : "—"));
    html.push(frow("总起落", dash(p.totalLdg)));
    html.push(frow("最后修改", dash(p.modifiedAt) + (p.modifiedBy ? " · " + esc(p.modifiedBy) : "")));
    html.push(frow("数据状态", p.staleDays ? '<span class="tag red">' + p.staleDays + " 天未更新</span>" : '<span class="tag green">近期已更新</span>'));
    html.push("</div>");

    html.push('<h5 class="dsub">阶段与分控线</h5><div class="dform">');
    html.push(frow("本阶段", dash(p.stageLabel)));
    html.push(frow("起始", dash(p.stageSince) + (p.sinceSrc ? " <span class=\"mini gray\">" + esc(p.sinceSrc) + "</span>" : "")));
    html.push("</div>");
    if (pipe.ctlName && pipe.used !== null && pipe.used !== undefined) {
      const tiles = ['<div class="stat"><div class="k">已用</div><div class="v">' + pipe.used + '<small>天</small></div></div>'];
      if (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined) {
        tiles.push(pipe.ctlLeft < 0
          ? '<div class="stat red"><div class="k">已超期</div><div class="v">' + Math.abs(pipe.ctlLeft) + '<small>天</small></div></div>'
          : '<div class="stat' + (pipe.ctlLeft <= 60 ? " amber" : "") + '"><div class="k">剩余</div><div class="v">' + pipe.ctlLeft + '<small>天</small></div></div>');
      }
      if (upg.times !== null && upg.times !== undefined) tiles.push('<div class="stat"><div class="k">升级次数</div><div class="v">' + upg.times + '<small>次</small></div></div>');
      html.push('<div class="ctlname">' + esc(pipe.ctlName) + "</div>");
      html.push('<div class="statrow">' + tiles.join("") + "</div>");
      if (upg.remark) html.push('<div class="note">' + esc(upg.remark) + "</div>");
    } else if (upg.times !== null && upg.times !== undefined) {
      html.push('<div class="dform">' + frow("升级次数", upg.times + " 次" + (upg.remark ? " · " + esc(upg.remark) : "")) + "</div>");
    }
    return html.join("");
  }

  function trimQuote(t) {
    const s = String(t || "");
    return s.length > 760 ? s.slice(0, 760) + "……（见手册对应页）" : s;
  }

  /* 硬性项 → 规则依据抽屉：要求 / 现状 / 判定 / 本阶段规则 / 手册条款原文 */
  function itemDrawer(p, i) {
    if (!i) return;
    const R = ((root.SZChannel && root.SZChannel.RULES) || {})[p.stage] || {};
    const num = String(R.clause || "").match(/^\d+(?:\.\d+)*/);
    const key = num ? num[0] : "";
    const ct = key ? (root.SZClauseText || {})[key] : null;
    const met = i.met === true;
    const unk = i.met !== true && i.met !== false;
    const need = (i.need === null || i.need === undefined) ? "—" : i.need + " " + (i.unit || "");
    const cur = (i.cur === null || i.cur === undefined) ? "—" : i.cur + " " + (i.unit || "");
    const tag = met ? '<span class="tag green">已满足</span>' : unk ? '<span class="tag gray">待判定</span>' : '<span class="tag red">未满足</span>';
    const secs = [
      {
        h: "要求与现状",
        html: '<div class="detail" style="display:block"><div class="dform one" style="gap:0">' +
          '<div class="fitem"><span class="dl">要求</span><span class="dv">' + esc(need) + "</span></div>" +
          '<div class="fitem"><span class="dl">现状</span><span class="dv">' + esc(cur) + "</span></div>" +
          '<div class="fitem"><span class="dl">判定</span><span class="dv">' + tag + "</span></div>" +
          "</div></div>"
      },
      { h: "本阶段规则", text: (p.stageLabel || "本阶段") + (R.text ? "：" + R.text : "：数据源未单列该阶段规则说明。") },
      ct ? { h: "手册依据（" + key + "）", quote: trimQuote(ct.t), page: ct.p }
        : { h: "手册依据", text: key ? "条款库未收录第 " + key + " 条正文，请查《飞行技术管理手册》R08-28 对应章节。" : "该阶段未标注条款号，请查《飞行技术管理手册》R08-28 对应章节。" },
      { h: "下一步", text: met ? "该项已满足，无需处理。" : unk ? "数据源缺字段，先补录再判定。" : (i.note ? "按《" + (p.stageLabel || "") + "》口径补足：" + i.note : "按手册要求补足该项；具体处置以手册原文与分部要求为准。") }
    ];
    root.SZUI.openDrawer({ title: p.name + " · " + i.name, sub: esc(p.stageLabel) + " · 硬性项规则依据", sections: secs });
  }

  function items(p) {
    const its = p.items || [];
    if (!its.length) return '<div class="dempty">当前数据未列本阶段硬性项，以训练记录为准。</div>';
    const rows = its.map(function (i) {
      const met = i.met === true;
      const unk = i.met !== true && i.met !== false;
      const st = met ? '<span class="tag green">已满足</span>' : unk ? '<span class="tag gray">待判定</span>' : '<span class="tag red">未满足</span>';
      const need = (i.need === null || i.need === undefined) ? "—" : i.need + " " + (i.unit || "");
      const cur = (i.cur === null || i.cur === undefined) ? "—" : i.cur + " " + (i.unit || "");
      return '<tr class="irow" data-idx="' + its.indexOf(i) + '"><td>' + esc(i.name) + (i.note ? '<span class="mini gray">' + esc(i.note) + "</span>" : "") + "</td><td>" + esc(need) + "</td><td>" + esc(cur) + "</td><td>" + st + "</td></tr>";
    });
    return '<table class="dtable"><thead><tr><th>检查项</th><th>要求</th><th>现状</th><th>状态</th></tr></thead><tbody>' + rows.join("") + "</tbody></table>" +
      '<div class="note" style="margin-top:10px">选择任一项查看要求、现状与手册依据。</div>';
  }

  function alerts(p) {
    const list = alertsOf(p);
    if (!list.length) return '<div class="dempty">当前无预警；字段缺失时规则无法判定。</div>';
    return '<div class="alist">' + list.map(function (a) {
      const tag = a.level === "red" ? "red" : a.level === "amber" ? "amber" : a.level === "yellow" ? "yellow" : "gray";
      const due = a.days === null || a.days === undefined ? "" : (a.days < 0 ? "逾期 " + Math.abs(a.days) + " 天" : "剩 " + a.days + " 天");
      return '<div class="ali"><span class="dot" style="background:var(--' + tag + ')"></span><div class="am">' +
        '<div class="at">' + esc(a.topic) + '</div>' +
        '<div class="ae">' + esc(a.evidence || "") + "</div>" +
        (a.action ? '<div class="aa">处置：' + esc(a.action) + "</div>" : "") +
        "</div>" + (due ? '<span class="adue' + (a.days < 0 ? " red" : "") + '">' + due + "</span>" : "") + "</div>";
    }).join("") + "</div>";
  }

  function quals(p) {
    const q = p.quals || {};
    return '<div class="qgrid">' + QUAL.map(function (it) {
      const v = q[it[0]];
      const cls = v === "具备" ? "green" : v === "不涉及" ? "gray" : v ? "red" : "gray";
      return '<div class="qitem"><span class="qk">' + it[1] + "</span><span class=\"tag " + cls + '">' + esc(v || "未录入") + "</span></div>";
    }).join("") + "</div>" +
      '<div class="note" style="margin-top:12px">空白或未录入表示字段缺失，补录后相关规则方可判定。</div>';
  }

  /* 资质长表：一条资质一行，带证据日期、剩余天数与来源列。 */
  function cred(p) {
    const list = (p.cred || []).filter(function (c) { return c.state !== "missing" && c.state !== "na"; });
    const miss = (p.cred || []).filter(function (c) { return c.state === "missing"; });
    const na = (p.cred || []).filter(function (c) { return c.state === "na"; });
    if (!list.length && !miss.length && !na.length) {
      return '<div class="dempty">当前数据无资质记录。</div>';
    }
    const rows = list.map(function (c) {
      const cls = c.state === "expired" ? "red" : c.state === "red" ? "red" : c.state === "amber" ? "amber" : c.state === "yellow" ? "yellow" : "green";
      const day = c.days === null || c.days === undefined ? "—" : c.days < 0 ? "逾期 " + Math.abs(c.days) + " 天" : "剩 " + c.days + " 天";
      return '<tr><td><b>' + esc(c.label) + "</b>" + (c.clause ? '<span class="mini gray">' + esc(c.clause) + "</span>" : "") + "</td>" +
        "<td>" + esc(c.expires || "—") + "</td>" +
        '<td><span class="tag ' + cls + '">' + day + "</span></td>" +
        "<td>" + esc(c.source || "—") + (c.evidence ? '<span class="mini gray">' + esc(c.evidence) + "</span>" : "") + "</td></tr>";
    }).join("");
    return (rows ? '<table class="dtable"><thead><tr><th>资质</th><th>到期 / 证据日</th><th>剩余</th><th>来源</th></tr></thead><tbody>' + rows + "</tbody></table>" : '<div class="dempty">无带日期的资质记录。</div>') +
      (miss.length ? '<div class="note" style="margin-top:12px"><b>缺数据（' + miss.length + " 类）：</b>" +
        miss.map(function (c) { return esc(c.label); }).join("、") + "。这些项无证据字段，不能视为已满足。</div>" : "") +
      (na.length ? '<div class="note" style="margin-top:8px"><b>未登记（' + na.length + " 类）：</b>" +
        na.map(function (c) { return esc(c.label); }).join("、") + "。未登记资质不产生到期预警，只提示补录。</div>" : "");
  }

  /* 事件时间轴：检查 / 谈心 / 学习 / 事件复盘 / 考核 / FNPT / 重点 / 拜师。 */
  function events(p) {
    const list = p.events || [];
    if (!list.length) {
      return '<div class="dempty">当前数据无本人事件记录。</div>';
    }
    return '<div class="alist">' + list.map(function (e) {
      return '<div class="ali"><span class="dot" style="background:var(--navy-500)"></span><div class="am">' +
        '<div class="at"><span class="tag navy">' + esc(e.label) + "</span> " + esc(e.title || "") + "</div>" +
        '<div class="ae">' + esc(e.detail || "") + "</div>" +
        '<div class="mini gray">' + esc(e.date || "无日期") + " · 来源 " + esc(e.source || "") + "</div></div></div>";
    }).join("") + "</div>" +
      '<div class="note"><a href="#/events?person=' + encodeURIComponent(p.id) + '">在“事件记录”里查看完整时间轴</a>' +
      '<span class="mini gray"> 同一事项只计一次；多人检查合并显示。</span></div>';
  }

  /* 规划：阶段 → 下一站 → 卡点 → 下一动作 → 时间轴；旧快照没有 p.plan 时现算。 */
  function planTab(p) {
    const x = p.plan || (root.SZLifecycle ? root.SZLifecycle.plan(p) : null);
    if (!x) return '<div class="dempty">当前数据无法生成规划。</div>';
    const SM = { risk: ["风险", "red"], blocked: ["未达标项", "amber"], data: ["缺数据", "gray"], ready: ["可报检", "green"], running: ["积累中", "navy"], terminal: ["已达最高职级", "navy"], unknown: ["待定", "gray"] };
    const sm = SM[x.status] || SM.unknown;
    const bl = (x.blockers || []).length
      ? (x.blockers || []).map(function (b) {
        return '<div class="ali"><span class="dot" style="background:' + (b.level === "red" ? "var(--red)" : b.level === "amber" ? "var(--amber)" : "var(--gray)") + '"></span><div class="am">' +
          '<div class="at"><span class="tag ' + (b.level === "red" ? "red" : b.level === "amber" ? "amber" : "gray") + '">' + esc(b.kind) + "</span> " + esc(b.label) + "</div>" +
          '<div class="ae">' + esc(b.detail || "") + (b.days !== null && b.days !== undefined ? " · " + (b.days < 0 ? "逾期 " + (-b.days) + " 天" : "剩 " + b.days + " 天") : "") + "</div></div></div>";
      }).join("")
      : '<div class="dempty">当前无未达标项。</div>';
    const acts = (x.actions || []).length
      ? '<table class="tbl"><thead><tr><th>优先级</th><th>动作</th><th>说明</th><th>期限</th></tr></thead><tbody>' +
        (x.actions || []).map(function (a) {
          return "<tr><td>" + a.priority + "</td><td><b>" + esc(a.label) + "</b></td><td>" + esc(a.detail || "") + "</td><td>" + esc(a.due || "—") + "</td></tr>";
        }).join("") + "</tbody></table>"
      : '<div class="dempty">无待执行动作。</div>';
    const tl = (x.timeline || []).length
      ? '<div class="alist">' + (x.timeline || []).slice(0, 20).map(function (t) {
        return '<div class="ali"><span class="dot" style="background:var(--navy-500)"></span><div class="am">' +
          '<div class="at"><span class="tag navy">' + esc(t.label) + "</span> " + esc(t.title || "") + "</div>" +
          '<div class="mini gray">' + esc(t.date || "无日期") + (t.source ? " · " + esc(t.source) : "") + "</div></div></div>";
      }).join("") + "</div>"
      : '<div class="dempty">无时间点。</div>';

    return '<h5 class="dsub">当前位置</h5><div class="dform">' +
      frow("当前阶段", dash(x.stageLabel)) +
      frow("下一站", esc(x.nextLabel || "—")) +
      frow("就绪度", x.score === null || x.score === undefined ? "—" : "<b>" + x.score + "%</b> <span class=\"mini gray\">" + x.met + "/" + (x.known || 0) + " 项可判定</span>") +
      frow("状态", '<span class="tag ' + sm[1] + '">' + sm[0] + "</span>") +
      frow("预计达标", esc(x.eta || "—")) +
      "</div>" +
      '<h5 class="dsub">未达标项（' + (x.blockers || []).length + "）</h5>" + bl +
      '<h5 class="dsub">下一动作</h5>' + acts +
      '<h5 class="dsub">时间轴</h5>' + tl;
  }

  function rules(p) {
    return root.SZChannel && root.SZChannel.rulesOf
      ? root.SZChannel.rulesOf(p)
      : '<div class="dempty">规则数据未加载。</div>';
  }

  function render(id, tab) {
    const D = root.DATA || {};
    const p = find(id);
    if (!p) {
      return '<section class="detail"><div class="dbar"><button class="btn dback">‹ 返回</button><div class="dt"><h2>未找到该人员</h2></div></div><div class="dempty">当前数据中无此人员（工号 ' + esc(id) + "）。</div></section>";
    }
    const al = alertsOf(p);
    const bad = (p.items || []).filter(function (i) { return i.met !== true; }).length;
    const tabs = [
      { k: "overview", t: "概览" },
      { k: "plan", t: "规划" },
      { k: "items", t: "硬性项", n: bad },
      { k: "alerts", t: "预警", n: al.length },
      { k: "quals", t: "运行资质" },
      { k: "cred", t: "到期资质", n: (p.credUrgent || 0) },
      { k: "events", t: "事件", n: (p.events || []).length },
      { k: "rules", t: "晋升规则" }
    ];
    tab = tabs.some(function (x) { return x.k === tab; }) ? tab : "overview";
    const content = { overview: overview, plan: planTab, items: items, alerts: alerts, quals: quals, cred: cred, events: events, rules: rules }[tab](p);

    const tabBar = tabs.map(function (x) {
      return '<button class="dtab' + (x.k === tab ? " on" : "") + '" data-tab="' + x.k + '">' + x.t +
        (x.n ? '<i class="tn">' + x.n + "</i>" : "") + "</button>";
    }).join("");

    const pipe = p.pipe || {};
    const rail = '<aside class="drail">' +
      '<div class="dcard"><h5 class="dsub">状态</h5><div class="dform one">' +
      frow("阶段", '<a class="plink" href="#/lifecycle?q=' + encodeURIComponent(p.name) + '">' + esc(p.stageLabel) + " · 阶段与下一站</a>") +
      frow("硬性项", bad ? '<span class="tag red">' + bad + " 项未满足</span>" : '<span class="tag green">全部满足</span>') +
      frow("预警", al.length ? '<a class="plink" href="#/alerts?pid=' + encodeURIComponent(p.id) + '">' + al.length + " 条 →</a>" : '<span class="tag gray">无</span>') +
      frow("到期资质", p.credUrgent ? '<a class="plink" href="#/creds?person=' + encodeURIComponent(p.id) + '">' + p.credUrgent + " 项已逾期/30 天内 →</a>" : '<span class="tag green">无临期</span>') +
      (pipe.ctlLeft !== null && pipe.ctlLeft !== undefined ? frow("分控线剩余", pipe.ctlLeft < 0 ? '<span class="tag red">超期 ' + Math.abs(pipe.ctlLeft) + " 天</span>" : pipe.ctlLeft + " 天") : "") +
      "</div></div>" +
      '<div class="dcard"><h5 class="dsub">数据</h5><div class="dform one">' +
      frow("最后修改", dash(p.modifiedAt)) +
      frow("修改人", dash(p.modifiedBy)) +
      frow("来源", esc((D.meta || {}).source || "深圳飞行五分部.xlsx")) +
      "</div></div></aside>";

    const html = '<section class="detail">' +
      '<div class="dbar">' +
      '<button class="btn dback">‹ 返回</button>' +
      '<div class="dt"><h2>' + esc(p.name) + '</h2><div class="dmeta"><span class="tag navy">' + esc(p.stageLabel) + "</span> " +
      dash(p.unit) + " 班组 · 工号 " + dash(p.id) + "</div></div>" +

      "</div>" +
      '<div class="dgrid"><div class="dmain">' +
      '<div class="dtabs">' + tabBar + "</div>" +
      '<div class="dcard dbody">' + content + "</div>" +
      "</div>" + rail + "</div></section>";

    setTimeout(function () {
      const sec = document.querySelector(".detail");
      if (!sec) return;
      document.title = p.name + " · " + p.stageLabel + " · 台账";
      const ph = document.querySelector(".printhead .ph-s");
      if (ph) ph.textContent = p.name + " · " + p.stageLabel + " · 数据源 " + ((D.meta || {}).source || "深圳飞行五分部.xlsx");
      sec.querySelector(".dback").onclick = function () {
        if (root.__backHash) location.hash = root.__backHash;
        else location.hash = "#/people";
      };

      [].forEach.call(sec.querySelectorAll(".dtab"), function (b) {
        b.onclick = function () {
          const k = b.getAttribute("data-tab");
          location.hash = "#/person/" + encodeURIComponent(p.id) + (k === "overview" ? "" : "?tab=" + k);
        };
      });

      /* 硬性项：点行看规则依据 */
      [].forEach.call(sec.querySelectorAll(".irow"), function (tr) {
        tr.onclick = function () { itemDrawer(p, (p.items || [])[+tr.getAttribute("data-idx")]); };
      });
      /* 预警：点条目看规则原文（二级抽屉，有返回） */
      const als = alertsOf(p);
      [].forEach.call(sec.querySelectorAll(".ali"), function (n, idx) {
        n.onclick = function () { root.SZUI.alertDrawer(als[idx]); };
      });
    }, 0);
    return html;
  }

  root.SZPerson = { render: render };
})(window);


