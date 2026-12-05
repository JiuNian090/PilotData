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

  var API = { trainingOf: trainingOf, list: list, clean: clean };
  root.SZTrainingUtil = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
