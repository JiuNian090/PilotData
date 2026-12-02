/* 原始工作表抽取：只挑"队伍与事务"用得到的几张表，压成紧凑结构随 DATA 一起存。
   目的：页面不再回头读 xlsx，也不必把 48 张表整份塞进 localStorage。 */
(function (root) {
  "use strict";
  const WHITE = [
    ["重点人员管控", 9],
    ["检查计划", 8],
    ["谈心谈话记录", 8],
    ["学习记录", 6],
    ["健康信息收集_月度", 8],
    ["分部工作任务", 8],
    ["分部整改帮扶记录", 8],
    ["事件复盘", 8]
  ];
  const MAX_ROWS = 120;

  function cell(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "object") return v.text || v.value || "";
    return String(v);
  }

  function pick(tables) {
    const out = {};
    if (!tables) return out;
    WHITE.forEach(function (spec) {
      const name = spec[0], cap = spec[1];
      const rows = tables[name];
      if (!rows || rows.length < 2) return;
      const head = (rows[0] || []).map(function (h) { return cell(h).replace(/\s+/g, " ").trim(); });
      const idx = [];
      head.forEach(function (h, i) { if (h && idx.length < cap) idx.push(i); });
      if (!idx.length) return;
      const body = [];
      for (let r = 1; r < rows.length && body.length < MAX_ROWS; r++) {
        const row = rows[r] || [];
        const cells = idx.map(function (i) { return cell(row[i]); });
        if (!cells.join("").trim()) continue;
        body.push(cells);
      }
      if (!body.length) return;
      out[name] = { cols: idx.map(function (i) { return head[i]; }), rows: body };
    });
    return out;
  }

  root.SZRaw = { pick: pick, WHITE: WHITE };
  if (typeof module !== "undefined" && module.exports) module.exports = root.SZRaw;
})(typeof globalThis !== "undefined" ? globalThis : this);
