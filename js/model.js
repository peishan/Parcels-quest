// Parcel Quest — parcel data model: allowed people, date helpers, and sanitising of saved data.
// Pure functions (no DOM) so they can be unit-tested in Node: `node tests/model.test.js`.
(function (root) {
  "use strict";

  var FOR_OPTIONS = ["San", "Aisyah", "Joel"];        // who the parcel is for
  var BOUGHT_OPTIONS = ["San", "KW Liang"];            // who helped Aisyah order it (stored as `boughtBy`)
  var DATE_FIELDS = ["ordered", "expected", "expectedEnd", "arrived", "delivered"];

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9,
                 oct: 10, nov: 11, dec: 12 };

  /** HTML-escape a value for use in a template string (text or quoted attribute). */
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function validYMD(y, m, d) {
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  function ymd(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }

  /** Accepts 2026-11-07, 07-11-2026, 7/11/2026, "7 Nov 2026", "24 October 2026, 12:17". Returns ISO or "". */
  function parseDateLoose(v) {
    if (v == null) return "";
    var s = String(v).trim();
    if (!s) return "";
    var m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return validYMD(+m[1], +m[2], +m[3]) ? ymd(+m[1], +m[2], +m[3]) : "";
    if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(s))) return validYMD(+m[3], +m[2], +m[1]) ? ymd(+m[3], +m[2], +m[1]) : "";
    if ((m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(s))) {
      var mo = MONTHS[m[2].slice(0, 4).toLowerCase()] || MONTHS[m[2].slice(0, 3).toLowerCase()];
      return mo && validYMD(+m[3], mo, +m[1]) ? ymd(+m[3], mo, +m[1]) : "";
    }
    return "";
  }

  function toUTC(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function addDays(iso, n) {
    var d = new Date(toUTC(iso) + n * 86400000);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }
  /** Whole days from a to b (b - a). */
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
  function todayISO(now) {
    var d = now || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /**
   * Clean one parcel in place for the current data model:
   *  - drops the old `receiver` name field
   *  - keeps `for` as-is (existing data), `boughtBy` only if a known buyer
   *  - dates must be valid ISO, `reorderDays` a positive whole number
   * Returns true if anything changed.
   */
  var TEXT_FIELDS = ["tracking", "platform", "category", "item", "remark", "for", "pickupCode", "status", "boughtBy"];
  function sanitizeParcel(p) {
    var changed = false, k;
    // Data can arrive from imports, a Gist, or pasted JSON: make sure types are what the templates expect.
    TEXT_FIELDS.forEach(function (f) {
      if (p[f] == null) { if (f !== "boughtBy") { p[f] = ""; changed = true; } return; }
      if (typeof p[f] !== "string") { p[f] = String(p[f]); changed = true; }
      if (p[f].length > 600) { p[f] = p[f].slice(0, 600); changed = true; }
    });
    var price = Number(p.price); if (!isFinite(price)) price = 0; if (price !== p.price) { p.price = price; changed = true; }
    var qty = Math.round(Number(p.qty)); if (!(qty >= 1)) qty = 1; if (qty !== p.qty) { p.qty = qty; changed = true; }
    var nuj = Number(p.nujCost); if (!isFinite(nuj)) nuj = 0; if (nuj !== p.nujCost) { p.nujCost = nuj; changed = true; }
    if (p.noEta != null && p.noEta !== true) { delete p.noEta; changed = true; }
    if (p.u != null && !(typeof p.u === "number" && isFinite(p.u) && p.u > 0)) { delete p.u; changed = true; }
    if ("receiver" in p) { delete p.receiver; changed = true; }
    if (p.boughtBy != null && BOUGHT_OPTIONS.indexOf(p.boughtBy) < 0) {
      var norm = /liang|kwl|^kw$/i.test(String(p.boughtBy)) ? "KW Liang" : /^san$/i.test(String(p.boughtBy)) ? "San" : "";
      if (norm) p.boughtBy = norm; else delete p.boughtBy;
      changed = true;
    }
    for (var i = 0; i < DATE_FIELDS.length; i++) {
      k = DATE_FIELDS[i];
      if (p[k] == null) continue;
      if (p[k] === "") { delete p[k]; changed = true; continue; }
      var iso = parseDateLoose(p[k]);
      if (iso !== p[k]) { if (iso) p[k] = iso; else delete p[k]; changed = true; }
    }
    // Estimated-delivery window: expected = earliest, expectedEnd = latest. Keep them in order.
    if (p.expectedEnd && !p.expected) { p.expected = p.expectedEnd; delete p.expectedEnd; changed = true; }
    else if (p.expected && p.expectedEnd) {
      if (p.expectedEnd === p.expected) { delete p.expectedEnd; changed = true; }
      else if (p.expectedEnd < p.expected) { var tmp = p.expected; p.expected = p.expectedEnd; p.expectedEnd = tmp; changed = true; }
    }
    if (p.reorderDays != null) {
      var n = Math.round(Number(p.reorderDays));
      if (!(n > 0)) { delete p.reorderDays; changed = true; }
      else if (n !== p.reorderDays) { p.reorderDays = n; changed = true; }
    }
    return changed;
  }
  function sanitizeParcels(list) {
    var n = 0, maxId = 0, bad = [];
    (list || []).forEach(function (p) {
      if (sanitizeParcel(p)) n++;
      // ids end up inside onclick="openModal(<id>)", so they must be plain integers
      if (typeof p.id === "number" && isFinite(p.id) && Math.floor(p.id) === p.id && p.id > 0) { if (p.id > maxId) maxId = p.id; }
      else bad.push(p);
    });
    bad.forEach(function (p) { p.id = ++maxId; n++; });
    return n;
  }

  /** Price-history entries come from CSV / Gist / JSON too: keep them well-typed. */
  function sanitizePriceHistory(list) {
    var n = 0;
    (list || []).forEach(function (e) {
      if (!e || typeof e !== "object") return;
      ["item", "platform", "date"].forEach(function (f) { if (typeof e[f] !== "string") { e[f] = e[f] == null ? "" : String(e[f]); n++; } if (e[f].length > 300) e[f] = e[f].slice(0, 300); });
      var p = Number(e.price); if (!isFinite(p)) p = 0; if (p !== e.price) { e.price = p; n++; }
    });
    return n;
  }
  var STATUS_ORDER = { Pending: 0, Scheduled: 1, Delivered: 2, Refunded: 3, Cancelled: 4, Consolidated: 5 };
  var FILL_FIELDS = ["pickupCode", "boughtBy", "ordered", "expected", "expectedEnd", "arrived", "delivered", "reorderDays"];

  function matchKey(p, exact, sync) {
    if (sync) {
      // Sync mode: tracking number identifies a parcel (so editing price/qty never duplicates it); rows without one match on their details.
      return p.tracking ? p.tracking : "|" + (p.platform || "") + "|" + String(p.item || "").trim().toLowerCase() + "|" + (p.qty || 0) + "|" + (Math.round((+p.price || 0) * 100) / 100).toFixed(2);
    }
    if (!exact) return p.tracking || "";
    // Exact mode (used for restoring): the same parcel = same tracking + qty + price. Rows that share a tracking
    // number but differ (e.g. a cancelled placeholder) stay separate; rows with no tracking match on platform + item.
    var base = p.tracking ? p.tracking : "|" + (p.platform || "") + "|" + String(p.item || "").trim().toLowerCase();
    return base + "|" + (p.qty || 0) + "|" + (Math.round((+p.price || 0) * 100) / 100).toFixed(2);
  }

  /** Content of a parcel for comparison: sorted keys, ignoring the local id and the last-edited stamp. */
  function canonParcel(p) {
    var o = {}; Object.keys(p).sort().forEach(function (k) { if (k !== "id" && k !== "u") o[k] = p[k]; });
    return JSON.stringify(o);
  }
  /** Order- and id-insensitive fingerprint of a whole list (+ deletion records), for "is the Gist already the same as this device?". */
  function canonList(list, deleted) {
    var d = {}; Object.keys(deleted || {}).sort().forEach(function (k) { d[k] = deleted[k]; });
    return JSON.stringify([list.map(canonParcel).sort(), d]);
  }
  /**
   * Stamp `u` (last edited) on parcels that are new or changed since `fp` (a key -> canon map, updated in place).
   * Call before saving. Parcels that merely arrived from a sync keep the stamp they came with (pass stamp=false to just refresh fp).
   */
  function stampParcels(list, fp, now, stamp) {
    var n = 0;
    list.forEach(function (p) {
      var k = matchKey(p, false, true), c = canonParcel(p);
      if (stamp !== false && fp[k] !== c && !(fp[k] === undefined && p.u)) { p.u = now; n++; }
      fp[k] = c;
    });
    return n;
  }
  function adopt(l, r) {
    Object.keys(l).forEach(function (k) { if (k !== "id" && !(k in r)) delete l[k]; });
    Object.keys(r).forEach(function (k) { if (k !== "id") l[k] = JSON.parse(JSON.stringify(r[k])); });
  }

  // ---- deletion records ("tombstones"): { key: { t: ms, d: true|false } }. d:false = restored after a delete. Newest t wins.
  function deletionKey(p) { return matchKey(p, true); }
  function recordDeletion(tomb, p, now) { tomb[deletionKey(p)] = { t: now || Date.now(), d: true }; }
  function mergeTombstones(a, b) {
    var out = {}, k;
    [a || {}, b || {}].forEach(function (src) {
      for (k in src) {
        var v = src[k]; if (!v || typeof v.t !== "number") continue;
        var cur = out[k];
        if (!cur || v.t > cur.t || (v.t === cur.t && v.d)) out[k] = { t: v.t, d: !!v.d };
      }
    });
    return out;
  }
  /** Remove parcels that a newer deletion record says are gone. Mutates the list; returns how many were removed. */
  function applyTombstones(list, tomb) {
    var removed = 0;
    for (var i = list.length - 1; i >= 0; i--) {
      var t = tomb[deletionKey(list[i])];
      if (t && t.d) { list.splice(i, 1); removed++; }
    }
    return removed;
  }
  /** A parcel present locally overrides an older "deleted" record for it (it was added back). Returns how many were flipped. */
  function reconcileTombstones(tomb, list, now) {
    var have = {}, n = 0, k;
    list.forEach(function (p) { have[deletionKey(p)] = true; });
    for (k in tomb) if (tomb[k].d && have[k]) { tomb[k] = { t: now || Date.now(), d: false }; n++; }
    return n;
  }
  function pruneTombstones(tomb, now, days) {
    var cutoff = (now || Date.now()) - (days || 365) * 86400000, k;
    for (k in tomb) if (tomb[k].t < cutoff) delete tomb[k];
  }

  /**
   * Merge `remote` parcels INTO the `local` array (mutates local). Never removes or overwrites local data:
   *  - parcels not present locally are appended with fresh ids
   *  - for ones already present, only a more advanced status and previously-empty fields are taken from remote
   * Modes: default = tracking number only (skips rows without one); opts.exact = tracking + qty + price (used to restore);
   * opts.sync = tracking number, with detail matching for rows that have none (used by Gist sync).
   * opts.tombstones: remote parcels with a newer "deleted" record are skipped (they were deleted on another device).
   * Returns { added, updated, sharedTracking, skipped }.
   */
  function mergeParcels(local, remote, opts) {
    var exact = !!(opts && opts.exact), sync = !!(opts && opts.sync), tomb = (opts && opts.tombstones) || null;
    var byKey = {}, trackings = {}, maxId = 0, added = 0, updated = 0, shared = 0, skipped = 0;
    local.forEach(function (p) { byKey[matchKey(p, exact, sync)] = p; if (p.tracking) trackings[p.tracking] = true; if (p.id > maxId) maxId = p.id; });
    (remote || []).forEach(function (r) {
      if (!r || typeof r !== "object") return;
      if (!exact && !sync && !r.tracking) return;
      if ((exact || sync) && !r.tracking && !r.item) return;
      if (tomb) { var tk = tomb[deletionKey(r)]; if (tk && tk.d) { skipped++; return; } }
      var key = matchKey(r, exact, sync), l = byKey[key];
      if (!l) {
        var c = JSON.parse(JSON.stringify(r)); c.id = ++maxId;
        if (c.tracking && trackings[c.tracking]) shared++;
        local.push(c); byKey[key] = c; if (c.tracking) trackings[c.tracking] = true; added++;
        return;
      }
      var changed = false;
      if (sync && (r.u || 0) > (l.u || 0)) { adopt(l, r); changed = true; }          // the other device edited it more recently
      else {
        if ((STATUS_ORDER[r.status] || 0) > (STATUS_ORDER[l.status] || 0)) { l.status = r.status; changed = true; }
        FILL_FIELDS.forEach(function (k) { if (!l[k] && r[k]) { l[k] = r[k]; changed = true; } });
        // same edit time but different content (e.g. legacy data with no stamps): pick one deterministically so every device converges
        if (sync && (r.u || 0) === (l.u || 0) && canonParcel(r) > canonParcel(l)) { adopt(l, r); changed = true; }
      }
      if (changed) updated++;
    });
    return { added: added, updated: updated, sharedTracking: shared, skipped: skipped };
  }
  /** Same as mergeParcels but on a copy, so the UI can show "this will add N" before anything changes. */
  function planMerge(local, remote, opts) {
    return mergeParcels(JSON.parse(JSON.stringify(local)), remote, opts);
  }

  var api = {
    mergeParcels: mergeParcels, planMerge: planMerge, esc: esc, canonParcel: canonParcel, canonList: canonList, stampParcels: stampParcels,
    deletionKey: deletionKey, recordDeletion: recordDeletion, mergeTombstones: mergeTombstones,
    applyTombstones: applyTombstones, reconcileTombstones: reconcileTombstones, pruneTombstones: pruneTombstones,
    FOR_OPTIONS: FOR_OPTIONS, BOUGHT_OPTIONS: BOUGHT_OPTIONS, DATE_FIELDS: DATE_FIELDS,
    parseDateLoose: parseDateLoose, addDays: addDays, diffDays: diffDays, todayISO: todayISO,
    sanitizeParcel: sanitizeParcel, sanitizeParcels: sanitizeParcels, sanitizePriceHistory: sanitizePriceHistory
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ParcelModel = api;
})(typeof window !== "undefined" ? window : this);
