/* 条款正文工具：只给“这一条”的原文节选，不把整节/下一条混进来。
   浏览器：window.SZClauseUtil；Node：module.exports。 */
(function (root) {
  "use strict";

  /* 手册条款库未收录、但有明确出处的依据。这里只写“来源”，不伪造原文。 */
  var EXTERNAL = {
    "CCAR-61部·语言能力": "CCAR-61 部驾驶员语言能力等级要求（外部规章，非本手册条款）",
    "训练大纲·危险品": "《飞行人员训练大纲》危险品训练要求（非本手册条款）",
    "训练大纲·安保": "《飞行人员训练大纲》安保培训要求（非本手册条款）",
    "训练大纲·CRM": "《飞行人员训练大纲》CRM 训练要求（非本手册条款）",
    "训练大纲·PBN": "《飞行人员训练大纲》PBN 训练要求（非本手册条款）",
    "公司换季要求": "公司换季学习要求（非本手册条款）",
    "证件管理": "公司证件管理要求（非本手册条款）",
    "机型": "南航智行机型资格（系统数据，非条款）",
    "2.3.1": "公司审班规则 2.3.1“180 天未执行航线任务机长提示”（非本手册条款）",
    "公司副驾驶分控线": "公司副驾驶分控线/《飞行人员训练大纲》（非本手册条款）",
    "训练大纲·副驾驶晋级": "《飞行人员训练大纲》副驾驶晋级要求（非本手册条款）",
    "数据质量要求": "数据完整性校验（系统规则，非手册条款）",
    "公司整改管理": "分部整改帮扶管理要求（非本手册条款）",
    "公司重点人员管控": "公司重点人员管控要求（非本手册条款）",
    "公司检查计划管理": "分部检查计划管理要求（非本手册条款）"
  };

  function clean(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  }
  function esc(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function stripNo(clause, text) {
    var re = new RegExp("^\\s*" + esc(clause) + "\\s*");
    return clean(text).replace(re, "");
  }
  /* 截到下一条款号之前：只认“句号/分号 + 条款号 + 文字”的边界，避免把正文里的引用当边界。 */
  function cutNext(text) {
    var m = String(text).match(/[。；;]\s*\d{1,2}(?:\.\d{1,2}){1,4}\s*[\u4e00-\u9fa5A-Za-z]/);
    return m ? String(text).slice(0, m.index + 1) : String(text);
  }
  function grams(s) {
    var t = String(s || "").replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "");
    var set = {};
    for (var i = 0; i < t.length - 1; i++) set[t.slice(i, i + 2)] = 1;
    return set;
  }
  function score(sentence, topicGrams) {
    var g = grams(sentence), n = 0;
    for (var k in topicGrams) if (g[k]) n++;
    /* 期限条款的关键在数字/周期；只按主题词会把“职责段”排到“24 个月”前面。 */
    if (/\d+\s*(个)?\s*(日历)?\s*(月|天|小时|年|次)/.test(sentence)) n += 3;
    if (/每\s*\d|不(得|能)超过|至少|不少于/.test(sentence)) n += 1;
    return n;
  }
  function sentences(text) {
    var arr = String(text).match(/[^。；;]+[。；;]?/g) || [];
    return arr.map(clean).filter(function (x) { return x.length > 1; });
  }

  function excerpt(clause, topic, max) {
    var C = root.SZClauseText || {};
    var c = C[clause];
    if (!c || !c.t) return null;
    var limit = max || 320;
    var body = cutNext(stripNo(clause, c.t));
    if (body.length <= limit) return body;

    var list = sentences(body);
    if (!list.length) return body.slice(0, limit) + "…（节选）";

    var tg = grams(topic || "");
    var best = 0, bestScore = -1;
    list.forEach(function (s, i) {
      var v = score(s, tg);
      if (v > bestScore) { bestScore = v; best = i; }
    });

    /* 取最相关的一句；若太短，再带上一句/下一句，仍不超过上限。 */
    var out = list[best];
    if (out.length < 90) {
      var prev = best > 0 ? list[best - 1] : "";
      var next = best < list.length - 1 ? list[best + 1] : "";
      if (prev && (prev + out).length <= limit) out = prev + out;
      else if (next && (out + next).length <= limit) out = out + next;
    }
    if (out.length > limit) out = out.slice(0, limit) + "…";
    return out + (out.length < body.length ? "…（节选）" : "");
  }

  function statusOf(clause) {
    var C = root.SZClauseText || {};
    if (C[clause] && C[clause].t) return { kind: "text", label: "手册条款" };
    if (EXTERNAL[clause]) return { kind: "external", label: EXTERNAL[clause] };
    return { kind: "missing", label: "条款库未收录" };
  }

  /* 只认《飞行技术管理手册》条款库：外部规章/训练大纲/公司口径不算“依据”。 */
  function keyOf(clause) {
    var C = root.SZClauseText || {};
    if (C[clause] && C[clause].t) return clause;
    var base = String(clause || "").replace(/[（(].*$/, "").trim();
    return C[base] && C[base].t ? base : null;
  }
  function manualOf(clause, topic) {
    var k = keyOf(clause);
    if (!k) return { kind: "none", clause: String(clause || "") };
    var c = root.SZClauseText[k];
    return { kind: "text", clause: k, text: excerpt(k, topic) || clean(c.t), page: c.p, title: c.s || "" };
  }

  var API = { excerpt: excerpt, statusOf: statusOf, manualOf: manualOf, keyOf: keyOf, EXTERNAL: EXTERNAL, clean: clean };
  root.SZClauseUtil = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
