// Parcel Quest — two small trackers read from the Remark field:
//   "for customer"                       -> a customer's extra request (you ordered it for them)
//   "for personal use" / "for <a name>"  -> upkeep orders (skincare for yourself, a pet's care...): the repeat orders worth planning
// Items are grouped so repeat orders stand out and the next order date can be worked out.
// Pure functions (no DOM, no storage), unit-tested: `node tests/requests.test.js`. Nothing extra is stored: names come from the remark and a per-device list.
(function (root) {
  "use strict";
  var M = root.ParcelModel || (typeof require === "function" ? require("./model.js") : null);

  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function cap(s) { s = String(s || "").trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  /** "Soel, Mimi" or ["soel"] -> ["soel", "mimi"] (lowercase, unique, no blanks). */
  function parseNames(v) {
    var list = Array.isArray(v) ? v : String(v == null ? "" : v).split(/[,;\n]+/), seen = {}, out = [];
    list.forEach(function (x) { var k = String(x).trim().toLowerCase(); if (k && !seen[k]) { seen[k] = 1; out.push(k); } });
    return out;
  }

  /**
   * What a parcel's remark says it is: { kind: "customer" | "upkeep" | "", label }.
   * customer = "for customer / client / buyer". upkeep = "for personal use", "for me/myself", or "for <name>" where <name> is in `names` (e.g. a pet).
   * Anything else ("for later", "for gift", "for Alex" not in the list) is not tracked.
   */
  function classify(p, names) {
    var r = String((p && p.remark) || ""), none = { kind: "", label: "" };
    if (!r) return none;
    if (/(?:^|[^a-z])for\s+(?:a\s+|the\s+|my\s+)?(?:customers?|clients?|buyers?|cust)(?![a-z])/i.test(r)) return { kind: "customer", label: "Customer" };
    if (/(?:^|[^a-z])(?:customers?|clients?)(?:'s)?\s+(?:request|order|item|parcel)/i.test(r) || /^\s*(?:customers?|clients?)\s*[.!]?\s*$/i.test(r)) return { kind: "customer", label: "Customer" };
    var list = parseNames(names);
    for (var i = 0; i < list.length; i++) {
      if (new RegExp("(?:^|[^a-z])for\\s+(?:my\\s+)?" + esc(list[i]) + "(?![a-z])", "i").test(r) || new RegExp("^\\s*" + esc(list[i]) + "(?![a-z])", "i").test(r)) return { kind: "upkeep", label: cap(list[i]) };   // "for Soel", or a remark that starts with the name
    }
    if (/(?:^|[^a-z])for\s+(?:my\s*self|myself|me|self|personal)(?![a-z])/i.test(r) || /(?:^|[^a-z])personal\s+use(?![a-z])/i.test(r) || /^\s*personal\s*[.!]?\s*$/i.test(r)) return { kind: "upkeep", label: "Personal" };
    return none;
  }

  /** Same product across orders despite different wording of quantity/size: lowercase words, no numbers or pack sizes. */
  function itemKey(item) {
    return String(item || "").toLowerCase().replace(/[^a-z0-9À-ɏ ]+/g, " ").split(/\s+/)
      .filter(function (w) { return w && !/^\d+(pcs?|ml|g|kg|x|l)?$/.test(w) && !/^x\d+$/.test(w) && ["pcs", "pc", "pack", "packs", "set", "bottle", "bottles", "box", "boxes"].indexOf(w) < 0; })
      .slice(0, 6).join(" ");
  }

  function orderDate(p) { return M.parseDateLoose(p.ordered) || M.parseDateLoose(p.delivered) || M.parseDateLoose(p.arrived) || ""; }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2); }
  function isOpen(p) { return p.status === "Pending" || p.status === "Scheduled"; }

  /**
   * entries [{p, label}] -> { requests, waiting, repeat, oneOff, stats }
   *   requests: newest first { id, label, item, status, date, price, pickupCode, platform }
   *   repeat = items ordered 2+ times or with a "reorder after" period; oneOff = ordered once.
   *   gap = days between orders (the latest order's "reorder after" if set, else the median gap of the history); due = next order date.
   */
  function view(entries, today) {
    var requests = entries.map(function (r) {
      return { id: r.p.id, label: r.label, item: r.p.item || "", status: r.p.status || "", date: orderDate(r.p), price: +r.p.price || 0, pickupCode: r.p.pickupCode || "", platform: r.p.platform || "" };
    }).sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.id - a.id; });
    var by = {};
    entries.forEach(function (r) { var k = itemKey(r.p.item) || ("#" + r.p.id); (by[k] = by[k] || []).push(r); });
    var groups = Object.keys(by).map(function (k) {
      var list = by[k].slice().sort(function (a, b) { var da = orderDate(a.p), db = orderDate(b.p); return da !== db ? (da < db ? -1 : 1) : a.p.id - b.p.id; });
      var latest = list[list.length - 1].p, dates = list.map(function (r) { return orderDate(r.p); }).filter(Boolean);
      var gap = null, source = "", base = latest.delivered || latest.ordered || orderDate(latest);
      if (latest.reorderDays > 0 && base) { gap = +latest.reorderDays; source = "reorder"; }
      else if (dates.length >= 2) {
        var gaps = []; for (var i = 1; i < dates.length; i++) { var d = M.diffDays(dates[i - 1], dates[i]); if (d > 0) gaps.push(d); }
        if (gaps.length) { gap = median(gaps); source = "history"; }
      }
      var due = gap && base ? M.addDays(source === "reorder" ? base : (dates[dates.length - 1] || base), gap) : "";
      var labels = []; list.forEach(function (r) { if (labels.indexOf(r.label) < 0) labels.push(r.label); });
      return { key: k, item: latest.item || "", labels: labels, n: list.length, last: dates[dates.length - 1] || "", gap: gap, due: due, daysLeft: due && today ? M.diffDays(today, due) : null,
        source: source, open: list.filter(function (r) { return isOpen(r.p); }).length,
        sample: { item: latest.item || "", price: +latest.price || 0, qty: latest.qty || 1, platform: latest.platform, category: latest.category, remark: latest.remark || "", "for": latest["for"], boughtBy: latest.boughtBy } };
    });
    var byDue = function (a, b) { return a.daysLeft != null && b.daysLeft != null ? a.daysLeft - b.daysLeft : a.daysLeft != null ? -1 : b.daysLeft != null ? 1 : (b.n - a.n) || (a.last < b.last ? 1 : -1); };
    var repeat = groups.filter(function (g) { return g.n >= 2 || g.gap; }).sort(byDue);
    var oneOff = groups.filter(function (g) { return !(g.n >= 2 || g.gap); }).sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : 0; });
    var waiting = requests.filter(function (r) { return r.status === "Pending" || r.status === "Scheduled"; });
    return { requests: requests, waiting: waiting, repeat: repeat, oneOff: oneOff,
      stats: { total: requests.length, waiting: waiting.length, repeatItems: repeat.length, dueSoon: repeat.filter(function (g) { return g.daysLeft != null && g.daysLeft <= 14; }).length,
               spent: Math.round(requests.reduce(function (s, r) { return s + r.price; }, 0) * 100) / 100 } };
  }

  /** parcels -> { customer: view, upkeep: view }. `names` = pets/people you order care items for (besides personal use). */
  function build(parcels, today, names) {
    var c = [], u = [];
    (parcels || []).forEach(function (p) { var k = classify(p, names); if (k.kind === "customer") c.push({ p: p, label: k.label }); else if (k.kind === "upkeep") u.push({ p: p, label: k.label }); });
    return { customer: view(c, today), upkeep: view(u, today) };
  }

  /** Previous orders as templates for the Add form: distinct items (by itemKey), newest first, most-ordered first on ties; `query` filters by words. */
  function templates(parcels, query, limit) {
    var words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean), by = {}, out = [];
    (parcels || []).forEach(function (p) {
      if (!p || !p.item || p.item === "New Item") return;
      var k = itemKey(p.item) || p.item.toLowerCase(), e = by[k];
      if (!e) by[k] = e = { key: k, n: 0, last: "", sample: p };
      e.n++; var d = p.ordered || p.arrived || p.delivered || "", later = d > e.last || (d === e.last && p.id > e.sample.id);
      if (later) { e.last = d; e.sample = p; }
    });
    Object.keys(by).forEach(function (k) {
      var e = by[k], hay = (e.sample.item + " " + (e.sample.remark || "")).toLowerCase();
      if (words.every(function (w) { return hay.indexOf(w) >= 0; })) out.push(e);
    });
    out.sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : b.n - a.n; });
    return out.slice(0, limit || 6).map(function (e) { var p = e.sample; return { item: p.item, price: p.price, qty: p.qty, platform: p.platform, category: p.category, remark: p.remark || "", "for": p["for"], boughtBy: p.boughtBy, reorderDays: p.reorderDays || "", n: e.n, last: e.last }; });
  }

  var api = { templates: templates, classify: classify, parseNames: parseNames, itemKey: itemKey, build: build };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ParcelRequests = api;
})(typeof window !== "undefined" ? window : this);
