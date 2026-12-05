/* 规则层：把《飞行技术管理手册》R08-28 里可编程的条款写成判定函数。
   设计约束（见 docs/架构-v2-确认.md §7）：
     1. 阈值只在这里出现；页面不得写死 120/210/45 之类数字。
     2. 判定不出就沉默（返回 null），不猜、不误报——缺数据的部分由「数据缺口」单独统计。
     3. 每条都带条款号、证据（怎么算的）、动作（下一步做什么）、把握度（firm/doubt）。
     4. 事实（阶段、剩余天数、经历数）由 engine.js 算好，这里只做判定与解释，不重算事实。
   浏览器：window.SZRules；Node：module.exports。 */
(function (root) {
  "use strict";

  const DAY = 86400000;

  function pd(v) {
    if (v === null || v === undefined || v === "") return null;
    if (v instanceof Date) return isFinite(v.getTime()) ? v.getTime() : null;
    const s = String(v).trim().slice(0, 10).replace(/[./]/g, "-");
    const t = Date.parse(s + "T00:00:00Z");
    return isFinite(t) ? t : null;
  }
  function fmt(ms) {
    if (ms === null || ms === undefined) return "—";
    const d = new Date(ms);
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }
  function days(a, b) { return Math.round((a - b) / DAY); }
  function num(v) {
    if (v === null || v === undefined || String(v).trim() === "") return null;
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return isFinite(n) ? n : null;
  }

  /* 依据剩余天数定级：红=已逾期或 30 天内，橙=31–60，黄=61–90 */
  function levelOf(d) {
    if (d === null || d === undefined) return "amber";
    if (d < 0) return "red";
    if (d <= 30) return "red";
    if (d <= 60) return "amber";
    return "yellow";
  }
  /* 到期类证据：统一口径，页面直接展示 */
  function dueHit(ms, T, what) {
    const d = days(ms, T);
    return {
      due: fmt(ms), days: d, level: levelOf(d),
      evidence: what + " · 到期 " + fmt(ms) + "（" + (d < 0 ? "逾期 " + (-d) + " 天" : "剩 " + d + " 天") + "）"
    };
  }

  /* ---------- 规则定义 ---------- */
  const R = [];
  function rule(o) { R.push(o); return o; }

  /* 起算日 + N 天的通用期限规则 */
  function deadline(o) {
    return rule({
      id: o.id, clause: o.clause, topic: o.topic, kind: o.kind || "training",
      action: o.action, doubt: !!o.doubt, needs: o.needs,
      requires: o.requires || "stageSince",
      check: function (env) {
        const p = env.p;
        if (o.stages && o.stages.indexOf(p.stage) < 0) return null;
        const from = o.from ? o.from(p, env) : pd(p.stageSince);
        if (!from) return null;                       // 没有起算日 → 沉默
        const ms = from + o.days * DAY;
        const d = days(ms, env.T);
        if (d > (o.window || 90)) return null;        // 还早，不报
        const src = o.from ? o.fromName : "本阶段起始";
        return dueHit(ms, env.T, src + " " + fmt(from) + " + " + o.days + " 天");
      }
    });
  }

  /* --- 一、副驾驶阶段期限（3.4.4） --- */
  deadline({
    id: "CP_A1_100H", clause: "3.4.4.3", topic: "本场后 120 天内建立 100 小时航线经历",
    stages: ["CP_A1"], days: 120, window: 120,
    action: "安排航线带飞补足 100 小时；逾期须在模拟机重做熟练检查并重新建立 120 天/100 小时",
    needs: "A1 本场训练检查合格日"
  });
  deadline({
    id: "CAP_Z_100H", clause: "3.4.4.3", topic: "机长本场后 120 天内建立 100 小时航线经历",
    stages: ["CAP_Z"], days: 120, window: 120,
    action: "安排航线带飞补足 100 小时；未建立前不得单独执行航线任务",
    needs: "机长本场训练检查合格日"
  });
  deadline({
    id: "CP_A2_450D", clause: "公司副驾驶分控线", topic: "A2→B 分部分控线（15 个月 / 450 天）",
    stages: ["CP_A2"], days: 450, window: 120,
    action: "进入重点带飞、确保按期报检；超过 450 天要写原因，超过 24 个月退出副驾驶岗位",
    needs: "A2 生效日期"
  });
  deadline({
    id: "CP_A2_24M", clause: "公司副驾驶分控线", topic: "A2→B 法定红线（24 个日历月 / 730 天）",
    stages: ["CP_A2"], days: 730, window: 180,
    action: "立即安排 B 类航线技术检查；逾期按规定退出副驾驶岗位",
    needs: "A2 生效日期"
  });
  deadline({
    id: "CP_B_540D", clause: "公司副驾驶分控线", topic: "B→C 分部分控线（18 个月 / 540 天）",
    stages: ["CP_B"], days: 540, window: 120,
    action: "安排转 C 类机长检查；二检通过后 210 个日历日内必须完成，否则降 D 类并终止一次升级训练",
    needs: "B 类生效日期 / 二检通过日"
  });
  deadline({
    id: "CP_B_210D", clause: "公司副驾驶分控线", topic: "二检通过后 210 个日历日内转 C",
    stages: ["CP_B"], days: 210, window: 90,
    from: function (p) { return pd(p.toC && p.toC.second); },
    fromName: "二检通过日",
    requires: "toC.second",
    action: "限期完成 C 类机长检查；逾期降为 D 类副驾驶，视为被终止一次升级训练",
    needs: "二检通过日期（机长A转C 表）"
  });
  deadline({
    id: "CP_C_540D", clause: "公司副驾驶分控线", topic: "C 类副驾驶 18 个月分控线",
    stages: ["CP_C"], days: 540, window: 120,
    action: "核查转 D 类条件与经历完成情况", needs: "C 类生效日期"
  });
  deadline({
    id: "CP_D_540D", clause: "公司副驾驶分控线", topic: "D 类副驾驶 18 个月分控线",
    stages: ["CP_D"], days: 540, window: 120,
    action: "核查转 E 类条件与经历完成情况", needs: "D 类生效日期"
  });
  deadline({
    id: "CP_E_540D", clause: "公司副驾驶分控线", topic: "E 类副驾驶 18 个月分控线",
    stages: ["CP_E"], days: 540, window: 120,
    action: "核查 E 类 3000 小时 / 200 起落与转机长条件", needs: "E 类生效日期"
  });

  rule({
    id: "CAP_A_100H", clause: "3.4.4.8", topic: "A 类机长满 100 小时应转 C 类",
    kind: "training", action: "A 类机长取得资格后 100 小时起可转 C 类，150 小时为截止",
    check: function (env) {
      const p = env.p;
      if (p.stage !== "CAP_A") return null;
      const h = num(p.totalH);
      if (h === null) return null;
      if (h >= 100) return { level: "amber", evidence: "A 类机长总经历 " + h + " 小时（≥100 小时，应安排转 C 类）" };
      return { level: "yellow", evidence: "A 类机长总经历 " + h + " 小时（未满 100 小时，转 C 类门槛）" };
    }
  });
  rule({
    id: "CAP_A_150H", clause: "3.4.4.8", topic: "A 类机长 150 小时转 C 类截止",
    kind: "training", action: "已达 150 小时仍未转 C 类，须立即安排航线检查",
    check: function (env) {
      const p = env.p;
      if (p.stage !== "CAP_A") return null;
      const h = num(p.totalH);
      if (h === null || h < 150) return null;
      return { level: "red", evidence: "A 类机长总经历 " + h + " 小时（已达 150 小时截止线）" };
    }
  });
  rule({
    id: "UPG_TIMES_3", clause: "3.4.4.5", topic: "升级训练次数上限（3 次）",
    kind: "training", action: "已达 2 次升级训练，第三次为上限；再不合格原则上不再安排升级训练",
    check: function (env) {
      const u = env.p.upg;
      const n = u ? num(u.times) : null;
      if (n === null || n < 2) return null;
      return { level: n >= 3 ? "red" : "amber", evidence: "本阶段已进行 " + n + " 次升级训练（上限 3 次）" };
    }
  });

  /* --- 二、年龄边界（3.4.4.5 / 6.16.8） --- */
  rule({
    id: "AGE_45_UPG", clause: "3.4.4.5", topic: "满 45 周岁不再安排升级训练",
    kind: "training", action: "45 周岁为升级训练的年龄上限；此人之后不再安排 A2→B / B→C 等升级训练",
    requires: "birth",
    check: function (env) {
      const p = env.p;
      if (p.kind !== "FO") return null;
      if (p.age === null || p.age === undefined) return null;
      if (p.age < 45) return null;
      return { level: "yellow", evidence: "年龄 " + p.age + " 周岁（≥45，不再安排升级训练）" + (p.ageEst ? "，年龄为估算" : "") };
    }
  });
  rule({
    id: "AGE_50_HIGH", clause: "6.8.1.2", topic: "满 50 周岁转高阶机长 / 教员的年龄限制",
    kind: "training", action: "转高阶机长与教员聘任的年龄上限为 50 周岁，之后按现有等级保持",
    check: function (env) {
      const p = env.p;
      if (p.kind !== "CAP") return null;
      if (p.age === null || p.age === undefined || p.age < 50) return null;
      if (["CAP_Z", "CAP_A", "CAP_C"].indexOf(p.stage) < 0) return null;
      return { level: "yellow", evidence: "年龄 " + p.age + " 周岁（≥50，转高阶机长 / 教员受限）" };
    }
  });
  rule({
    id: "RETIRE_63", clause: "6.16.1", topic: "达 63 周岁：返聘资格与机型限制",
    kind: "qual", action: "63 周岁后只能按返聘程序执行，且不得转机型、不得新增特殊资质",
    requires: "birth",
    check: function (env) {
      const p = env.p;
      if (p.age === null || p.age === undefined || p.age < 63) return null;
      return { level: "amber", evidence: "年龄 " + p.age + " 周岁（≥63，进入返聘管理）" };
    }
  });
  rule({
    id: "RETIRE_65", clause: "6.16.1", topic: "达 65 周岁：不得聘任",
    kind: "qual", action: "65 周岁为聘任上限，须提前办理退出机组资格",
    requires: "birth",
    check: function (env) {
      const p = env.p;
      if (p.age === null || p.age === undefined || p.age < 65) return null;
      return { level: "red", evidence: "年龄 " + p.age + " 周岁（≥65，不得聘任）" };
    }
  });

  /* --- 三、英语资质（3.4.9.2） --- */
  rule({
    id: "EN_EXP", clause: "CCAR-61部·语言能力", topic: "ICAO 英语等级到期",
    kind: "qual", action: "安排英语等级复测；未持有效 4 级不得进入升级训练，国际/地区航线资格随之失效",
    check: function (env) {
      const p = env.p;
      if (!p.enLevel) return null; // 没有等级就没有“过期”一说；等级为空不预警
      if (p.enLeft === null || p.enLeft === undefined) return null;
      if (p.enLeft > 90) return null;
      const d = p.enLeft;
      return {
        level: d < 0 ? "red" : levelOf(d), due: fmt(pd(p.enExp)), days: d,
        evidence: "ICAO " + (p.enLevel || "—") + " 级 · 到期 " + (p.enExp || "—") + "（" + (d < 0 ? "逾期 " + (-d) + " 天" : "剩 " + d + " 天") + "）"
      };
    }
  });
  rule({
    id: "EN_MISSING", clause: "数据质量要求", topic: "有英语等级但没有到期日",
    kind: "quality", action: "补齐 ICAO 英语等级到期日；没有到期日等于无法预警",
    check: function (env) {
      const p = env.p;
      if (!p.enLevel || p.enExp) return null;
      return { level: "gray", evidence: "英语等级 " + p.enLevel + " 级，但到期日为空" };
    }
  });

  /* --- 四、数据缺口（6.14.1 持续监控） --- */
  rule({
    id: "STALE_90", clause: "数据质量要求", topic: "主档超过 90 天未更新",
    kind: "quality", action: "确认该员工数据是否需要更新；长期不更新会让预警和统计同时失真",
    check: function (env) {
      const p = env.p;
      if (p.staleDays === null || p.staleDays === undefined || p.staleDays <= 90 || p.staleDays > 180) return null;
      return { level: "gray", evidence: "最后修改 " + (p.modifiedAt || "—") + "，已 " + p.staleDays + " 天未更新" };
    }
  });
  rule({
    id: "STALE_180", clause: "数据质量要求", topic: "主档超过 180 天未更新",
    kind: "quality", action: "列入数据治理清单，逐个核实后更新",
    check: function (env) {
      const p = env.p;
      if (p.staleDays === null || p.staleDays === undefined || p.staleDays <= 180) return null;
      return { level: "gray", evidence: "最后修改 " + (p.modifiedAt || "—") + "，已 " + p.staleDays + " 天未更新" };
    }
  });
  rule({
    id: "MISS_BIRTH", clause: "数据质量要求", topic: "出生日期缺失",
    kind: "quality", action: "从人员综合信息 / 深圳基地总经历表回填出生日期（允许派生回填）",
    check: function (env) {
      const p = env.p;
      if (p.birth) return null;
      return { level: "gray", evidence: "出生日期为空，45/50/63/65 周岁边界都判不出" };
    }
  });
  rule({
    id: "AGE_BROKEN", clause: "数据质量要求", topic: "年龄列疑似公式失效",
    kind: "quality", action: "不要手改年龄列，应按出生日期重算",
    check: function (env) {
      const p = env.p;
      if (!p.ageBroken || !p.birth) return null; // 无出生日期由 MISS_BIRTH 单独报，避免同一人两条灰警
      return { level: "gray", evidence: "年龄列显示 " + (p.ageRaw || "空") + "，出生日期 " + p.birth + "，两者不一致，以出生日期为准" };
    }
  });
  rule({
    id: "STATUS_UNKNOWN", clause: "数据质量要求", topic: "阶段条件数据不完整",
    kind: "quality", action: "补齐该阶段的前置条件数据（日期/经历/检查），否则无法判定能否晋级",
    check: function (env) {
      const p = env.p;
      if (!p.status || p.status.key !== "unknown") return null;
      const miss = (p.items || []).filter(function (i) { return i.met === null || i.met === undefined; }).length;
      return { level: "gray", evidence: "本阶段有 " + miss + " 项条件缺数据，无法判定是否达标" };
    }
  });

  /* --- 五、阶段硬性项（按阶段绑定条款） --- */
  const ITEM_RULES = [
    ["CP_A1", "训练大纲·副驾驶晋级", "A1 阶段硬性项未达标"],
    ["CP_A2", "训练大纲·副驾驶晋级", "A2 阶段硬性项未达标"],
    ["CP_B", "训练大纲·副驾驶晋级", "B 阶段硬性项未达标"],
    ["CP_C", "训练大纲·副驾驶晋级", "C 阶段硬性项未达标"],
    ["CP_D", "训练大纲·副驾驶晋级", "D 阶段硬性项未达标"],
    ["CP_E", "训练大纲·副驾驶晋级", "E 阶段硬性项未达标"]
  ];
  ITEM_RULES.forEach(function (row) {
    rule({
      id: "ITEM_" + row[0], clause: row[1], topic: row[2], kind: "training", stages: [row[0]],
      action: "按缺失项补齐经历/检查后再报检；硬性项不齐报检也不会通过",
      check: function (env) {
        const p = env.p;
        if (p.stage !== row[0]) return null;
        const bad = (p.items || []).filter(function (i) { return i.met === false && i.need !== null && i.need !== undefined; });
        if (!bad.length) return null;
        const txt = bad.map(function (i) {
          return i.name + "（" + (i.cur === null || i.cur === undefined ? "未填" : i.cur) + "/" + i.need + (i.unit || "") + "）";
        }).join("；");
        return { level: "amber", evidence: "未达标 " + bad.length + " 项：" + txt };
      }
    });
  });

  /* --- 六、教员资格（3.4.6.2） --- */
  rule({
    id: "TEACHER_36M", clause: "3.4.6.1", topic: "教员等级 36 个月有效期",
    kind: "qual", action: "期满前 90 天内完成相应教员等级更新检查，否则等级失效",
    needs: "教员聘任 / 等级生效日",
    requires: "teacher.validFrom",
    check: function (env) {
      const p = env.p;
      const t = p.teacher;
      if (!t) return null;
      const from = pd(t.validFrom);
      if (!from) return null;
      const ms = from + 1095 * DAY;
      const d = days(ms, env.T);
      if (d > 120) return null;
      return dueHit(ms, env.T, "教员等级生效 " + fmt(from) + " + 36 个日历月");
    }
  });
  rule({
    id: "TEACHER_REFRESH", clause: "6.9.11.4", topic: "本场教员每半年复训",
    kind: "qual", action: "每半年安排一次本场教员复训，否则取消本场教员资格",
    needs: "上次本场教员复训日期",
    requires: "teacher.refreshAt",
    check: function (env) {
      const p = env.p;
      const t = p.teacher;
      if (!t || !t.refreshAt) return null;
      const ms = pd(t.refreshAt) + 183 * DAY;
      const d = days(ms, env.T);
      if (d > 60) return null;
      return dueHit(ms, env.T, "上次复训 " + t.refreshAt + " + 半年");
    }
  });
  rule({
    id: "TEACHER_LEVEL_MISSING", clause: "3.4.6.2", topic: "教员无等级 / 聘任信息",
    kind: "quality", action: "补录教员等级、聘任日期，否则 36 个月有效期无从监控",
    check: function (env) {
      const p = env.p;
      if (!p.isTeacher) return null;
      const t = p.teacher || {};
      if (t.level) return null;
      return { level: "gray", evidence: "标记为带飞教员，但没有教员等级与聘任日期" };
    }
  });

  /* --- 七、其他资质有效期（读 engine 的资质长表，不再读不存在的布尔） --- */
  function credOf(p, k) {
    return (p && p.credIndex && p.credIndex[k]) || null;
  }
  /* --- 七之二、飞行经历（审班/近期经历） --- */
  rule({
    id: "FLT_180", clause: "2.3.1", topic: "机长 180 天未执行航线任务",
    kind: "exp", action: "审班前核对近期经历，必要时安排带飞或本场恢复；不能直接作为机组必需成员",
    requires: "exp.daysSinceFlight",
    check: function (env) {
      const p = env.p;
      if (p.kind !== "CAP") return null;
      const d = p.exp && p.exp.daysSinceFlight;
      if (d === null || d === undefined) return null;
      if (d < 180) return null;
      return {
        level: "amber", days: d,
        evidence: "最近一次飞行 " + (p.exp.lastFlight || "—") + "，已 " + d + " 天未执行航线（审班规则 A17）"
      };
    }
  });
  rule({
    id: "FLT_A1_MONTH", clause: "5.2.5.2", topic: "A1 每月 10 小时飞行经历",
    kind: "exp", action: "补足本月飞行小时，否则视为不满足 90 天 3 起落",
    requires: "exp.monthly10h",
    check: function (env) {
      const p = env.p;
      if (p.stage !== "CP_A1") return null;
      if (!p.exp || p.exp.monthly10h === null || p.exp.monthly10h === undefined) return null;
      if (p.exp.monthly10h >= 10) return null;
      return { level: "amber", evidence: "本月飞行 " + p.exp.monthly10h + " h（<10 h）" };
    }
  });

  const QUAL_RULES = [
    ["PROF_CHECK", "3.4.13.2", "熟练检查（前 6 个月完成）", "PROF", "熟练检查到期日（资质梳理表）"],
    ["MED", "5.2.2.2", "I 级体检合格证", "MED", "体检合格证有效期（资质梳理表）"],
    ["LDG_90D", "5.2.5.1", "90 个连续日历日 3 起落", "LDG90", "近期经历是否满足（资质梳理表）"],
    ["RECURRENT", "3.4.13.1", "定期复训（12 个月）", "REC", "复训（资质梳理表）", "TO-13.6.1"],
    ["EMERG", "3.4.10", "应急生存训练（24 个月）", "EMERG", "应急训练（资质梳理表）", "TO-15.6.4"],
    ["PBN", "训练大纲·PBN", "PBN / RNP 训练（12 个月）", "PBN", "PBN 训练到期日（资质梳理表）", "TO-43.8"],
    ["DG_EXP", "训练大纲·危险品", "危险品训练（24 个月）", "DG", "危险品（资质梳理表）", "TO-2.6.2.1"],
    ["SEC_EXP", "训练大纲·安保", "安保培训（24 个月）", "SEC", "安保培训（资质梳理表）", "TO-40.7"],
    ["SEASON_EXP", "公司换季要求", "换季学习（每半年）", "SEASON", "换季学习（资质梳理表）", null],
    ["CRM_EXP", "训练大纲·CRM", "CRM 训练（24 个月）", "CRM", "CRM 完成日期（资质梳理表）", "TO-24.7.1.1"],
    ["CAP_YEAR", "5.4.3.1", "机长年度航线检查（12 个月）", "CAPYEAR", "机长年度（资质梳理表）"],
    ["TRI_EXP", "3.4.6.1", "TRI 教员资格（36 个月）", "TRI", "TRI（仅教员填写）"],
    ["PASS_EXP", "证件管理", "护照有效期", "PASS", "护照有效期（资质梳理表）"]
  ];
  QUAL_RULES.forEach(function (row) {
    rule({
      id: row[0], clause: row[1], topic: row[2], kind: "qual", needs: row[4], cred: row[3], train: row[5] || null,
      action: "按手册周期安排复训/检查；到期未完成即失去相应运行资格",
      check: function (env) {
        const p = env.p;
        const c = credOf(p, row[3]);
        if (!c || c.state === "missing" || c.state === "na" || !c.expires) return null;
        if (row[3] === "LDG90") {
          if (c.state === "valid") return null;
          return { level: "red", evidence: "近期经历不满足 90 天 3 起落（表中标记“" + (c.evidence || "否") + "”）" };
        }
        const ms = pd(c.expires);
        if (!ms) return null;
        const d = days(ms, env.T);
        if (d > 90) return null;
        return dueHit(ms, env.T, c.label + "（" + (c.source || "资质梳理表") + "）");
      }
    });
  });

  /* --- 八、风险与事务（读 engine 挂到人身上的 risk） --- */
  const RISK_RULES = [
    ["RECTIFY_OVERDUE", "6.14.1", "整改超期未关闭", "rectifyDue", "rectifyOpen", "整改期限", "risk.rectifyDue"],
    ["FOCUS_EXIT", "6.14.1", "重点人员管控到期", "focusExit", null, "最早退出时间", "risk.focusExit"],
    ["CHECKPLAN", "公司检查计划管理", "检查计划超期", "checkPlanDue", "checkPlanOpen", "计划检查日期", "risk.checkPlanDue"]
  ];
  RISK_RULES.forEach(function (row) {
    rule({
      id: row[0], clause: row[1], topic: row[2], kind: "risk", needs: row[5], requires: row[6], risk: row[3],
      action: "核实后关闭或重排；超期项要在分部任务里留痕",
      check: function (env) {
        const p = env.p;
        const r = p.risk || {};
        if (row[4] && !r[row[4]]) return null;
        const ms = pd(r[row[3]]);
        if (!ms) return null;
        const d = days(ms, env.T);
        const window = row[0] === "CHECKPLAN" ? 30 : 90;
        if (d > window) return null;
        return {
          level: d < 0 ? "red" : d <= 30 ? "amber" : "yellow",
          due: fmt(ms), days: d,
          evidence: row[2] + " · 期限 " + fmt(ms) + "（" + (d < 0 ? "逾期 " + (-d) + " 天" : "剩 " + d + " 天") + "）"
        };
      }
    });
  });

  /* ---------- 对外接口 ---------- */
  const RULES_BY_ID = {};
  R.forEach(function (r) { RULES_BY_ID[r.id] = r; });

  function evaluate(engine) {
    const out = [];
    if (!engine || !engine.people) return out;
    const T = pd(engine.meta && engine.meta.today) || Date.now();
    engine.people.forEach(function (p) {
      R.forEach(function (r) {
        let hit = null;
        try { hit = r.check({ p: p, T: T, engine: engine }); } catch (e) { hit = null; }
        if (!hit) return;
        out.push({
          id: p.id, who: p.name, pid: p.id, grade: p.stageLabel, unit: p.unit,
          ruleId: r.id, clause: r.clause, topic: r.topic, kind: r.kind,
          level: hit.level || "amber",
          name: r.topic, due: hit.due || null, days: (hit.days === undefined ? null : hit.days),
          evidence: hit.evidence || "", action: r.action || "",
          confidence: r.doubt ? "doubt" : "firm",
          needs: r.needs || null
        });
      });
    });
    out.sort(function (a, b) { return (a.days === null ? 9999 : a.days) - (b.days === null ? 9999 : b.days); });
    return out;
  }

  /* 说明页：267 条规则目录（由 tools/kb/gen_catalog_js.py 生成） */
  function catalog() {
    const c = root.SZRuleCatalog;
    if (!c) return { rows: [], counts: null };
    return c;
  }
  /* 按级别/类目汇总，给驾驶舱用。灰=数据缺口，单独计，不混进"预警"口径。 */
  function summarize(alerts) {
    const by = { red: 0, amber: 0, yellow: 0, gray: 0 };
    const kind = {};
    const people = {}, qpeople = {};
    let hot = 0, quality = 0;
    (alerts || []).forEach(function (a) {
      by[a.level] = (by[a.level] || 0) + 1;
      kind[a.kind] = (kind[a.kind] || 0) + 1;
      if (a.level === "gray") { quality++; qpeople[a.id] = 1; }
      else { hot++; people[a.id] = 1; }
    });
    return {
      byLevel: by, byKind: kind,
      hot: hot, quality: quality,
      people: Object.keys(people).length, qualityPeople: Object.keys(qpeople).length,
      total: (alerts || []).length
    };
  }

  /* 规则覆盖度：解释“为什么这条没报”——命中 / 缺数据 / 无适用人员 / 已判定无触发。
     这是把“40 条里 20 条沉默”从黑箱变成可核对清单的关键。 */
  function hasPath(p, path) {
    let o = p;
    const parts = String(path || "").split(".");
    for (let i = 0; i < parts.length; i++) {
      if (o === null || o === undefined) return false;
      o = o[parts[i]];
    }
    return o !== null && o !== undefined && o !== "";
  }
  function coverage(engine, alerts) {
    const fired = {};
    (alerts || []).forEach(function (a) { fired[a.ruleId] = (fired[a.ruleId] || 0) + 1; });
    const people = (engine && engine.people) || [];
    return R.map(function (r) {
      const hits = fired[r.id] || 0;
      let status = "clear", reason = "已判定，当前无触发";
      if (hits) {
        status = "fired"; reason = "命中 " + hits + " 条";
      } else if (r.cred) {
        const n = people.filter(function (p) {
          const c = credOf(p, r.cred);
          return c && c.state !== "missing";
        }).length;
        if (!n) { status = "blocked"; reason = "缺数据：" + (r.needs || r.cred); }
        else { reason = "已判定，当前无到期（已有 " + n + " 人数据）"; }
      } else if (r.requires) {
        const n = people.filter(function (p) { return hasPath(p, r.requires); }).length;
        if (!n) { status = "blocked"; reason = "缺数据：" + (r.needs || r.requires); }
        else { reason = "已判定，当前无触发（" + n + " 人有该字段）"; }
      } else if (r.stages) {
        const n = people.filter(function (p) { return r.stages.indexOf(p.stage) >= 0; }).length;
        if (!n) { status = "na"; reason = "当前无该阶段人员"; }
        else { reason = "已判定，当前无触发（" + n + " 人）"; }
      }
      return {
        id: r.id, clause: r.clause, topic: r.topic, kind: r.kind,
        needs: r.needs || "", status: status, hits: hits, reason: reason
      };
    });
  }

  const API = {
    RULES: R, RULES_BY_ID: RULES_BY_ID, RULE_COUNT: R.length,
    evaluate: evaluate, catalog: catalog, summarize: summarize, coverage: coverage,
    levelOf: levelOf, fmt: fmt, pd: pd,
    meta: { manual: "CSN-FLT-02 R08-28", effective: "2026-10-31" }
  };

  root.SZRules = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
