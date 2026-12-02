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
  let mask = null, drw = null;
  function ensureDrawer() {
    if (drw) return;
    mask = el("div", "mask");
    mask.onclick = closeDrawer;
    drw = el("aside", "drawer");
    drw.innerHTML = '<header><div><h3 id="dwTitle">—</h3><div class="dd" id="dwSub" style="font-size:12px;color:var(--muted)"></div></div>' +
      '<button class="x" id="dwX" aria-label="关闭">×</button></header><div class="body" id="dwBody"></div>';
    document.body.appendChild(mask);
    document.body.appendChild(drw);
    $("#dwX").onclick = closeDrawer;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
  }
  function openDrawer(o) {
    ensureDrawer();
    $("#dwTitle").textContent = o.title || "—";
    $("#dwSub").innerHTML = o.sub || "";
    const b = $("#dwBody");
    b.innerHTML = "";
    (o.sections || []).forEach((s) => {
      const n = el("div", "sec");
      n.appendChild(el("h4", null, esc(s.h)));
      if (s.quote) {
        const q = el("div", "quote");
        q.appendChild(document.createTextNode(s.quote));
        if (s.page) q.appendChild(el("span", "pg", "《飞行技术管理手册》R08-28 · 第 " + esc(s.page) + " 页"));
        n.appendChild(q);
      } else if (s.html) {
        n.appendChild(el("p", null, s.html));
      } else {
        n.appendChild(el("p", null, esc(s.text || "")));
      }
      b.appendChild(n);
    });
    mask.classList.add("on");
    drw.classList.add("on");
  }
  function closeDrawer() {
    if (!drw) return;
    drw.classList.remove("on");
    mask.classList.remove("on");
  }

  /* 预警 → 抽屉（条款原文从 SZClauseText 取） */
  function trimQuote(t) {
    const s = String(t || "");
    return s.length > 760 ? s.slice(0, 760) + "……（完整原文见手册对应页）" : s;
  }
  function alertDrawer(a) {
    const ct = (root.SZClauseText || {})[a.clause] || null;
    const secs = [
      { h: "事实", text: a.evidence || "—" },
      { h: "为什么算这一条", html: "规则 <code>" + esc(a.ruleId) + "</code> · " + esc(KIND[a.kind] || a.kind) +
        (a.confidence === "doubt" ? ' · <span class="tag doubt">口径待确认</span>' : "") },
      ct ? { h: "手册依据（" + a.clause + "）", quote: trimQuote(ct.t), page: ct.p }
         : { h: "手册依据（" + a.clause + "）", text: "条款库未收录该条正文，请查手册原文。" },
      { h: "下一步", text: a.action || "—" }
    ];
    if (a.needs) secs.push({ h: "这条规则用到的字段", text: "涉及：" + a.needs + "。字段缺失时这一条会沉默，不会误报。" });
    openDrawer({
      title: a.who + " · " + (a.topic || a.name),
      sub: esc(a.grade || "") + (a.unit ? " · " + esc(a.unit) + " 班组" : "") + " " + levelTag(a.level),
      sections: secs
    });
  }

  root.SZUI = {
    el, $, $$, esc, LEVEL, KIND, daysText, kpi, card,
    levelTag, clauseTag, doubtTag, openDrawer, closeDrawer, alertDrawer
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
