/* 标准化数据层（P12）
   把 engine 算出来的“人”摊平成数据库式实体：人员、资质、事件、飞行经历、风险、规划。
   页面不再按工作表各取一遍，而是按生命周期问题查同一份库：
   “谁 30 天内到期” → credentials；“谁 180 天没飞” → flights；“谁缺什么” → plans/gaps。
   纯函数，Node 与浏览器共用；不读网络、不写表。 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SZDB = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function sid(v) { return v === null || v === undefined ? "" : String(v); }
  function pidOf(p) { return sid(p && (p.id !== undefined && p.id !== null && p.id !== "" ? p.id : p.empNo)); }

  function emptyStats() {
    return {
      people: 0, credentials: 0, credentialPeople: 0, events: 0, eventPeople: 0,
      flights: 0, flightKnown: 0, risks: 0, plans: 0,
      cred: { valid: 0, unverified: 0, missing: 0, na: 0, expired: 0, d30: 0, d60: 0, d90: 0 },
      exp: { ldgMissing: 0, route180: 0, routeUnknown: 0, tenH: 0 }
    };
  }

  function build(D) {
    const data = D || {};
    const people = data.people || [];
    const byId = Object.create(null);
    const byPerson = Object.create(null);
    const credentials = [], events = [], flights = [], risks = [], plans = [];
    const byType = Object.create(null);
    const stats = emptyStats();
    stats.people = people.length;

    people.forEach(function (p) {
      const id = pidOf(p);
      byId[id] = p;
      const rec = { person: p, credentials: [], events: [], flight: null, risk: p.risk || null, plan: p.plan || null };
      byPerson[id] = rec;

      (p.cred || []).forEach(function (c) {
        const k = c.k || c.type || "";
        const row = {
          id: id + "|" + k,
          personId: id, personName: p.name, unit: p.unit, stage: p.stage,
          k: k, type: k, label: c.label || k,
          from: c.from || null, expires: c.expires || null, days: (c.days === undefined ? null : c.days),
          state: c.state || "missing", confidence: c.confidence || "none",
          source: c.source || "", evidence: c.evidence || "", note: c.note || "", clause: c.clause || ""
        };
        credentials.push(row);
        rec.credentials.push(row);
        if (!byType[k]) byType[k] = [];
        byType[k].push(row);
        stats.credentials++;
        if (row.state === "missing") stats.cred.missing++;
        else if (row.state === "na") stats.cred.na++;
        else {
          if (row.state === "unverified") stats.cred.unverified++;
          else stats.cred.valid++;
          if (row.days !== null && row.days !== undefined) {
            if (row.days < 0) stats.cred.expired++;
            else if (row.days <= 30) stats.cred.d30++;
            else if (row.days <= 60) stats.cred.d60++;
            else if (row.days <= 90) stats.cred.d90++;
          }
        }
      });

      (p.events || []).forEach(function (e) {
        const row = {
          id: [id, e.type || "", e.date || "", e.title || "", e.source || ""].join("|"),
          personId: id, personName: p.name, unit: p.unit, stage: p.stage,
          type: e.type || "other", label: e.label || "", date: e.date || "",
          title: e.title || "", detail: e.detail || "", source: e.source || "", method: e.method || ""
        };
        events.push(row);
        rec.events.push(row);
        stats.events++;
      });

      if (p.exp) {
        const row = Object.assign({ personId: id, personName: p.name, unit: p.unit, stage: p.stage }, p.exp);
        flights.push(row);
        rec.flight = row;
        stats.flights++;
        if (row.lastFlight) stats.flightKnown++;
        if (row.ldg90 === null || row.ldg90 === undefined || row.ldg90 === "missing") stats.exp.ldgMissing++;
        if (String(p.stage || "").indexOf("CAP") === 0) {
          if (row.route180 === true) stats.exp.route180++;
          if (row.route180 === null || row.route180 === undefined) stats.exp.routeUnknown++;
        }
        if (row.monthly10hMet === false) stats.exp.tenH++;
      }

      if (p.risk) risks.push(Object.assign({ personId: id, personName: p.name, unit: p.unit }, p.risk));
      if (p.plan) {
        plans.push(Object.assign({ personId: id, personName: p.name, unit: p.unit, stage: p.stage }, p.plan));
        stats.plans++;
      }
    });

    const eventPeople = Object.create(null);
    events.forEach(function (e) { eventPeople[e.personId] = 1; });
    stats.eventPeople = Object.keys(eventPeople).length;
    stats.credentialPeople = Object.keys(byPerson).filter(function (id) {
      return byPerson[id].credentials.some(function (c) { return c.state !== "missing" && c.state !== "na"; });
    }).length;

    function person(id) { return byId[sid(id)] || null; }
    function credsOf(id) { return byPerson[sid(id)] ? byPerson[sid(id)].credentials : []; }
    function eventsOf(id) { return byPerson[sid(id)] ? byPerson[sid(id)].events : []; }
    function flightOf(id) { return byPerson[sid(id)] ? byPerson[sid(id)].flight : null; }
    function planOf(id) { return byPerson[sid(id)] ? byPerson[sid(id)].plan : null; }

    function creds(opt) {
      opt = opt || {};
      return credentials.filter(function (r) {
        if (opt.person && r.personId !== sid(opt.person)) return false;
        if (opt.type && r.type !== opt.type) return false;
        if (opt.state === "urgent") return r.state !== "missing" && r.days !== null && r.days <= 30;
        if (opt.state && r.state !== opt.state) return false;
        return true;
      });
    }

    function eventsBy(opt) {
      opt = opt || {};
      return events.filter(function (r) {
        if (opt.person && r.personId !== sid(opt.person)) return false;
        if (opt.type && r.type !== opt.type) return false;
        if (opt.from && r.date && r.date < opt.from) return false;
        return true;
      });
    }

    function plansBy(opt) {
      opt = opt || {};
      return plans.filter(function (r) {
        if (opt.status && r.status !== opt.status) return false;
        if (opt.stage && r.stage !== opt.stage) return false;
        return true;
      });
    }

    function gaps() {
      return {
        expired: stats.cred.expired, d30: stats.cred.d30,
        d60: stats.cred.d60, d90: stats.cred.d90,
        unverified: stats.cred.unverified, missing: stats.cred.missing, na: stats.cred.na,
        ldgMissing: stats.exp.ldgMissing, route180: stats.exp.route180,
        routeUnknown: stats.exp.routeUnknown, tenH: stats.exp.tenH
      };
    }

    return {
      people: people, credentials: credentials, events: events, flights: flights,
      risks: risks, plans: plans, byId: byId, byPerson: byPerson, byType: byType,
      stats: stats, gaps: gaps,
      person: person, creds: creds, credsOf: credsOf, eventsBy: eventsBy,
      eventsOf: eventsOf, flightOf: flightOf, planOf: planOf, plansBy: plansBy
    };
  }

  return { build: build };
});
