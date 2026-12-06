/* 原始工作表抽取：只挑"人员管理 / 队伍与事务"用得到的几张表，压成紧凑结构随 DATA 一起存。
   目的：页面不再回头读 xlsx，也不必把 48 张表整份塞进 localStorage。
   规则：先剔掉表单元数据列（提交时间/答题时间/填写ID/数据源 等），再按原文顺序取列。 */
(function (root) {
  "use strict";
  const WHITE = [
    "重点人员管控",
    "检查计划",
    "谈心谈话记录",
    "学习记录",
    "健康信息收集_月度",
    "分部工作任务",
    "分部整改帮扶记录",
    "事件复盘"
  ];
  const MAX_ROWS = 120;
  const MAX_COLS = 14;
  /* 关键列优先保留：WPS 多维表格里后加的字段会排在表尾，若只按原顺序取前 14 列，
     「关注类别」这类后加列会被截掉（关注级别在中间不受影响，于是表现为“只有级别没有类别”）。 */
  const KEY_COL = /姓名|员工号|关注类别|关注级别|管控措施|符合情形|具体原因|进入时间|最早退出时间|退出时间|结论|状态|日期|时间/;
  // 表单/系统列：对业务无意义，不进 raw
  const DROP = /^(提交时间|答题时间.*|提交人|填写人|答题人|填写ID|填写人ID|数据源|来源链接|创建时间|更新时间|修改时间|记录ID|序号|ID)$/;

  function cell(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "object") return v.text || v.value || "";
    return String(v);
  }

  function pick(tables) {
    const out = {};
    if (!tables) return out;
    WHITE.forEach(function (name) {
      const rows = tables[name];
      if (!rows || rows.length < 2) return;
      const head = (rows[0] || []).map(function (h) { return cell(h).replace(/\s+/g, " ").trim(); });
      const idx = [];
      const rest = [];
      head.forEach(function (h, i) {
        if (!h || DROP.test(h)) return;
        if (idx.length < MAX_COLS && KEY_COL.test(h)) idx.push(i);
        else rest.push(i);
      });
      rest.forEach(function (i) { if (idx.length < MAX_COLS) idx.push(i); });
      idx.sort(function (a, b) { return a - b; });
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

