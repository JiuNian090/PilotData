/* A320 训练大纲正文工具：按章节号取原文节选。
   训练大纲不是《飞行技术管理手册》的条款依据，页面必须分栏标注。
   浏览器：window.SZTrainingUtil；Node：module.exports。 */
(function (root) {
  "use strict";

  function clean(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  }

  function trainingOf(key, max) {
    var k = String(key || "").trim();
    var T = root.SZTrainingText || {};
    var c = T[k];
    if (!c || !c.t) return { kind: "none", key: k };
    var limit = max || 320;
    var text = clean(c.t);
    if (text.length > limit) text = text.slice(0, limit) + "…（节选）";
    return {
      kind: "text", key: k, text: text, page: c.p, title: c.s || "",
      src: c.src || "《A320 系列机型飞行人员训练大纲》CSN-FLT-01-02"
    };
  }

  function list() {
    var T = root.SZTrainingText || {};
    return Object.keys(T).map(function (k) {
      return { key: k, page: T[k].p, title: T[k].s || "", text: clean(T[k].t) };
    });
  }

  function kb() {
    return root.SZTrainingKB || null;
  }

  function chapters() {
    var b = kb();
    return b && b.chapters ? b.chapters : [];
  }

  function search(q, opt) {
    var b = kb();
    if (!b || !b.pages) return [];
    var words = clean(q).toLowerCase().split(/\s+/).filter(Boolean);
    var ch = opt && opt.ch ? String(opt.ch) : "";
    var limit = (opt && opt.limit) || 40;
    var rows = [];
    b.pages.forEach(function (p) {
      if (ch && String(p.ch) !== ch) return;
      if (!words.length) return;
      var hay = (p.ct + " " + p.text).toLowerCase();
      var hit = 0, pos = -1;
      words.forEach(function (w) {
        var i = hay.indexOf(w);
        if (i < 0) return;
        hit++;
        if (pos < 0) pos = i;
      });
      if (hit !== words.length) return;
      var titleHit = words.some(function (w) { return String(p.ct).toLowerCase().indexOf(w) >= 0; });
      rows.push({ page: p.p, ch: p.ch, chTitle: p.ct, text: p.text, score: hit * 10 + (titleHit ? 5 : 0) });
    });
    rows.sort(function (a, b2) { return b2.score - a.score || a.page - b.page; });
    return rows.slice(0, limit);
  }

  var API = { trainingOf: trainingOf, list: list, clean: clean, kb: kb, chapters: chapters, search: search };
  root.SZTrainingUtil = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
