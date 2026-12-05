/* 人员身份解析：把自由文本里的“姓名 / 工号 / 姓名+工号 / 多姓名串”落到主档人员。
   纯函数，浏览器（window.SZIdentity）与 Node（module.exports）共用。 */
(function (root) {
"use strict";

const ID_RE = /(\d{5,8})/;
const CN_NAME = /^[\u4e00-\u9fa5·]{2,6}$/;
const SPLIT_RE = /[、，,;；/|\\\n\r\t]+/;

function norm(s) {
  return String(s == null ? "" : s).replace(/\s+/g, "").replace(/[（(][^）)]*[）)]/g, "");
}
function digits(s) {
  const m = String(s == null ? "" : s).match(ID_RE);
  return m ? m[1] : "";
}
function isName(s) { return CN_NAME.test(String(s || "")); }

function build(people) {
  const byId = new Map();
  const byName = new Map();
  const names = [];
  (people || []).forEach(function (p) {
    if (!p) return;
    if (p.id) byId.set(String(p.id), p);
    const n = norm(p.name);
    if (!n) return;
    if (!byName.has(n)) { byName.set(n, []); names.push(n); }
    byName.get(n).push(p);
  });
  names.sort(function (a, b) { return b.length - a.length || a.localeCompare(b, "zh"); });

  function peopleForName(n) { return byName.get(norm(n)) || []; }

  function hit(p, method, confidence, ambiguous) {
    return { person: p, method: method, confidence: confidence, ambiguous: !!ambiguous };
  }

  // 单个 token：纯工号 / 姓名+工号 / 姓名（工号）/ 纯姓名 / 文本中包含姓名
  function resolveToken(token) {
    let s = norm(token);
    if (!s) return [];
    // 去掉常见前缀
    s = s.replace(/^(机组|人员|对象|被检查人|检查人|参与人)[:：]?/, "");

    const id = digits(s);
    if (id && byId.has(id)) {
      const p = byId.get(id);
      const namePart = s.replace(ID_RE, "").replace(/[()（）]/g, "");
      if (!namePart || norm(namePart) === norm(p.name)) return [hit(p, "id", "high", false)];
      // 工号可靠，但姓名不一致时标记低置信
      return [hit(p, "id", "low", true)];
    }
    if (/^\d{5,8}$/.test(s)) return [];

    const m = s.match(/^([\u4e00-\u9fa5·]{2,6})[（(]?(\d{5,8})[）)]?$/);
    if (m) {
      const list = peopleForName(m[1]);
      if (list.length === 1) return [hit(list[0], "name+id", "high", false)];
      if (list.length > 1) {
        const exact = list.filter(function (p) { return String(p.id) === m[2]; });
        if (exact.length === 1) return [hit(exact[0], "name+id", "high", false)];
        return list.map(function (p) { return hit(p, "name+id", "low", true); });
      }
      if (byId.has(m[2])) return [hit(byId.get(m[2]), "name+id", "low", true)];
      return [];
    }

    const list = peopleForName(s);
    if (list.length === 1) return [hit(list[0], "name", "high", false)];
    if (list.length > 1) {
      return list.map(function (p) { return hit(p, "name", "low", true); });
    }
    return scan(s);
  }

  // 在长文本中扫描姓名；最长优先，字符区间不重叠，避免“王明”命中“王小明”
  function scan(text) {
    const s = norm(text);
    if (!s) return [];
    const claimed = new Uint8Array(s.length);
    const out = [];
    for (let i = 0; i < names.length; i++) {
      const n = names[i];
      if (n.length < 2) continue;
      let from = 0;
      while (from <= s.length - n.length) {
        const at = s.indexOf(n, from);
        if (at < 0) break;
        let free = true;
        for (let j = at; j < at + n.length; j++) if (claimed[j]) { free = false; break; }
        if (free) {
          for (let j = at; j < at + n.length; j++) claimed[j] = 1;
          const list = byName.get(n) || [];
          if (list.length === 1) out.push(hit(list[0], "text", "low", false));
          else list.forEach(function (p) { out.push(hit(p, "text", "low", true)); });
        }
        from = at + n.length;
      }
    }
    return out;
  }

  function dedupe(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach(function (x) {
      const key = x && x.person ? String(x.person.id || x.person.name) : "";
      if (!key || seen.has(key)) return;
      seen.add(key); out.push(x);
    });
    return out;
  }

  function resolveText(text) {
    const raw = String(text == null ? "" : text).trim();
    if (!raw) return [];
    const parts = raw.split(SPLIT_RE).filter(Boolean);
    let out = [];
    parts.forEach(function (part) { out = out.concat(resolveToken(part)); });
    if (!out.length) out = scan(raw);
    return dedupe(out);
  }

  function resolveRow(row, cols) {
    let out = [];
    (cols || []).forEach(function (c) {
      if (!c || row == null) return;
      out = out.concat(resolveText(row[c]));
    });
    return dedupe(out);
  }

  return {
    byId: byId, byName: byName, names: names,
    resolveToken: resolveToken, resolveText: resolveText, resolveRow: resolveRow, scan: scan
  };
}

const api = { build: build, norm: norm, digits: digits, isName: isName };
root.SZIdentity = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
