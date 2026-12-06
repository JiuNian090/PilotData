/* 全生命周期模型：阶段、下一站、就绪度、卡点、下一动作。
   纯函数，不读表、不依赖页面；Node 与浏览器共用，engine 在算完事实后调用。
   设计原则：没有数据时输出“缺什么、下一步做什么”，而不是 0 分或“正常”。 */
(function (root) {
  "use strict";

  /* 与手册/现有阶段表一致的等级顺序；engine 以这一份为准。 */
  const STAGES = [
    { re: /学员/, key: "STU", label: "学员", kind: "STU", order: 0 },
    { re: /A1类副驾驶/, key: "CP_A1", label: "A1 类副驾驶", kind: "FO", order: 1 },
    { re: /A2类副驾驶/, key: "CP_A2", label: "A2 类副驾驶", kind: "FO", order: 2 },
    { re: /^B类副驾驶/, key: "CP_B", label: "B 类副驾驶", kind: "FO", order: 3 },
    { re: /^C类副驾驶/, key: "CP_C", label: "C 类副驾驶", kind: "FO", order: 4 },
    { re: /^D类副驾驶/, key: "CP_D", label: "D 类副驾驶", kind: "FO", order: 5 },
    { re: /^E类副驾驶/, key: "CP_E", label: "E 类副驾驶", kind: "FO", order: 6 },
    { re: /Z类机长/, key: "CAP_Z", label: "巡航机长（Z）", kind: "CAP", order: 7 },
    { re: /^A类机长/, key: "CAP_A", label: "A 类机长", kind: "CAP", order: 8 },
    { re: /^C类机长/, key: "CAP_C", label: "C 类机长", kind: "CAP", order: 9 },
    { re: /^D类机长/, key: "CAP_D", label: "D 类机长", kind: "CAP", order: 10 },
    { re: /^E类机长/, key: "CAP_E", label: "E 类机长", kind: "CAP", order: 11 },
    { re: /^F类机长/, key: "CAP_F", label: "F 类机长（高阶）", kind: "CAP", order: 12 },
    { re: /教员/, key: "INS", label: "教员", kind: "INS", order: 13 }
  ];

  const NEXT = {
    STU: "A1 类副驾驶（初始训练后）",
    CP_A1: "A2 类副驾驶（自动晋级）",
    CP_A2: "B 类副驾驶（晋级检查）",
    CP_B: "C 类副驾驶（晋级检查）",
    CP_C: "D 类副驾驶（晋级检查）",
    CP_D: "E 类副驾驶（升级训练）",
    CP_E: "巡航机长（Z）",
    CAP_Z: "A 类机长（首聘聘任）",
    CAP_A: "C 类机长",
    CAP_C: "D 类机长",
    CAP_D: "E 类机长",
    CAP_E: "F 类机长 / 教员",
    CAP_F: "教员通道",
    INS: "—"
  };

  function stageOf(grade) {
    const g = String(grade || "");
    for (let i = 0; i < STAGES.length; i++) if (STAGES[i].re.test(g)) return STAGES[i];
    return { key: "UNK", label: g || "未填", kind: "UNK", order: 99 };
  }
  const NEXT_KEY = {
    STU: "CP_A1", CP_A1: "CP_A2", CP_A2: "CP_B", CP_B: "CP_C", CP_C: "CP_D",
    CP_D: "CP_E", CP_E: "CAP_Z", CAP_Z: "CAP_A", CAP_A: "CAP_C", CAP_C: "CAP_D",
    CAP_D: "CAP_E", CAP_E: "CAP_F", CAP_F: "INS", INS: null
  };
  function nextOf(stage) { return NEXT[stage] || "—"; }

  function add(list, item) {
    for (let i = 0; i < list.length; i++) if (list[i].kind === item.kind && list[i].label === item.label) return;
    list.push(item);
  }

  function timeline(p) {
    const out = [];
    if (p.stageSince) out.push({ date: p.stageSince, type: "stage", label: "进入 " + (p.stageLabel || p.stage), title: "阶段起点" });
    (p.events || []).forEach(function (e) {
      if (!e.date) return;
      out.push({ date: e.date, type: e.type || "event", label: e.label || "事件", title: e.title || "", source: e.source || "" });
    });
    (p.cred || []).forEach(function (c) {
      if (!c.expires) return;
      out.push({ date: c.expires, type: "cred", label: c.label, title: "到期 / 证据日", source: c.source || "" });
    });
    const r = p.risk || {};
    if (r.rectifyDue) out.push({ date: r.rectifyDue, type: "risk", label: "整改期限", title: r.rectifyText || "" });
    if (r.focusExit) out.push({ date: r.focusExit, type: "risk", label: "重点管控退出", title: r.focusText || "" });
    if (r.checkPlanDue) out.push({ date: r.checkPlanDue, type: "risk", label: "检查计划", title: r.checkPlanText || "" });
    out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return out.slice(0, 80);
  }

  /* 单人规划：事实（items/cred/risk/pipe）已在 engine 里算好，这里只做“解释与排序”。 */
  function plan(p, opt) {
    const today = (opt && opt.today) || (function () {
      const d = new Date(), z = function (x) { return String(x).padStart(2, "0"); };
      return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
    })();
    const items = p.items || [];
    const known = items.filter(function (i) { return i.met === true || i.met === false; });
    const met = items.filter(function (i) { return i.met === true; });
    const unmet = items.filter(function (i) { return i.met === false && i.need !== null && i.need !== undefined; });
    const unknown = items.filter(function (i) { return i.met === null || i.met === undefined; });
    const blockers = [], actions = [];

    function pushAction(priority, kind, label, detail, due, days) {
      add(actions, { priority: priority, kind: kind, label: label, detail: detail || "", due: due || null, days: days === undefined ? null : days });
    }

    /* 1. 资质监控：逾期/30 天是硬风险，31–90 天进入计划 */
    (p.cred || []).forEach(function (c) {
      if (c.state === "expired" || c.state === "red") {
        blockers.push({ kind: "cred", level: "red", label: c.label, detail: (c.expires ? "到期 " + c.expires : "已逾期"), days: c.days, action: "先换证/补训，再排航班" });
        pushAction(1, "cred", "处理" + c.label, c.expires ? "到期 " + c.expires + (c.days === null || c.days === undefined ? "，无剩余天数" : c.days < 0 ? "，已逾期 " + (-c.days) + " 天" : "，剩 " + c.days + " 天") : "已逾期", c.expires, c.days);
      } else if (c.state === "amber" || c.state === "yellow") {
        pushAction(4, "cred", "安排" + c.label, c.expires ? "到期 " + c.expires + "，剩 " + c.days + " 天" : "", c.expires, c.days);
      }
    });
    const missCred = (p.credMissing || []).length;
    if (missCred) pushAction(3, "data", "补 " + missCred + " 类资质证据", "体检/复训/应急/危险品等没有到期日，规则无法判定", null, null);

    /* 2. 风险与事务 */
    const r = p.risk || {};
    function risk(due, label, text) {
      const d = due ? Math.round((new Date(due + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000) : null;
      if (due && d !== null && d <= 0) {
        blockers.push({ kind: "risk", level: "red", label: label, detail: text || ("期限 " + due), days: d, action: "核实并关闭/重排" });
        pushAction(1, "risk", "处理" + label, (text || "") + "（期限 " + due + "）", due, d);
      } else if (due && d !== null && d <= 90) {
        pushAction(4, "risk", "跟进" + label, (text || "") + "（" + due + "）", due, d);
      }
    }
    if (r.rectifyOpen) risk(r.rectifyDue, "整改关闭", r.rectifyText);
    if (r.focusExit) risk(r.focusExit, "重点管控退出评估", r.focusText);
    if (r.checkPlanOpen) risk(r.checkPlanDue, "检查计划", r.checkPlanText);

    /* 2b. 阶段红线：A2 的 24 个月法定线 / 15 个月分控线、A1 转 C 的 210 天线 */
    function milestone(date, days, label, text) {
      if (days === null || days === undefined) return;
      if (days <= 0) {
        blockers.push({ kind: "risk", level: "red", label: label, detail: text + "（" + date + "）", days: days, action: "立即报检/处理" });
        pushAction(1, "risk", "处理" + label, text + "（期限 " + date + "）", date, days);
      } else if (days <= 90) {
        pushAction(4, "risk", "跟进" + label, text + "（剩 " + days + " 天）", date, days);
      }
    }
    if (p.a2law) milestone(p.a2law.date, p.a2law.days, "A2→B 法定红线（24 个月）", "逾期退出副驾驶岗位");
    if (p.a2ctl && p.a2ctl.days !== null && p.a2ctl.days < 0) milestone(p.a2ctl.date, p.a2ctl.days, "A2→B 分控线（15 个月）", "已过分部内控线");
    if (p.redline) milestone(p.redline.date, p.redline.days, p.redline.name || "阶段红线", "按手册期限完成");

    /* 2c. 飞行经历：180 天未执行航线是公司审班提示，不是执照到期 */
    const ex = p.exp || {};
    if (ex.route180 === true) {
      blockers.push({ kind: "exp", level: "amber", label: "180 天未执行航线", detail: "最近一次 " + ex.lastFlight + "，已 " + ex.daysSinceFlight + " 天", days: ex.daysSinceFlight, action: "审班前核对近期经历，安排带飞/恢复" });
      pushAction(2, "exp", "处理 180 天未执行航线", "最近一次 " + ex.lastFlight + "，已 " + ex.daysSinceFlight + " 天；审班表单列风险提示", ex.lastFlight, ex.daysSinceFlight);
    } else if (ex.route180 === null && p.stage && p.stage.indexOf("CAP_") === 0) {
      pushAction(3, "data", "补最近一次飞行日期", "表内没有“最近飞行日期”，180 天未执行航线无法判定", null, null);
    }
    if (ex.monthly10hMet === false) {
      blockers.push({ kind: "exp", level: "amber", label: "A1 每月 10 小时", detail: "本月 " + ex.monthly10h + " h", days: null, action: "补飞行经历，否则视为不满足近期经历" });
      pushAction(2, "exp", "补 A1 每月 10 小时经历", "本月 " + ex.monthly10h + " h，低于 5.2.5.2 的 10 h", null, null);
    }

    /* 3. 硬性项：未达标优先，缺数据其次 */
    unmet.forEach(function (i) {
      const cur = i.cur === null || i.cur === undefined ? "未填" : i.cur;
      blockers.push({ kind: "item", level: "amber", label: i.name, detail: cur + "/" + i.need + (i.unit || ""), action: "补齐经历/检查" });
      pushAction(2, "item", "补" + i.name, cur + "/" + i.need + (i.unit || "") + "，还差 " + Math.max(0, Math.round((i.need - (Number(i.cur) || 0)) * 10) / 10) + (i.unit || ""), null, null);
    });
    unknown.forEach(function (i) {
      blockers.push({ kind: "data", level: "gray", label: i.name, detail: "未填，无法判定", action: "补数据" });
      pushAction(3, "data", "补" + i.name, "当前为空，规则无法判定", null, null);
    });

    /* 4. 状态：风险 > 硬卡点 > 缺数据 > 可报检 > 积累中 */
    let status = "running";
    if (!p.stage || p.stage === "UNK") status = "unknown";
    else if (blockers.some(function (b) { return b.kind === "cred" && b.level === "red"; }) ||
             blockers.some(function (b) { return b.kind === "risk" && b.level === "red"; })) status = "risk";
    else if (p.stage === "INS") status = "terminal";
    else if (unmet.length) status = "blocked";
    else if (unknown.length || missCred) status = "data";
    else if (items.length && met.length === items.length) status = "ready";
    else if (!items.length) status = "unknown";

    if (status === "ready") pushAction(5, "ready", "可报检 / 进入下一阶段", "硬性项已齐，按报检队列安排检查", null, null);
    else if (status === "running") pushAction(5, "running", "按计划积累经历", (p.pipe && p.pipe.eta) ? "按近月起落均增，预计 " + p.pipe.eta + " 达标" : "补月度经历后重算 ETA", null, null);
    else if (status === "terminal") pushAction(6, "terminal", "已到当前通道顶端", "转教员/管理通道需单独评估", null, null);

    actions.sort(function (a, b) { return a.priority - b.priority || (a.days === null ? 9999 : a.days) - (b.days === null ? 9999 : b.days); });
    const rank = { risk: 1, blocked: 2, data: 3, ready: 4, running: 5, terminal: 6, unknown: 7 }[status] || 7;
    const total = items.length;
    const score = total ? Math.round(met.length / total * 100) : null;

    return {
      stage: p.stage, stageLabel: p.stageLabel,
      next: p.stage && NEXT_KEY[p.stage] ? NEXT_KEY[p.stage] : null,
      nextLabel: p.stage ? nextOf(p.stage) : "—",
      status: status, rank: rank, score: score,
      known: known.length, met: met.length, unmet: unmet.length, unknown: unknown.length,
      eta: (p.pipe && p.pipe.eta) || null,
      blockers: blockers, actions: actions,
      nextAction: actions.length ? actions[0] : null,
      timeline: timeline(p)
    };
  }

  function portfolio(people) {
    const byStatus = {}, byStage = {}, top = {};
    const out = { total: 0, byStatus: byStatus, byStage: byStage, ready: 0, risk: 0, blocked: 0, data: 0, running: 0, terminal: 0, unknown: 0, topActions: [] };
    (people || []).forEach(function (p) {
      const x = p.plan; if (!x) return;
      out.total++;
      byStatus[x.status] = (byStatus[x.status] || 0) + 1;
      byStage[x.stage] = (byStage[x.stage] || 0) + 1;
      if (out[x.status] !== undefined) out[x.status]++;
      if (x.nextAction) top[x.nextAction.kind] = (top[x.nextAction.kind] || 0) + 1;
    });
    out.topActions = Object.keys(top).map(function (k) { return { kind: k, count: top[k] }; }).sort(function (a, b) { return b.count - a.count; });
    return out;
  }

  const api = { STAGES: STAGES, NEXT: NEXT, stageOf: stageOf, nextOf: nextOf, plan: plan, timeline: timeline, portfolio: portfolio };
  root.SZLifecycle = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
