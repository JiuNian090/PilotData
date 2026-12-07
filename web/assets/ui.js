/* 共享 UI 小件：元素工厂、级别语义、抽屉、标签。
   只做呈现，不含任何阈値与判定。 */
(function (root) {
  "use strict";

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [].slice.call((r || document).querySelectorAll(s));

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  const LEVEL = {
    red: { t: "红", d: "逾期或 30 天内", cls: "red" },
    amber: { t: "橙", d: "31–60 天", cls: "amber" },
    yellow: { t: "黄", d: "61–90 天", cls: "yellow" },
    gray: { t: "灰", d: "数据缺口", cls: "gray" },
    green: { t: "绿", d: "正常", cls: "green" }
  };
  const KIND = {
    training: "训练进阶", qual: "资质有效期", check: "检查考核",
    risk: "风险管控", quality: "数据质量"
  };

  function daysText(d) {
    if (d === null || d === undefined) return "";
    return d < 0 ? "逾期 " + (-d) + " 天" : "剩 " + d + " 天";
  }

  /* ---------- 筛选状态 ↔ URL（#/people?unit=三组&sort=name） ----------
     名册、矩阵、预警中心共用一套：值 "all"/空/false 不写进地址，
     刷新、复制链接、前进后退都能复原同一屏。 */
  function qs() {
    const h = location.hash || "";
    const i = h.indexOf("?");
    const o = {};
    if (i < 0) return o;
    h.slice(i + 1).split("&").forEach(function (kv) {
      if (!kv) return;
      const eq = kv.indexOf("=");
      const k = eq < 0 ? kv : kv.slice(0, eq);
      const v = eq < 0 ? "" : kv.slice(eq + 1);
      try { o[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); }
      catch (e) { o[k] = v.replace(/\+/g, " "); }
    });
    return o;
  }
  function hashFor(view, obj) {
    const parts = [];
    Object.keys(obj || {}).forEach(function (k) {
      const v = obj[k];
      if (v === undefined || v === null || v === "" || v === "all" || v === false) return;
      parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v === true ? "1" : v));
    });
    return "#/" + view + (parts.length ? "?" + parts.join("&") : "");
  }
  function syncHash(h) {
    if (location.hash === h) return;
    try { history.replaceState(null, "", h); }
    catch (e) { location.hash = h; }
  }
  function on(v) { return v === "1" || v === "true" || v === 1 || v === true; }

  function kpi(o) {
    const n = el("div", "kpi" + (o.level ? " " + o.level : ""));
    n.innerHTML = '<div class="lb">' + esc(o.label) + "</div>" +
      '<div class="vv">' + esc(o.value) + "</div>" +
      (o.sub ? '<div class="sb">' + esc(o.sub) + "</div>" : "");
    if (o.onClick) { n.style.cursor = "pointer"; n.onclick = o.onClick; }
    return n;
  }

  function card(o) {
    const n = el("section", "card");
    const h = el("header");
    h.appendChild(el("h3", null, esc(o.title)));
    if (o.hint) h.appendChild(el("span", "hint", esc(o.hint)));
    h.appendChild(el("span", "sp"));
    (o.actions || []).forEach((a) => h.appendChild(a));
    n.appendChild(h);
    const b = el("div", o.bodyClass || "body");
    if (o.body) b.appendChild(o.body);
    n.appendChild(b);
    return n;
  }

  function levelTag(lv) {
    const m = LEVEL[lv] || LEVEL.gray;
    return '<span class="tag ' + m.cls + '">' + esc(m.t) + " · " + esc(m.d) + "</span>";
  }
  function clauseTag(c) {
    if (!c) return "";
    return '<span class="tag navy code">' + esc(c) + "</span>";
  }
  function doubtTag() { return '<span class="tag doubt">待确认</span>'; }

  /* ---------- 抽屉 ---------- */
  let mask = null, drw = null, lockY = 0;

  function blockWheel(e) {
    if (e.target && e.target.closest && e.target.closest(".drawer")) return;
    if (e.cancelable) e.preventDefault();
  }
  function blockTouch(e) {
    if (e.target && e.target.closest && e.target.closest(".drawer")) return;
    if (e.cancelable) e.preventDefault();
  }
  /* 只锁滚动，不动 body 定位：body 一旦 fixed，内部 sticky 的侧栏与顶栏会跟着上移、露出白底 */
  function lockScroll() {
    if (document.body.classList.contains("drawer-open")) return;
    lockY = window.scrollY || document.documentElement.scrollTop || 0;
    document.body.classList.add("drawer-open");
    document.documentElement.classList.add("drawer-open");
    document.addEventListener("wheel", blockWheel, { passive: false });
    document.addEventListener("touchmove", blockTouch, { passive: false });
  }
  function unlockScroll() {
    if (!document.body.classList.contains("drawer-open")) return;
    document.body.classList.remove("drawer-open");
    document.documentElement.classList.remove("drawer-open");
    document.removeEventListener("wheel", blockWheel);
    document.removeEventListener("touchmove", blockTouch);
    const now = window.scrollY || document.documentElement.scrollTop || 0;
    if (now !== lockY) window.scrollTo(0, lockY);
  }
  function ensureDrawer() {
    if (drw) return;
    mask = el("div", "mask");
    mask.onclick = function () { closeDrawer(); };
    drw = el("aside", "drawer");
    drw.setAttribute("role", "dialog");
    drw.setAttribute("aria-modal", "true");
    drw.setAttribute("aria-labelledby", "dwTitle");
    drw.tabIndex = -1;
    drw.innerHTML = '<header><button class="bk" id="dwBack" aria-label="返回上一级" style="display:none">‹</button><div style="flex:1;min-width:0"><h3 id="dwTitle">—</h3><div class="dd" id="dwSub" style="font-size:12px;color:var(--muted)"></div></div>' +
      '<button class="x" id="dwX" aria-label="关闭">×</button></header><div class="body" id="dwBody"></div>';
    document.body.appendChild(mask);
    document.body.appendChild(drw);
    $("#dwX").onclick = function () { closeDrawer(); };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drw.classList.contains("on")) closeDrawer();
    });
    drw.addEventListener("keydown", function (e) {
      if (e.key !== "Tab" || !drw.classList.contains("on")) return;
      const f = [].slice.call(drw.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
        .filter(function (n) { return n.offsetParent !== null; });
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }
  let histDepth = 0;      // 抽屉压入的历史层数，让手机返回手势先退抽屉
  let closingAll = false;
  let lastFocus = null;
  const viewStack = [];   // 上一级抽屉的 DOM 快照（节点保留原事件），返回时原样恢复

  function snapshotView() {
    const b = $("#dwBody");
    return { title: $("#dwTitle").textContent, sub: $("#dwSub").innerHTML, nodes: [].slice.call(b.childNodes), scroll: b.scrollTop };
  }
  function updateBack() {
    const bk = $("#dwBack");
    if (!bk) return;
    if (viewStack.length) {
      bk.style.display = "";
      bk.onclick = function () { if (histDepth > 0) history.back(); else restoreView(); };
    } else {
      bk.style.display = "none";
      bk.onclick = null;
    }
  }
  function restoreView() {
    const s = viewStack.pop();
    if (!s) return false;
    $("#dwTitle").textContent = s.title;
    $("#dwSub").innerHTML = s.sub;
    const b = $("#dwBody");
    b.innerHTML = "";
    s.nodes.forEach(function (n) { b.appendChild(n); });
    b.scrollTop = s.scroll || 0;
    updateBack();
    return true;
  }
  function openDrawer(o, isBack) {
    ensureDrawer();
    if (!drw.classList.contains("on")) lastFocus = document.activeElement;
    if (!isBack && drw.classList.contains("on")) viewStack.push(snapshotView());
    if (!isBack) {
      try { history.pushState({ __drawer: 1 }, ""); histDepth++; } catch (e) { /* 老内核忽略 */ }
    }
    $("#dwTitle").textContent = o.title || "—";
    $("#dwSub").innerHTML = o.sub || "";
    const b = $("#dwBody");
    b.innerHTML = "";
    (o.sections || []).forEach((s) => {
      const n = el("div", "sec" + (s.tone ? " t-" + s.tone : ""));
      n.appendChild(el("h4", null, esc(s.h)));
      if (s.quote) {
        const q = el("div", "quote");
        q.appendChild(document.createTextNode(s.quote));
        if (s.page) q.appendChild(el("span", "pg", (s.src || "《飞行技术管理手册》R08-28") + " · 第 " + esc(s.page) + " 页"));
        n.appendChild(q);
      } else if (s.html) {
        n.appendChild(el("div", "secbody", s.html));
      } else {
        n.appendChild(el("p", null, esc(s.text || "")));
      }
      b.appendChild(n);
    });
    b.scrollTop = 0;
    mask.classList.add("on");
    drw.classList.add("on");
    if (typeof o.onRender === "function") o.onRender(b);
    updateBack();
    lockScroll();
    const x = $("#dwX");
    if (x && !isBack) setTimeout(function () { try { x.focus({ preventScroll: true }); } catch (e) { x.focus(); } }, 0);
  }
  function closeDrawer(fromHistory) {
    if (!drw) return;
    if (!fromHistory && histDepth > 0) { closingAll = true; history.go(-histDepth); return; }
    closingAll = false; histDepth = 0;
    viewStack.length = 0;
    drw.classList.remove("on");
    mask.classList.remove("on");
    unlockScroll();
    const back = (lastFocus && lastFocus !== document.body && lastFocus.isConnected && !drw.contains(lastFocus)) ? lastFocus : document.getElementById("main");
    if (back && typeof back.focus === "function") {
      try { back.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocus = null;
  }
  /* 手机返回手势/返回键：有上一级抽屉就先退一级，否则关闭抽屉 */
  window.addEventListener("popstate", function () {
    if (closingAll) { closingAll = false; closeDrawer(true); return; }
    if (!document.body.classList.contains("drawer-open")) { histDepth = 0; return; }
    histDepth = Math.max(0, histDepth - 1);
    if (!restoreView()) closeDrawer(true);
  });
  /* 硬性项行：左侧状态圆点 + 名称/要求 + 右侧现值，抽屉里统一用它 */
  function itemRow(i) {
    const st = i.met === true ? "ok" : i.met === false ? "bad" : "unk";
    const icon = st === "ok" ? "✓" : st === "bad" ? "!" : "?";
    const title = st === "ok" ? "已达到" : st === "bad" ? "未达到" : "数据未知";
    const cur = (i.cur === null || i.cur === undefined || i.cur === "") ? "—" : esc(String(i.cur));
    const need = (i.need === null || i.need === undefined || i.need === "") ? "" : esc(String(i.need)) + (i.unit ? " " + esc(i.unit) : "");
    return '<div class="itrow st-' + st + '" title="' + title + '">' +
      '<span class="itc">' + icon + "</span>" +
      '<div class="itn"><b>' + esc(i.name) + "</b>" +
        (i.note ? '<span class="itneed">' + esc(i.note) + "</span>" : "") +
      "</div>" +
      '<div class="itv">' + cur + (need ? "<i> / " + need + "</i>" : "") + "</div></div>";
  }

  /* 预警 → 抽屉：依据只来自《飞行技术管理手册》，外部规章/训练大纲/公司口径不冒充依据。 */
  function alertDrawer(a) {
    const CU = root.SZClauseUtil || {};
    const m = CU.manualOf ? CU.manualOf(a.clause, a.topic || a.name) : { kind: "none" };
    const TU = root.SZTrainingUtil || {};
    const tr = a.train && TU.trainingOf ? TU.trainingOf(a.train) : { kind: "none" };
    let cite;
    if (m.kind === "text") cite = { h: "手册依据（" + m.clause + "）", quote: m.text, page: m.page };
    else cite = { h: "手册依据", text: "本手册未规定该条依据。" };
    const secs = [
      { h: "事实", text: a.evidence || "—" },
      { h: "判定依据", html: "规则 <code>" + esc(a.ruleId) + "</code> · " + esc(KIND[a.kind] || a.kind) +
        (a.confidence === "doubt" ? ' · <span class="tag doubt">口径待确认</span>' : "") },
      cite
    ];
    /* 训练大纲只作“参考”，不能冒充《飞行技术管理手册》的依据。 */
    if (tr.kind === "text") {
      secs.push({ h: "训练大纲参考（" + tr.key + "）", quote: tr.text, page: tr.page,
        src: "《A320 系列机型飞行人员训练大纲》CSN-FLT-01-02" });
    }
    secs.push({ h: "下一步", text: a.action || "—" });
    if (a.needs) secs.push({ h: "所需字段", text: "涉及：" + a.needs + "。字段缺失时无法判定。" });
    openDrawer({
      title: a.who + " · " + (a.topic || a.name),
      sub: esc(a.grade || "") + (a.unit ? " · " + esc(a.unit) + " 班组" : "") + " " + levelTag(a.level),
      sections: secs
    });
  }

  /* 窄屏（≤900px 或竖屏）：把 .tblwrap 里的表格转成卡片；宽屏则还原。
     行上的 onclick 是属性赋值，直接搬到卡片上即可保留点击行为。
     P6 起按“宽度或竖屏”判断，手机横屏也是卡片流（原来是纯 orientation）。 */
  const MQ_NARROW = root.matchMedia ? root.matchMedia("(max-width: 900px), (orientation: portrait)") : null;
  function isNarrow() { return MQ_NARROW ? MQ_NARROW.matches : (root.innerWidth <= 900 || root.innerHeight >= root.innerWidth); }

  /* 竖屏卡片的一行放两格。值太长或本身是进度条/多人链接时占满整行，
     否则两列并排；值不截断，靠换行把内容排完。 */
  function mcrWide(label, td, txt) {
    if (td.querySelector(".ppl,.bar,.tprog,.readyp,.ftime,.fp,.fcat,.fclamp")) return true;
    const units = function (s) { return String(s || "").replace(/[^\x00-\xff]/g, "xx").length; };
    return units(label) > 11 || units(txt) > 14;
  }

  function adaptTables(scope) {
    const host = scope || document;
    const narrow = isNarrow();
    host.querySelectorAll(".tblwrap").forEach(function (w) {
      const tbl = w.querySelector("table.tbl");
      if (!tbl) return;
      /* 资质矩阵 13 列，转成卡片每张要 13 行，不如保留表格横向滑；
         名册/团队/健康这类 5~10 列的表才转卡片。 */
      if (tbl.classList.contains("matrix2")) { w.classList.remove("tblhide"); return; }
      const old = w.nextElementSibling;
      const had = old && old.classList && old.classList.contains("mcards");
      if (had) old.remove();
      if (!narrow) {
        w.classList.remove("tblhide");
        return;
      }
      const heads = Array.prototype.map.call(tbl.querySelectorAll("thead th"), function (th) {
        return (th.textContent || "").trim();
      });
      const rows = Array.prototype.filter.call(tbl.querySelectorAll("tbody tr"), function (tr) {
        return !tr.querySelector(".empty");
      });
      if (!rows.length) {
        /* 空结果也走卡片流：表格在手机上要横向滚，空态没必要留一条长表 */
        const empty = tbl.querySelector("tbody .empty");
        const box = el("div", "mcards");
        box.appendChild(el("div", "empty", empty ? empty.textContent : "没有数据"));
        w.parentNode.insertBefore(box, w.nextSibling);
        w.classList.add("tblhide");
        return;
      }
      const box = el("div", "mcards");
      rows.forEach(function (tr) {
        const tds = Array.prototype.slice.call(tr.children);
        if (!tds.length) return;
        /* 竖屏卡片：标题列取“说清楚这条是什么”的那一列，而不是机械地取第一列 */
        let titleIdx = 0;
        ["姓名", "人员", "要求", "阶段", "类别", "事项", "标题"].some(function (kw) {
          const hit = heads.findIndex(function (h) { return h && h.indexOf(kw) >= 0; });
          if (hit >= 0) { titleIdx = hit; return true; }
          return false;
        });
        const c = el("div", "mcard");
        let html = '<div class="mct">' + tds[titleIdx].innerHTML + "</div>";
        const bits = [];
        tds.forEach(function (td, i) {
          if (i === titleIdx) return;
          const txt = (td.textContent || "").trim();
          if (!txt || txt === "—") return;
          const wide = mcrWide(heads[i] || "", td, txt);
          bits.push('<div class="mcr' + (wide ? " mcr-wide" : "") + '"><span class="mcl">' + esc(heads[i] || "") +
            '</span><span class="mcv">' + td.innerHTML + "</span></div>");
        });
        if (bits.length) html += '<div class="mcb">' + bits.join("") + "</div>";
        c.innerHTML = html;
        if (typeof tr.onclick === "function") {
          c.classList.add("clickable");
          c.onclick = tr.onclick;
        } else if (tr.hasAttribute("data-id")) {
          const id = tr.getAttribute("data-id");
          c.classList.add("clickable");
          c.onclick = function () { if (id) location.hash = "#/person/" + encodeURIComponent(id); };
        }
        box.appendChild(c);
      });
      w.parentNode.insertBefore(box, w.nextSibling);
      w.classList.add("tblhide");
    });
    markScroll(host);
  }

  /* 宽表在平板上会超出卡片：不拆卡片（矩阵/名册靠列对齐看），
     改成卡片内横向滑动 + 冻结第一列 + 一行提示，保证最右列可达。 */
  function markScroll(host) {
    host.querySelectorAll(".tblwrap").forEach(function (w) {
      const tbl = w.querySelector("table.tbl");
      if (!tbl) return;
      const hidden = w.classList.contains("tblhide");
      const over = !hidden && w.scrollWidth - w.clientWidth > 2;
      w.classList.toggle("scroll-x", over);
      let hint = w.nextElementSibling;
      const has = hint && hint.classList && hint.classList.contains("thint");
      if (over && !has) {
        const h = el("div", "thint", "左右滑动查看全部列");
        h.title = "向右滚动";
        h.onclick = function () {
          w.scrollBy({ left: Math.min(320, w.scrollWidth - w.clientWidth), behavior: "smooth" });
        };
        w.parentNode.insertBefore(h, w.nextSibling);
      } else if (!over && has) {
        hint.remove();
      }
      if (!w.__sc) {
        w.__sc = 1;
        w.addEventListener("scroll", function () {
          w.classList.toggle("scrolled", w.scrollLeft > 2);
        }, { passive: true });
      }
    });
  }

  /* 打印 / 导出 PDF：先收起抽屉，等布局稳定再交给浏览器打印对话框 */
  function printPage() {
    closeDrawer();
    document.body.classList.add("printing");
    setTimeout(function () {
      try { window.print(); } finally { setTimeout(function () { document.body.classList.remove("printing"); }, 600); }
    }, 60);
  }


  /* 通用确认弹窗：resolve 选中的 value，取消为 null */
  function ask(o) {
    return new Promise(function (resolve) {
      const m = el("div", "umask");
      const box = el("div", "umodal");
      const h = el("h3", null, esc(o.title || ""));
      box.appendChild(h);
      if (o.desc) {
        const d = el("p", "ud");
        d.innerHTML = o.desc;
        box.appendChild(d);
      }
      const acts = el("div", "uacts");
      let done = false;
      const finish = function (v) { if (done) return; done = true; m.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
      (o.options || []).forEach(function (op) {
        const b = el("button", "btn" + (op.kind ? " " + op.kind : ""), esc(op.label));
        b.onclick = function () { finish(op.value); };
        acts.appendChild(b);
      });
      const cancel = el("button", "btn ghost", o.cancel || "取消");
      cancel.onclick = function () { finish(null); };
      acts.appendChild(cancel);
      box.appendChild(acts);
      m.appendChild(box);
      m.onclick = function (e) { if (e.target === m) finish(null); };
      const onKey = function (e) { if (e.key === "Escape") finish(null); };
      document.addEventListener("keydown", onKey);
      document.body.appendChild(m);
      setTimeout(function () { const f = box.querySelector("button"); if (f) f.focus(); }, 20);
    });
  }


  /* 可达性：给运行期生成的控件补标签、键盘可达 */
  function a11y(scope) {
    const el = scope || document;
    el.querySelectorAll("input:not([aria-label])").forEach(function (i) {
      const ph = i.getAttribute("placeholder");
      if (ph) i.setAttribute("aria-label", ph.replace(/…$/, "").trim());
      if (!i.getAttribute("autocomplete")) i.setAttribute("autocomplete", "off");
      if (!i.getAttribute("name")) i.setAttribute("name", "q");
    });
    el.querySelectorAll("select:not([aria-label])").forEach(function (s) {
      s.setAttribute("aria-label", s.getAttribute("title") || s.getAttribute("name") || "筛选条件");
    });
    el.querySelectorAll(".card > header > h3").forEach(function (h) {
      h.setAttribute("role", "heading");
      h.setAttribute("aria-level", "2");
    });
    el.querySelectorAll("[onclick], .kpi, .li, .bar, .qc, .stg, .dircard, .lvrow, .cap, tr[data-id], .mcard.clickable").forEach(function (n) {
      if (typeof n.onclick !== "function" && !n.hasAttribute("onclick")) return;
      const tag = (n.tagName || "").toLowerCase();
      if (tag === "button" || tag === "a" || n.getAttribute("role") === "button") return;
      n.setAttribute("role", n.hasAttribute("data-id") ? "link" : "button");
      if (!n.hasAttribute("tabindex")) n.setAttribute("tabindex", "0");
      if (!n.__kb) {
        n.__kb = true;
        n.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); n.click(); }
        });
      }
    });
    el.querySelectorAll("tr").forEach(function (tr) {
      if (typeof tr.onclick !== "function" && !tr.hasAttribute("data-id")) return;
      if (tr.querySelector("button,a,input,select")) return;
      tr.setAttribute("role", tr.hasAttribute("data-id") ? "link" : "button");
      tr.tabIndex = 0;
      if (!tr.__kb) {
        tr.__kb = true;
        tr.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tr.click(); }
        });
      }
    });
    el.querySelectorAll("button:not([aria-label])").forEach(function (b) {
      const tx = (b.textContent || "").trim();
      if (!tx || tx === "×" || tx === "x") {
        b.setAttribute("aria-label", /(^|\s)x(\s|$)/.test(b.className) ? "关闭" : (b.className.indexOf("mnav-btn") >= 0 ? "打开导航" : "操作"));
      }
    });
  }

  root.SZUI = {
    a11y: a11y,
    el, $, $$, esc, LEVEL, KIND, daysText, kpi, card,
    levelTag, clauseTag, doubtTag, openDrawer, closeDrawer, alertDrawer, adaptTables, ask, itemRow,
    qs, hashFor, syncHash, on, isNarrow, printPage
  };
})(typeof globalThis !== "undefined" ? globalThis : this);






