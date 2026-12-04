/* 应用外壳：导航、路由、数据页（导入 / 报告 / 规则说明）、P5 占位。
   数据只来自 window.DATA（boot.js 或 data.js），本文件不做任何联网。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const NAV = [
    { g: "总览", items: [{ k: "overview", t: "预警概览", ic: "◎" }, { k: "alerts", t: "预警中心", ic: "⚠" }] },
    { g: "人员", items: [{ k: "people", t: "人员名册", ic: "☰" }, { k: "quals", t: "资质矩阵", ic: "▤" }] },
    { g: "晋升通道", items: [
      { k: "fo", t: "副驾驶晋升", ic: "⇉" },
      { k: "cap", t: "机长晋升", ic: "✈" },
      { k: "ins", t: "教员资格", ic: "✎" },
      { k: "upg", t: "拟升级监控", ic: "⇡" },
      { k: "seat", t: "左座监控", ic: "▤" }
    ] },
    { g: "人员管理", items: [{ k: "health", t: "健康与体检", ic: "♥" }, { k: "team", t: "队伍与事务", ic: "❖" }] },

    { g: "数据", items: [{ k: "data", t: "数据与规则", ic: "⚙" }] }
  ];
  const TITLES = {
    overview: ["预警概览", "分部健康度 · 今日必办"],
    alerts: ["预警中心", "按剩余天数分四级 · 点任一条看依据"],
    people: ["人员名册", "全员档案 · 搜索与筛选"],
    fo: ["副驾驶晋升", "A1 → A2 → B → C → D → E · 每段差什么"],
    cap: ["机长晋升", "Z → A → C → D → E → F · 分控线与拟升级"],
    ins: ["教员资格", "教员等级 · 带飞学员 · 36 个月更新"],
    upg: ["拟升级监控", "晋升次数 · 还需补充 · 模拟机与本场"],
    seat: ["左座监控", "左座 250 h / 80 起落 · 检查与结果"],
    quals: ["资质矩阵", "九类运行资质 · 到期与缺口"],
    health: ["健康与体检", "月度 BMI · 血压 · 锻炼/饮酒/抽烟 · 与体检结论相关"],
    team: ["队伍与事务", "谈心 · 检查 · 整改 · 任务"],
    data: ["数据与规则", "导入整份台账 · 查看校验报告 · 规则说明"],
    person: ["人员详情", "阶段 · 硬性项 · 预警记录 · 晋升规则"]
  };
  const P5 = {
    people: ["人员名册", "全员 360 卡片：阶段、总经历、英语、资质、当前卡点、最近变动；支持姓名/员工号/班组/阶段筛选，点开看个人时间线。", (D) => D.people.length + " 人在册"],
    fo: ["副驾驶晋升", "A1→A2→B→C→D→E 每段人数与卡点。", (D) => D.people.filter((p) => /^CP_|^STU$/.test(p.stage)).length + " 人"],
    cap: ["机长晋升", "Z→A→C→D→E→F 分控线与拟升级。", (D) => D.people.filter((p) => /^CAP_/.test(p.stage)).length + " 人"],
    ins: ["教员资格", "教员等级与带飞学员。", (D) => D.people.filter((p) => p.teacher || p.stage === "INS").length + " 人"],
    quals: ["资质矩阵", "RNP / 三类 / 昆明 / 大连 / FBOP / ENEA / ESEA / RNEA / RSEA 九类，人×资质矩阵视图，空格=缺，颜色=到期远近。", (D) => {
      const n = D.people.filter((p) => p.quals && Object.keys(p.quals).some((k) => p.quals[k])).length; return n + " 人有资质记录";
    }],
    team: ["队伍与事务", "重点人员管控、谈心谈话、检查计划、整改帮扶、工作任务；从预警一键生成待办，关闭要留痕。", (D) => (D.gaps ? D.gaps.length + " 类共性缺口" : "待接入")]
  };

  const state = { alerts: [], cat: null, dataTab: "import", catQ: "", catKind: "all", catLimit: 60 };

  function srcInfo() {
    try { return JSON.parse(localStorage.getItem("szw5_data_src_v1") || "null"); } catch (e) { return null; }
  }
  function reportInfo() {
    try { return JSON.parse(localStorage.getItem("szw5_import_report_v1") || "null"); } catch (e) { return null; }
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

  /* 数据源操作条：切换 / 清除 / 退出登录 */
  function dataActions() {
    const bar = U.el("div", "dsacts");
    const f = U.el("input");
    f.type = "file"; f.accept = ".xlsx"; f.style.display = "none";

    const sw = U.el("button", "btn", "切换数据源");
    sw.onclick = function () { f.click(); };
    f.onchange = function () { if (f.files && f.files[0]) runImport(f.files[0], function (m, err) {
      const st = document.getElementById("dsState");
      if (st) { st.textContent = m; st.style.color = err ? "var(--red)" : "var(--muted)"; }
    }); };

    const cl = U.el("button", "btn ghost", "清除本机数据");
    cl.onclick = function () {
      U.ask({
        title: "清除本机数据？",
        desc: "只删这台浏览器里存的台账数据（localStorage），不会动云端表格，也不影响随站点内置的那份数据。清了以后要重新导入才能看页面。",
        options: [{ label: "清除并重新载入", value: "ok", kind: "danger" }],
      }).then(function (v) {
        if (v !== "ok") return;
        clearLocalData();
        location.reload();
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
          desc: "退出后需要重新输入访问密码（7 天免输会失效）。是否同时清空这台电脑上保存的台账数据？",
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
    st.textContent = isLocalFile ? "本地打开：没有密码门，数据只在这台电脑。" : "退出登录由站点密码门处理，不影响云端表格。";

    bar.appendChild(sw);
    bar.appendChild(cl);
    bar.appendChild(out);
    bar.appendChild(f);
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
    const ttl = U.el("div", "ttl");
    ttl.innerHTML = "<h1>" + U.esc(t[0]) + '</h1><div class="sub">' + U.esc(t[1]) + "</div>";
    ttl.title = "双击回到顶部";
    ttl.ondblclick = function () { window.scrollTo({ top: 0, behavior: "smooth" }); };
    bar.appendChild(ttl);
    bar.appendChild(U.el("span", "sp"));
    const D = root.DATA;
    const pr = U.el("button", "btn", "打印 / PDF");
    pr.title = "打印当前页；在打印对话框里选“另存为 PDF”";
    pr.onclick = () => { if (U.printPage) U.printPage(); else window.print(); };
    bar.appendChild(pr);
    return bar;
  }

  function navButtons(view, onPick) {
    const hot = state.alerts.filter((a) => a.level === "red").length;
    const frag = document.createDocumentFragment();
    NAV.forEach((group) => {
      frag.appendChild(U.el("div", "ngroup", group.g));
      group.items.forEach((it) => {
        const b = U.el("button", "navi" + (it.k === view ? " on" : ""),
          '<span class="ic" style="width:16px;text-align:center;opacity:.9">' + it.ic + "</span><span class=\"tx\">" + it.t + "</span>" +
          (it.k === "alerts" && hot ? '<span class="n hot">' + hot + "</span>" :
            it.k === "people" && root.DATA && root.DATA.people ? '<span class="n">' + root.DATA.people.length + "</span>" : ""));
        b.onclick = () => { if (onPick) onPick(); location.hash = "#/" + it.k; };
        frag.appendChild(b);
      });
    });
    return frag;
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
    el.appendChild(navButtons(view));
    el.appendChild(U.el("div", "foot", footInfo() + '<div class="fr">规则 40 条 · 手册 ' +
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
    mnavEl.appendChild(navButtons(view, closeMNav));
    const manual = (root.SZRules && root.SZRules.meta && root.SZRules.meta.manual) || "R08-28";
    mnavEl.appendChild(U.el("div", "foot", footInfo() + '<div class="fr">规则 40 条 · 手册 ' +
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

  /* ---------------- 数据页 ---------------- */
  function dataPage(main) {
    const D = root.DATA;
    const src = srcInfo();
    const rep = reportInfo();
    const wrap = U.el("div", "grid");
    wrap.style.gap = "14px";

    /* 数据源 */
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
    const srcHow = srcKind === "xlsx" ? "本机导入"
      : srcKind === "cloud" ? "云端快照 · WPS 多维表格"
        : "由整份工作簿生成";
    const updRaw = (D.meta && D.meta.updatedAt) || "";
    const updBy = String((D.meta && D.meta.updatedBy) || "").trim();
    const shownBy = updBy && updBy !== "未记录" && updBy !== "脚本" ? updBy : "";
    const updLine = "最后修改时间：" + (updRaw ? fmtAt(updRaw) : "—") +
      (shownBy ? " · 修改人：" + shownBy : "");
    info.innerHTML =
      '<div class="li"><div class="dot"></div><div><div class="tt">' +
      U.esc(D.people && D.people.length ? srcName() : "未导入") + "</div>" +
      '<div class="dd">来源：' + U.esc(srcHow) + " · 获取时间：" + U.esc(srcAt) + "</div></div><div></div></div>" +
      '<div class="li"><div class="dot"></div><div><div class="tt">' + (D.people || []).length + " 人 · " + (D.meta && D.meta.updatedCount || 0) + " 条近期变更</div>" +
      '<div class="dd">' + U.esc(updLine) + "</div></div><div></div></div>";
    info.appendChild(dataActions());
    wrap.appendChild(U.card({
      title: "当前数据",
      hint: srcKind === "cloud" ? "云端快照在本机解析；原始文件不上传" : "全部在本机解析，不上传",
      body: info
    }));

    /* 导入 */
    const imp = U.el("div");
    const dz = U.el("div");
    dz.style.cssText = "border:1.5px dashed var(--navy-100);border-radius:14px;background:var(--navy-50);padding:26px 18px;text-align:center;cursor:pointer";
    dz.innerHTML = '<div style="font-weight:700;font-size:15px;margin-bottom:4px">把整份台账工作簿拖到这里</div>' +
      '<div style="color:var(--muted);font-size:12.5px">.xlsx · 48 张表一次导入，自动校验表名、列名、日期与人员关联</div>' +
      '<div id="impState" style="margin-top:10px;font-size:12.5px;color:var(--muted);min-height:18px"></div>';
    const file = U.el("input");
    file.type = "file";
    file.id = "cfgFile";
    file.accept = ".xlsx";
    file.style.cssText = "position:absolute;left:-9999px;width:1px;height:1px;opacity:0";
    dz.onclick = () => file.click();
    dz.ondragover = (e) => { e.preventDefault(); dz.style.borderColor = "var(--navy-500)"; };
    dz.ondragleave = () => { dz.style.borderColor = "var(--navy-100)"; };
    dz.ondrop = (e) => { e.preventDefault(); dz.style.borderColor = "var(--navy-100)"; if (e.dataTransfer.files[0]) doImport(e.dataTransfer.files[0]); };
    file.onchange = () => { if (file.files[0]) doImport(file.files[0]); };
    imp.appendChild(dz);
    imp.appendChild(file);
    wrap.appendChild(U.card({ title: "整份工作簿导入", hint: "替换当前数据", body: imp }));

    /* 报告 */
    const rb = U.el("div");
    if (!rep) {
      rb.appendChild(U.el("div", "empty", "还没有在本机导入过。导入后这里会列出 48 张表的读取结果与数据问题。"));
    } else {
      const s = rep.stats || {};
      const rowsOut = s.rowsOut || s.rows || 0;
      const chips = U.el("div");
      chips.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px";
      chips.innerHTML = '<span class="tag navy">' + (s.sheetsIn || 0) + " 张表</span>" +
        '<span class="tag green">' + (s.people || 0) + " 人</span>" +
        '<span class="tag navy">' + rowsOut + " 行</span>" +
        '<span class="tag amber">' + (s.issues || 0) + " 条数据问题</span>";
      rb.appendChild(chips);
      if (rep.byCode) {
        const c2 = U.el("div");
        c2.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
        Object.keys(rep.byCode).forEach((k) => {
          if (!rep.byCode[k]) return;
          c2.appendChild(U.el("span", "tag gray", rep.codeLabel && rep.codeLabel[k] ? rep.codeLabel[k] : k) + "");
          c2.lastChild.innerHTML = (rep.codeLabel && rep.codeLabel[k] ? rep.codeLabel[k] : k) + " " + rep.byCode[k];
        });
        rb.appendChild(c2);
      }
      rb.appendChild(U.el("div", "dd", "文件：" + (rep.file || "—") + " · " + (rep.at || "")));
    }
    wrap.appendChild(U.card({ title: "导入报告", hint: "上次导入的校验结果", body: rb }));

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

  async function doImport(f) {
    return runImport(f, function (m, err) {
      const st = document.getElementById("impState");
      if (st) { st.textContent = m; st.style.color = err ? "var(--red)" : "var(--muted)"; }
    });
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

  /* ---------------- 占位页（P5） ---------------- */
  function placeholder(main, key) {
    const D = root.DATA;
    const p = P5[key];
    const c = U.el("div", "card");
    const b = U.el("div", "ph");
    b.innerHTML = '<div class="ic">◷</div><h3>' + U.esc(p[0]) + '</h3><p>' + U.esc(p[1]) + '</p>' +
      '<p style="margin-top:10px"><span class="tag navy">当前：' + U.esc(p[2](D)) + "</span></p>" +
      '<p style="margin-top:6px;color:var(--muted)">该页按 P5 计划建设，数据与规则已就绪。</p>';
    c.appendChild(b);
    main.appendChild(c);
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    if (!root.DATA || !root.DATA.people) return; // 交给 boot.js 的引导页
    const full = (location.hash || "#/overview").replace(/^#\/?/, "");
    const key = full.split("?")[0] || "overview";
    const pm = key.match(/^person\/(.+)$/);
    const isPerson = !!pm;
    if (!isPerson) root.__backHash = location.hash || "#/overview";
    const app = document.getElementById("app");
    app.innerHTML = "";
    const sideEl = side(isPerson ? "person" : key);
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
      return;
    }

    const C = (k) => ({ render: (w) => root.SZChannel.render(w, { D: root.DATA, alerts: state.alerts }, k) });
    const view = {
      overview: root.SZCockpit, alerts: root.SZAlerts,
      people: root.SZRoster, quals: root.SZMatrix, team: root.SZTeam, health: root.SZHealth,
      fo: C("fo"), cap: C("cap"), ins: C("ins"),
      upg: { render: (w) => root.SZPromotion.renderUpg(w, { D: root.DATA, alerts: state.alerts }) },
      seat: { render: (w) => root.SZPromotion.renderSeat(w, { D: root.DATA, alerts: state.alerts }) }
    }[key];
    if (key === "data") dataPage(wrap);
    else if (view) view.render(wrap, { D: root.DATA, alerts: state.alerts });
    else if (P5[key]) placeholder(wrap, key);
    else { location.hash = "#/overview"; return; }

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

  function start() {
    if (!hasData()) { skeleton(); needDataGate(); return; }
    root.DATA.__alerts = root.SZRules ? root.SZRules.evaluate(root.DATA) : (root.DATA.alertsAll || []);
    state.alerts = root.DATA.__alerts;
    if (root.DATA.__alerts.length && root.DATA.__alerts[0].ruleId) {
      // 用规则层结果替换引擎内置预警（引擎的 alertsAll 保留但不再展示）
      root.DATA.alertsAll = root.DATA.__alerts;
    }
    const app = document.createElement("div");
    app.className = "app";
    app.id = "app";
    document.body.innerHTML = "";
    document.body.appendChild(app);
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






