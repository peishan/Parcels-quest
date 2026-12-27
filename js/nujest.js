// Parcel Quest — smarter NUJ estimate: type what you ordered ("5 packs kopi chelims", "10pcs glad2glow/g2g grip primer").
// Each line is split into a quantity and keywords. Past parcels whose item contains the keywords show how heavy/bulky that
// item is for NUJ (fee compared with the usual fee for that quantity); that ratio is applied to the new quantity.
// No match -> the general quantity formula. Pure functions, unit-tested: `node tests/nujest.test.js`.
(function (root) {
  "use strict";

  /** The general NUJ fee for `qty` items (the original estimator curve). */
  function baseFee(qty) {
    qty = Math.min(MAX_QTY, Math.max(1, Math.round(qty) || 1));
    if (qty <= 5) return 3 + (qty - 1) * 0.5;
    if (qty <= 10) return 5 + (qty - 5) * 0.8;
    if (qty <= 20) return 9 + (qty - 10) * 0.7;
    if (qty <= 50) return 16 + (qty - 20) * 0.5;
    return 31 + (qty - 50) * 0.3;
  }
  var MAX_QTY = 500;   // a typo like 99999 should not give a silly fee
  var UNITS = "pcs?|pieces?|units?|sets?|boxes?|box|packs?|pks?|pax|sachets?|bottles?|btls?|tubes?|jars?|bags?|bungkus|biji|botol|kotak";
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9\/ ]+/g, " ").replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ").trim(); }
  function squash(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); }

  /** "g2g = glad2glow; kc = kopi chelims" -> { g2g: ["glad2glow"], glad2glow: ["g2g"], ... } (both directions). */
  function parseAliases(text) {
    var map = {};
    String(text || "").split(/[;\n]+/).forEach(function (line) {
      var parts = line.split("=").map(squash).filter(Boolean);
      if (parts.length < 2) return;
      parts.forEach(function (a) { map[a] = map[a] || []; parts.forEach(function (b) { if (b !== a && map[a].indexOf(b) < 0) map[a].push(b); }); });
    });
    return map;
  }

  /** "10pcs glad2glow/ g2g grip primer" -> { qty: 10, terms: [["glad2glow","g2g"],["grip"],["primer"]], name: "glad2glow/g2g grip primer" } */
  function parseLine(line, aliases) {
    var s = norm(line), qty = 1, m;
    if ((m = s.match(new RegExp("^(\\d+)\\s*(?:x\\s*)?(?:(?:" + UNITS + ")\\b\\s*)?")))) { qty = parseInt(m[1], 10); s = s.slice(m[0].length); }
    else if ((m = s.match(new RegExp("(?:\\bx\\s*(\\d+)|\\b(\\d+)\\s*(?:" + UNITS + ")|\\b(\\d+)\\s*x)\\s*$")))) { qty = parseInt(m[1] || m[2] || m[3], 10); s = s.slice(0, m.index); }
    else if ((m = s.match(/^(.*[a-z].*?)\s+(\d{1,3})$/))) { qty = parseInt(m[2], 10); s = m[1]; }   // "kopi chelims 5"
    s = s.replace(/\b(?:of|and|dan|yang)\b/g, " ").replace(/\s+/g, " ").trim();
    var terms = [];
    s.split(" ").forEach(function (tok) {
      // "glad2glow/g2g" = alternatives for one keyword
      var alts = tok.split("/").map(squash).filter(Boolean); if (!alts.length) return;
      var group = alts.slice();
      alts.forEach(function (a) { ((aliases && aliases[a]) || []).forEach(function (b) { if (group.indexOf(b) < 0) group.push(b); }); });
      terms.push(group);
    });
    return { qty: Math.min(MAX_QTY, Math.max(1, qty || 1)), terms: terms, name: s };
  }

  function matches(terms, item) {
    var hay = squash(item);
    return terms.length > 0 && terms.every(function (g) { return g.some(function (w) { return hay.indexOf(w) >= 0; }); });
  }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
  function r2(n) { return Math.round(n * 100) / 100; }

  /** Estimate one line against past parcels (those with an NUJ fee). */
  function estimateLine(line, parcels, aliases) {
    var q = parseLine(line, aliases), past = (parcels || []).filter(function (p) { return p && p.nujCost > 0 && matches(q.terms, p.item); });
    var base = baseFee(q.qty);
    if (!q.terms.length) return { qty: q.qty, name: q.name, fee: r2(base), base: r2(base), matched: 0, source: "nokeyword", low: r2(base), high: r2(base) };
    if (!past.length) return { qty: q.qty, name: q.name, fee: r2(base), base: r2(base), matched: 0, source: "general", low: r2(base), high: r2(base) };
    var ratios = past.map(function (p) { return p.nujCost / baseFee(p.qty || 1); }), ratio = Math.min(3, Math.max(0.3, median(ratios)));
    return { qty: q.qty, name: q.name, fee: r2(base * ratio), base: r2(base), ratio: r2(ratio), matched: past.length, source: "history",
      low: r2(base * Math.max(0.3, Math.min.apply(null, ratios))), high: r2(base * Math.min(3, Math.max.apply(null, ratios))) };
  }

  /** Several lines (one per item). `total` adds them up as separate parcels; `oneParcel` is the general fee for all items together. */
  function estimateAll(text, parcels, aliasText) {
    var aliases = parseAliases(aliasText), lines = String(text || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    var rows = lines.map(function (l) { return estimateLine(l, parcels, aliases); });
    var qty = rows.reduce(function (s, r) { return s + r.qty; }, 0);
    return { rows: rows, qty: qty, total: r2(rows.reduce(function (s, r) { return s + r.fee; }, 0)), oneParcel: rows.length ? r2(baseFee(qty)) : 0 };
  }

  var api = { MAX_QTY: MAX_QTY, baseFee: baseFee, parseAliases: parseAliases, parseLine: parseLine, matches: matches, estimateLine: estimateLine, estimateAll: estimateAll };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.NujEstimate = api;
})(typeof window !== "undefined" ? window : this);
