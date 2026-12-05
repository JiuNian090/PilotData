/* 全生命周期要求知识库（P10）
   把“哪个阶段、什么类别、什么阈值、依据哪条、数据从哪来”集中在一处。
   这里只放静态规则，不读数据、不写表；页面用 p.cred/p.exp/p.items 现算覆盖。 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SZCycle = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const STAGES = [
    { key: "STU", label: "学员/新雇员", short: "学员", order: 1 },
    { key: "CP_A1", label: "A1 副驾驶", short: "A1", order: 2 },
    { key: "CP_A2", label: "A2 副驾驶", short: "A2", order: 3 },
    { key: "CP_B", label: "B 类副驾驶", short: "B", order: 4 },
    { key: "CP_C", label: "C 类副驾驶", short: "C", order: 5 },
    { key: "CP_D", label: "D 类副驾驶", short: "D", order: 6 },
    { key: "CP_E", label: "E 类副驾驶", short: "E", order: 7 },
    { key: "CAP_Z", label: "Z 类机长", short: "Z", order: 8 },
    { key: "CAP_A", label: "A 类机长", short: "A", order: 9 },
    { key: "CAP_C", label: "C 类机长", short: "C 机", order: 10 },
    { key: "CAP_D", label: "D 类机长", short: "D 机", order: 11 },
    { key: "CAP_E", label: "E 类机长", short: "E 机", order: 12 },
    { key: "CAP_F", label: "F 类机长", short: "F", order: 13 },
    { key: "INS", label: "教员", short: "教员", order: 14 }
  ];

  const CATS = ["资质", "飞行经历", "起落", "课程/检查", "年龄/其他"];

  /* cred: 读 p.credIndex[k]；exp: 读 p.exp[field]；item: 在 p.items 里按关键词找；none: 仅知识展示 */
  const REQS = [
    { stage: "*", cat: "资质", label: "I 级体检合格证", value: "有效", clause: "5.2.2.2", source: "人员运行资质梳理表·体检合格证有效期", cred: "MED" },
    { stage: "*", cat: "资质", label: "ICAO 英语等级", value: "4 级及以上，有效期内", clause: "CCAR-61部·语言能力", source: "人员基础信息·英语等级/英语到期日期", cred: "EN" },
    { stage: "*", cat: "资质", label: "熟练检查", value: "每 6 个月，基准月 ±1 个月", clause: "3.4.13.2", source: "人员运行资质梳理表·熟练检查到期日", cred: "PROF" },
    { stage: "*", cat: "资质", label: "定期复训", value: "每 12 个月", clause: "3.4.13.1", source: "人员运行资质梳理表·复训", cred: "REC" },
    { stage: "*", cat: "课程/检查", label: "应急生存训练", value: "每 24 个月；IOSA 每 12 个月", clause: "3.4.10", source: "人员运行资质梳理表·应急训练", cred: "EMERG", train: "TO-15.6.4" },
    { stage: "*", cat: "课程/检查", label: "危险品训练", value: "每 24 个月", clause: "训练大纲·危险品", source: "人员运行资质梳理表·危险品", cred: "DG", train: "TO-2.6.2.1" },
    { stage: "*", cat: "课程/检查", label: "安保培训", value: "每 24 个月", clause: "训练大纲·安保", source: "人员运行资质梳理表·安保培训", cred: "SEC", train: "TO-40.7" },
    { stage: "*", cat: "课程/检查", label: "换季学习", value: "每半年", clause: "公司换季要求", source: "人员运行资质梳理表·换季学习", cred: "SEASON" },
    { stage: "*", cat: "课程/检查", label: "CRM 训练", value: "初始 + 每 24 个月复训", clause: "训练大纲·CRM", source: "人员运行资质梳理表·CRM完成日期", cred: "CRM", train: "TO-24.7.1.1" },
    { stage: "*", cat: "课程/检查", label: "PBN 训练", value: "每 12 个月", clause: "训练大纲·PBN", source: "人员运行资质梳理表·PBN训练到期日", cred: "PBN", train: "TO-43.8" },
    { stage: "*", cat: "飞行经历", label: "90 天 3 起落", value: "前 90 个连续日历日内 ≥3 次起飞和着陆", clause: "5.2.5.1", source: "人员运行资质梳理表·近期经历是否满足", cred: "LDG90" },
    { stage: "*", cat: "年龄/其他", label: "BMI", value: "初始/升级/首聘机长原则上 ≤28", clause: "3.1.13.2", source: "健康信息收集_月度·BMI（仅参考，不是体检结论）", exp: "bmi", manual: true },

    { stage: "STU", cat: "课程/检查", label: "新雇员培训", value: "入职初始训练", clause: "3.4.2", source: "学习记录/学员跟踪表", item: "新雇员", manual: true },
    { stage: "STU", cat: "课程/检查", label: "初始训练与本场", value: "按机型大纲完成", clause: "训练大纲·副驾驶晋级", source: "学员跟踪表·训练阶段/进度", item: "初始", manual: true },
    { stage: "STU", cat: "资质", label: "体检/英语/安保/危险品", value: "进入训练前具备", clause: "5.2.2.2 / CCAR-61部·语言能力", source: "人员运行资质梳理表", cred: "MED" },

    { stage: "CP_A1", cat: "资质", label: "A1 资质生效", value: "本场检查通过", clause: "训练大纲·副驾驶晋级", source: "A1副驾驶资质监控·A1资质生效日期", item: "A1" },
    { stage: "CP_A1", cat: "飞行经历", label: "航线运行经历", value: "≥25 h", clause: "训练大纲·副驾驶晋级", source: "A1副驾驶资质监控·航线25小时经历", item: "航线运行经历" },
    { stage: "CP_A1", cat: "飞行经历", label: "100 小时航线经历", value: "本场合格后 120 天内建立", clause: "3.4.4.3", source: "A1副驾驶资质监控·100小时已积累时间", item: "100 小时" },
    { stage: "CP_A1", cat: "飞行经历", label: "跟班航段", value: "≥2 个航段", clause: "训练大纲·副驾驶晋级", source: "A1副驾驶资质监控·跟班2个航段", item: "跟班" },
    { stage: "CP_A1", cat: "起落", label: "本阶段起落", value: "A2 需 ≥4 个", clause: "训练大纲·副驾驶晋级", source: "A1副驾驶资质监控·总起落数", item: "本阶段起落" },
    { stage: "CP_A1", cat: "飞行经历", label: "A1 每月 10 小时", value: "从获得资格次月起每月 ≥10 h", clause: "5.2.5.2", source: "需月度飞行时间明细；当前表无", exp: "monthly10h" },
    { stage: "CP_A1", cat: "课程/检查", label: "A1 一体化课程", value: "升级 A2 前完成", clause: "训练大纲·副驾驶晋级", source: "学习记录/训练记录", item: "一体化" },

    { stage: "CP_A2", cat: "飞行经历", label: "总经历", value: "≥300 h", clause: "训练大纲·副驾驶晋级", source: "A2副驾驶资质监控·总经历时间", item: "本机型经历" },
    { stage: "CP_A2", cat: "起落", label: "转 B 积累起落", value: "≥30 个", clause: "训练大纲·副驾驶晋级", source: "A2副驾驶资质监控·转B积累起落数", item: "转 B" },
    { stage: "CP_A2", cat: "课程/检查", label: "报务培训", value: "完成", clause: "训练大纲·副驾驶晋级", source: "A2副驾驶资质监控·是否完成报务培训", item: "报务" },
    { stage: "CP_A2", cat: "课程/检查", label: "A2 一体化 + 国际理论 + LVO", value: "升级 B 前完成", clause: "训练大纲·副驾驶晋级", source: "学习记录/训练记录", item: "一体化" },
    { stage: "CP_A2", cat: "年龄/其他", label: "A2→B 时限", value: "A2 后 24 个月内通过，否则退出", clause: "训练大纲·副驾驶晋级", source: "A2 生效日 + 检查日期", exp: "a2law" },
    { stage: "CP_A2", cat: "课程/检查", label: "本场/航线检查", value: "升级检查通过", clause: "训练大纲·副驾驶晋级", source: "检查计划/训练记录", item: "检查" },

    { stage: "CP_B", cat: "飞行经历", label: "总经历", value: "≥600 h", clause: "训练大纲·副驾驶晋级", source: "B类副驾驶监控·总经历时间", item: "本机型经历" },
    { stage: "CP_B", cat: "起落", label: "转 C 积累起落", value: "≥100 个", clause: "训练大纲·副驾驶晋级", source: "B类副驾驶监控·转C/D积累起落数", item: "转 C" },
    { stage: "CP_B", cat: "课程/检查", label: "B 一体化课程", value: "转 C 前完成", clause: "训练大纲·副驾驶晋级", source: "学习记录", item: "一体化" },
    { stage: "CP_B", cat: "课程/检查", label: "模拟机 + 航线检查", value: "转 C 检查通过", clause: "训练大纲·副驾驶晋级", source: "检查计划/训练记录", item: "检查" },

    { stage: "CP_C", cat: "飞行经历", label: "总经历", value: "≥1500 h", clause: "训练大纲·副驾驶晋级", source: "C类副驾驶监控·总经历时间", item: "本机型经历" },
    { stage: "CP_C", cat: "起落", label: "转 D 积累起落", value: "≥200 个", clause: "训练大纲·副驾驶晋级", source: "C类副驾驶监控·转C/D积累起落数", item: "转 D" },
    { stage: "CP_C", cat: "课程/检查", label: "C 一体化课程", value: "转 D 前完成", clause: "训练大纲·副驾驶晋级", source: "学习记录", item: "一体化" },
    { stage: "CP_C", cat: "课程/检查", label: "模拟机 + 本场 + 航线检查", value: "转 D 检查通过", clause: "训练大纲·副驾驶晋级", source: "检查计划/训练记录", item: "检查" },

    { stage: "CP_D", cat: "起落", label: "升级训练起落缺口", value: "≤0（表中差起落数）", clause: "训练大纲·副驾驶晋级", source: "D类副驾驶·差起落数", item: "起落缺口" },
    { stage: "CP_D", cat: "课程/检查", label: "升级训练", value: "完成", clause: "训练大纲·副驾驶晋级", source: "D类副驾驶·升级次数/训练记录", item: "升级训练" },
    { stage: "CP_D", cat: "年龄/其他", label: "升级次数", value: "累计 3 次转资深副驾驶", clause: "公司副驾驶分控线", source: "D类副驾驶·升级次数", item: "升级次数" },

    { stage: "CP_E", cat: "飞行经历", label: "左座经历", value: "≥250 h", clause: "训练大纲·副驾驶晋级", source: "左座人员监控·左座累计", item: "左座" },
    { stage: "CP_E", cat: "起落", label: "左座起落", value: "≥80 个", clause: "训练大纲·副驾驶晋级", source: "左座人员监控·左座累计起落", item: "左座" },
    { stage: "CP_E", cat: "课程/检查", label: "机长答辩/检查", value: "通过", clause: "训练大纲·副驾驶晋级", source: "检查计划/训练记录", item: "答辩" },

    { stage: "CAP_Z", cat: "课程/检查", label: "机长本场训练", value: "通过", clause: "训练大纲·副驾驶晋级", source: "机长本场/检查记录", item: "本场", manual: true },
    { stage: "CAP_Z", cat: "飞行经历", label: "本场后 120 天 100 h", value: "建立航线经历", clause: "3.4.4.3", source: "需航线经历明细", item: "120 天" },

    { stage: "CAP_A", cat: "飞行经历", label: "A 类机长经历", value: "100 h / 150 h 分档", clause: "公司副驾驶分控线", source: "机长A转C·A类机长起落/经历", item: "100 h" },
    { stage: "CAP_A", cat: "课程/检查", label: "二检", value: "通过并进入 A→C 评估", clause: "公司副驾驶分控线", source: "机长A转C·二检通过日期", item: "二检", manual: true },
    { stage: "CAP_A", cat: "年龄/其他", label: "A→C 210 天", value: "二检后 210 天内完成转 C", clause: "公司副驾驶分控线", source: "机长A转C·180天到期日期", item: "210" },

    { stage: "CAP_C", cat: "课程/检查", label: "机长年度航线检查", value: "每 12 个月", clause: "5.4.3.1", source: "人员运行资质梳理表·机长年度", cred: "CAPYEAR" },
    { stage: "CAP_C", cat: "飞行经历", label: "180 天未执行航线", value: "审班前提示并核对近期经历", clause: "2.3.1（审班规则 A17）", source: "需最近一次飞行日期；当前表无", exp: "route180" },
    { stage: "CAP_D", cat: "课程/检查", label: "机长年度航线检查", value: "每 12 个月", clause: "5.4.3.1", source: "人员运行资质梳理表·机长年度", cred: "CAPYEAR" },
    { stage: "CAP_E", cat: "课程/检查", label: "机长年度航线检查", value: "每 12 个月", clause: "5.4.3.1", source: "人员运行资质梳理表·机长年度", cred: "CAPYEAR" },
    { stage: "CAP_F", cat: "课程/检查", label: "机长年度航线检查", value: "每 12 个月", clause: "5.4.3.1", source: "人员运行资质梳理表·机长年度", cred: "CAPYEAR" },

    { stage: "INS", cat: "资质", label: "TRI 教员资格", value: "36 个月，期满前 90 天更新", clause: "3.4.6.1", source: "人员运行资质梳理表·TRI（仅教员填写）", cred: "TRI" },
    { stage: "INS", cat: "课程/检查", label: "教员本场复训", value: "每半年", clause: "6.9.11.4", source: "训练记录", item: "复训" }
  ];

  const COURSES = [
    { stage: "STU", label: "新雇员培训 / 初始训练", when: "入职", evidence: "学员跟踪表" },
    { stage: "CP_A1", label: "A1 一体化课程", when: "A1 期间", evidence: "学习记录" },
    { stage: "CP_A2", label: "A2 一体化 + 国际理论 + LVO", when: "转 B 前", evidence: "学习记录" },
    { stage: "CP_B", label: "B 一体化课程", when: "转 C 前", evidence: "学习记录" },
    { stage: "CP_C", label: "C 一体化课程", when: "转 D 前", evidence: "学习记录" },
    { stage: "CP_D", label: "升级训练", when: "转 E / 机长前", evidence: "训练记录" },
    { stage: "*", label: "应急生存 / CRM / 危险品 / 安保 / 换季 / PBN", when: "按周期复训", evidence: "人员运行资质梳理表" },
    { stage: "CAP_*", label: "机长年度航线检查", when: "每 12 个月", evidence: "人员运行资质梳理表" },
    { stage: "INS", label: "TRI 更新 / 教员复训", when: "36 个月 / 每半年", evidence: "人员运行资质梳理表" }
  ];

  function forStage(key) {
    return REQS.filter(function (r) { return r.stage === "*" || r.stage === key; });
  }

  /* 要求 → 规则映射：有规则的自动判，没有的明确标“手工核对”，不假装已覆盖。 */
  const RULE_BY_CRED = {
    MED: "MED", EN: "EN_EXP", PROF: "PROF_CHECK", REC: "RECURRENT", EMERG: "EMERG",
    DG: "DG_EXP", SEC: "SEC_EXP", SEASON: "SEASON_EXP", CRM: "CRM_EXP", PBN: "PBN",
    LDG90: "LDG_90D", CAPYEAR: "CAP_YEAR", PASS: "PASS_EXP", TRI: "TRI_EXP"
  };
  const RULE_BY_EXP = { route180: "FLT_180", monthly10h: "FLT_A1_MONTH", a2law: "CP_A2_24M" };
  const ITEM_BY_STAGE = {
    CP_A1: "ITEM_CP_A1", CP_A2: "ITEM_CP_A2", CP_B: "ITEM_CP_B",
    CP_C: "ITEM_CP_C", CP_D: "ITEM_CP_D", CP_E: "ITEM_CP_E"
  };

  function ruleOf(r) {
    if (!r) return null;
    if (r.rule) return r.rule;
    if (r.cred && RULE_BY_CRED[r.cred]) return RULE_BY_CRED[r.cred];
    if (r.exp && RULE_BY_EXP[r.exp]) return RULE_BY_EXP[r.exp];
    if (r.item && ITEM_BY_STAGE[r.stage]) return ITEM_BY_STAGE[r.stage];
    if (r.item === "升级次数") return "UPG_TIMES_3";
    if (r.item === "100 h" && r.stage === "CAP_A") return "CAP_A_100H";
    if (r.item === "120 天" && r.stage === "CAP_Z") return "CAP_Z_100H";
    if (r.item === "210" && r.stage === "CAP_A") return "CP_B_210D";
    if (r.stage === "INS" && r.item === "复训") return "TEACHER_REFRESH";
    return null;
  }

  return {
    STAGES: STAGES, CATS: CATS, REQS: REQS, COURSES: COURSES,
    forStage: forStage, ruleOf: ruleOf
  };
});

