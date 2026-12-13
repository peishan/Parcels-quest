// Parcel Quest — tracking-number parsing and import helpers.
// Pure functions (no DOM) so they can be unit-tested in Node: `node tests/parse.test.js`.
(function (root) {
  "use strict";

  var M = root.ParcelModel || (typeof require === "function" ? require("./model.js") : null);
  var CATEGORIES = ["Beauty Care", "Health Care", "Fashion Acc", "Elec. Appl.", "Garment",
                    "Kitchen", "Home", "Printed", "Others"];
  var STATUSES = ["Pending", "Scheduled", "Delivered", "Refunded", "Cancelled", "Consolidated"];
  var PLATFORMS = ["Shopee", "TikTok", "Lazada", "Shopee Direct", "Temu"];

  var ELLIPSIS = /(…|\.{2,})\s*$/;

  // Token finder for free text. Shopee tokens are grabbed loosely (letters/digits) and
  // then cleaned by normalizeTracking(). (?<![A-Z0-9]) stops matches inside longer words.
  var TOKEN_RE = /(?<![A-Z0-9])(?:SPXMY\d+|MY\d+[A-Z0-9]*|680\d{12}|64\d{10}|LAZ[A-Z0-9]{8,}|NLMY[A-Z0-9]{6,})(?![A-Z0-9])/g;

  /**
   * Clean one raw tracking string.
   * Shopee SPX rules:
   *   - starts with SPXMY  -> already the full tracking; keep it all.
   *   - starts with MY     -> tracking is MY + digits + optional single trailing letter;
   *                           anything from "SPX" onwards (e.g. SPXLM102…) is a courier
   *                           label and is cut off.
   * Returns { tracking, platform, complete, cut } or null for empty input.
   *   complete=false means the string looks truncated (ends in "…") and was not cut at
   *   a known SPX boundary, so the user should paste the full number.
   */
  function normalizeTracking(raw) {
    if (raw == null) return null;
    var s = String(raw).replace(/\s+/g, "").toUpperCase();
    if (!s) return null;
    var truncated = ELLIPSIS.test(s);
    s = s.replace(ELLIPSIS, "");
    if (!s) return null;

    var m;
    if (/^SPXMY\d+$/.test(s)) {
      return { tracking: s, platform: "Shopee", complete: !truncated, cut: false };
    }
    if (/^MY\d/.test(s)) {
      var cut = false;
      var i = s.indexOf("SPX", 2);
      if (i > 0) { s = s.slice(0, i); cut = true; }
      if ((m = /^(MY\d+[A-Z]?)/.exec(s))) {
        // Anything left after MY+digits+letter that isn't an SPX tail is junk.
        return { tracking: m[1], platform: "Shopee", complete: cut || !truncated, cut: cut };
      }
    }
    if (/^680\d{12}$/.test(s)) return { tracking: s, platform: "TikTok", complete: !truncated, cut: false };
    if (/^64\d{10}$/.test(s) || /^LAZ[A-Z0-9]+$/.test(s) || /^NLMY[A-Z0-9]+$/.test(s)) {
      return { tracking: s, platform: "Lazada", complete: !truncated, cut: false };
    }
    return { tracking: s, platform: null, complete: !truncated, cut: false };
  }

  /** Find every tracking number in pasted text. Order preserved, duplicates removed. */
  function extractTrackingNumbers(text) {
    var out = [], seen = {};
    var up = String(text || "").toUpperCase();
    var m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(up))) {
      var n = normalizeTracking(m[0]);
      if (n && !seen[n.tracking]) { seen[n.tracking] = true; out.push(n); }
    }
    return out;
  }

  var CATEGORY_KEYWORDS = [
    ["Health Care", /coffee|kopi|collagen|vitamin|supplement|slimming|pill|capsule|herbal|minuman|drink|tea\b|probiotic|health|sachet/i],
    ["Beauty Care", /serum|cream|lotion|skin|facial|mask|spray|perfume|lipstick|cleanser|sunscreen|shampoo|beauty|niacinamide|salmon/i],
    ["Fashion Acc", /bag|watch|wallet|belt|scarf|tudung|jewel|ring|earring|necklace|glasses|hijab/i],
    ["Elec. Appl.", /charger|power ?bank|cable|usb|earbud|speaker|fan|blender|kettle|cooker|fryer|appliance|lamp|phone/i],
    ["Garment", /shirt|dress|baju|pants|skirt|jacket|blouse|garment|clothing|kurung/i],
    ["Kitchen", /pot|pan|knife|container|bottle|tumbler|shaker|kitchen/i],
    ["Home", /pillow|towel|curtain|bedsheet|mat\b|home|storage|organizer/i],
    ["Printed", /book|print|sticker|poster|label/i]
  ];
  function guessCategory(text) {
    for (var i = 0; i < CATEGORY_KEYWORDS.length; i++) {
      if (CATEGORY_KEYWORDS[i][1].test(text || "")) return CATEGORY_KEYWORDS[i][0];
    }
    return "Others";
  }

  function oneOf(v, list, dflt) {
    var s = String(v == null ? "" : v).trim().toLowerCase();
    for (var i = 0; i < list.length; i++) if (list[i].toLowerCase() === s) return list[i];
    return dflt;
  }
  function num(v, dflt) {
    var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : dflt;
  }

  /**
   * Turn a raw record (from the AI extractor or a paste) into an import draft.
   * `existing` is the current parcels array, used to flag duplicates by exact tracking number.
   */
  function makeDraft(rec, existing) {
    rec = rec || {};
    var t = normalizeTracking(rec.tracking != null ? rec.tracking : rec.tracking_raw);
    var platform = oneOf(rec.platform, PLATFORMS, t && t.platform) || (t && t.platform) || "Shopee";
    var item = String(rec.item || "").trim();
    var draft = {
      tracking: t ? t.tracking : "",
      platform: platform,
      item: item || "New Item",
      qty: Math.max(1, Math.round(num(rec.qty, 1))),
      price: Math.round(num(rec.price, 0) * 100) / 100,
      category: oneOf(rec.category, CATEGORIES, null) || guessCategory(item),
      status: oneOf(rec.status, STATUSES, "Pending"),
      "for": oneOf(rec["for"], M.FOR_OPTIONS, "Aisyah"),
      boughtBy: oneOf(rec.boughtBy, M.BOUGHT_OPTIONS, "San"),
      ordered: M.parseDateLoose(rec.order_date || rec.ordered),
      expected: M.parseDateLoose(rec.estimated_from || rec.expected || rec.promise_date),
      expectedEnd: latestOf(M.parseDateLoose(rec.estimated_to || rec.expectedEnd), M.parseDateLoose(rec.promise_date)),
      delivered: M.parseDateLoose(rec.delivered_date || rec.delivered),
      arrived: "",
      reorderDays: Math.max(0, Math.round(num(rec.reorderDays, 0))),
      pickupCode: String(rec.pickupCode || "").trim(),
      nujCost: num(rec.nujCost, 0),
      remark: String(rec.remark || platform).trim(),
      warnings: [],
      dupOf: null
    };
    if (!t) draft.warnings.push("No tracking number found");
    else {
      if (!t.complete) draft.warnings.push("Tracking looks cut off — paste the full number");
      if (t.cut) draft.warnings.push("Trimmed courier suffix (SPX…)");
      var given = oneOf(rec.platform, PLATFORMS, null);
      // Shopee Direct parcels can carry Shopee/SPX-format numbers, so that pairing is not a mismatch.
      var compatible = given === t.platform || (t.platform === "Shopee" && given === "Shopee Direct");
      if (given && t.platform && !compatible) {
        draft.warnings.push("Platform changed to " + t.platform + " from tracking format");
        draft.platform = t.platform;
      }
    }
    if (!draft.price) draft.warnings.push("Price is 0 — check amount paid");
    if (existing && draft.tracking) {
      for (var i = 0; i < existing.length; i++) {
        if (existing[i].tracking === draft.tracking) { draft.dupOf = existing[i].id; break; }
      }
    }
    return draft;
  }

  function latestOf(a, b) { return a && b ? (a > b ? a : b) : (a || b || ""); }

  /** Full parcel object (matches the shape saved in localStorage). Optional fields only when set. */
  function toParcel(draft, id) {
    var p = {
      id: id, tracking: draft.tracking, platform: draft.platform,
      category: draft.category, item: draft.item, qty: draft.qty, price: draft.price,
      pickupCode: draft.pickupCode || "", nujCost: draft.nujCost || 0, status: draft.status,
      remark: draft.remark || draft.platform, "for": draft["for"], boughtBy: draft.boughtBy
    };
    ["ordered", "expected", "expectedEnd", "arrived", "delivered"].forEach(function (k) { if (draft[k]) p[k] = draft[k]; });
    if (p.expectedEnd && p.expected && p.expectedEnd <= p.expected) delete p.expectedEnd;
    if (p.expectedEnd && !p.expected) { p.expected = p.expectedEnd; delete p.expectedEnd; }
    if (draft.reorderDays > 0) p.reorderDays = draft.reorderDays;
    if (p.status === "Delivered" && !p.delivered && draft.ordered) { /* leave blank; never guess a delivery date */ }
    return p;
  }

  /** Find rows whose stored tracking has a stray SPX tail / ellipsis. Returns [{id, from, to}]. */
  function findTrackingFixes(parcels) {
    var fixes = [];
    (parcels || []).forEach(function (p) {
      if (!p.tracking || /^SPXMY/i.test(p.tracking)) return;
      var n = normalizeTracking(p.tracking);
      if (n && n.tracking !== p.tracking && p.platform === "Shopee") {
        fixes.push({ id: p.id, from: p.tracking, to: n.tracking });
      }
    });
    return fixes;
  }

  /**
   * After an import: which uploaded screenshots are safe to delete from the phone?
   * files:  [{ name, status: "ok"|"empty"|"error", error }]  (one per uploaded file)
   * drafts: [{ sources: [file names], include, registered, dupOf }]
   * A file is safe only if it was read, produced at least one parcel, and every parcel from it is now registered
   * (or already existed). Anything unread, empty, unticked or not registered is "keep", with the reason.
   */
  function cleanupReport(files, drafts) {
    var safe = [], keep = [];
    (files || []).forEach(function (f) {
      if (f.status === "error") { keep.push({ name: f.name, reason: "couldn't be read" + (f.error ? " (" + f.error + ")" : "") }); return; }
      var mine = (drafts || []).filter(function (d) { return (d.sources || []).indexOf(f.name) >= 0; });
      if (f.status === "empty" || !mine.length) { keep.push({ name: f.name, reason: "no parcel was found in it" }); return; }
      var missing = mine.filter(function (d) { return !(d.registered || d.dupOf); }).length;
      if (missing) keep.push({ name: f.name, reason: missing + " parcel" + (missing === 1 ? "" : "s") + " from it " + (missing === 1 ? "was" : "were") + " not registered" });
      else safe.push(f.name);
    });
    return { safe: safe, keep: keep };
  }

  // ---------- NUJ pickup batches ----------
  /** "l-61632", "L 61632" or "L-61632/4" -> "L-61632"; "" if it doesn't look like a pickup code. */
  function normalizePickupCode(raw) {
    var s = String(raw == null ? "" : raw).toUpperCase().replace(/\s+/g, "").replace(/\/\d+$/, "");
    var m = /^([A-Z])-?(\d{3,})$/.exec(s);
    return m ? m[1] + "-" + m[2] : "";
  }

  /** One row per tracking number (strip repeats from overlapping screenshot strips). rows: [{tracking, sub_code, total}] */
  function dedupePickupItems(rows) {
    var out = [], seen = {};
    (rows || []).forEach(function (r) {
      var n = normalizeTracking(r && r.tracking), t = n ? n.tracking : "";
      if (!t) return;
      if (seen[t]) { if (!seen[t].total && num(r.total, 0)) seen[t].total = num(r.total, 0); return; }
      seen[t] = { tracking: t, sub: String(r.sub_code || "").trim(), total: Math.round(num(r.total, 0) * 100) / 100 };
      out.push(seen[t]);
    });
    return out;
  }

  /** Does what was read agree with the header? Returns a list of plain-language problems (empty = all agree). */
  function checkPickup(header, items) {
    var w = [], h = header || {};
    var count = Number(h.total_parcels) || 0, sum = Math.round(items.reduce(function (s, i) { return s + i.total; }, 0) * 100) / 100;
    if (count && items.length !== count) w.push("The page says " + count + " parcels but " + items.length + " were read" + (items.length < count ? " — a screenshot may be missing or cut off" : ""));
    if (Number(h.grand_total) > 0 && Math.abs(sum - Number(h.grand_total)) > 0.005) w.push("The items add up to $" + sum.toFixed(2) + " but the page total is $" + Number(h.grand_total).toFixed(2));
    // Sub-codes (/1…/n) can skip numbers (44 parcels may run /1…/45), so only list the unseen ones when cards are actually missing.
    var subs = {}, top = 0; items.forEach(function (i) { var m = /\/(\d+)$/.exec(i.sub); if (m) { subs[+m[1]] = true; top = Math.max(top, +m[1]); } });
    if (count && items.length < count && top) {
      var miss = []; for (var k = 1; k <= Math.max(count, top); k++) if (!subs[k]) miss.push("/" + k);
      if (miss.length) w.push("Sub-codes not seen: " + miss.slice(0, 8).join(", ") + (miss.length > 8 ? "…" : ""));
    }
    return w;
  }

  /**
   * Match pickup items to saved parcels by tracking number.
   * Returns [{ tracking, sub, total, parcelId, how: "exact"|"partial"|"none", already }]; `already` = that parcel already carries this pickup code.
   * Partial = one tracking number contains the other (>=10 digits), flagged so the user can check it.
   */
  function matchPickup(items, parcels, code) {
    return items.map(function (it) {
      var hits = parcels.filter(function (p) { return p.tracking === it.tracking; });
      var how = hits.length ? "exact" : "none";
      if (!hits.length && it.tracking.length >= 10) {
        hits = parcels.filter(function (p) { var t = String(p.tracking || ""); return t.length >= 10 && (t.indexOf(it.tracking) >= 0 || it.tracking.indexOf(t) >= 0); });
        if (hits.length) how = "partial";
      }
      var pick = hits.filter(function (p) { return p.status !== "Delivered"; })[0] || hits[0] || null;
      return { tracking: it.tracking, sub: it.sub, total: it.total, parcelId: pick ? pick.id : null, how: pick ? how : "none",
               already: !!(pick && code && pick.pickupCode === code && pick.status === "Delivered") };
    });
  }

  /**
   * Apply a reviewed pickup plan. plan = { code, date, rows: [{ tracking, sub, total, action: "set"|"new"|"skip", parcelId }] }.
   * "set": record the pickup code and NUJ fee on the parcel and mark it Delivered on the pickup date (a delivered date already saved is kept).
   * "new": add a minimal Delivered parcel (price unknown, so 0). Mutates `parcels`; returns counts and the ids touched.
   */
  function applyPickup(plan, parcels) {
    var res = { set: 0, added: 0, skipped: 0, newlyDelivered: 0, ids: [] };
    (plan.rows || []).forEach(function (r) {
      if (r.action === "set") {
        var p = parcels.filter(function (x) { return x.id === r.parcelId; })[0];
        if (!p) { res.skipped++; return; }
        if (p.status !== "Delivered") res.newlyDelivered++;
        p.pickupCode = plan.code; if (r.total > 0) p.nujCost = r.total;
        p.status = "Delivered"; if (!p.delivered && plan.date) p.delivered = plan.date;
        res.set++; res.ids.push(p.id);
      } else if (r.action === "new") {
        var id = parcels.length ? Math.max.apply(null, parcels.map(function (x) { return x.id; })) + 1 : 1;
        var d = makeDraft({ tracking: r.tracking, item: "Parcel from pickup " + plan.code + (r.sub ? " (" + r.sub + ")" : ""), status: "Delivered", delivered: plan.date,
          pickupCode: plan.code, nujCost: r.total, remark: "Added from NUJ pickup " + plan.code }, null);
        d.pickupCode = plan.code; d.nujCost = r.total;
        parcels.push(toParcel(d, id)); res.added++; res.newlyDelivered++; res.ids.push(id);
      } else res.skipped++;
    });
    return res;
  }


  // ---------- Pickup log: one small record per NUJ pickup (code, trip, date) so you can see which pickups still lack parcels ----------
  // Stored as an object keyed by code: { "L-61912": { trip, date, n, total, x } }  (n = parcels, total = fees, x = 1 when marked "not needed").
  // No names, emails or phone numbers are ever part of it.
  function cleanPickupList(list) {
    var out = [], seen = {};
    (list || []).forEach(function (e) {
      if (!e) return;
      var code = normalizePickupCode(e.code);
      if (!code) return;
      var c = { code: code, trip: String(e.trip || "").replace(/[^A-Za-z0-9\/\-]/g, "").slice(0, 32), date: M.parseDateLoose(e.date) || "",
                n: Math.max(0, Math.round(num(e.n, 0))), total: Math.max(0, Math.round(num(e.total, 0) * 100) / 100), x: e.x ? 1 : 0 };
      if (seen[code]) { var o = seen[code]; o.trip = o.trip || c.trip; o.date = o.date || c.date; o.n = o.n || c.n; o.total = o.total || c.total; o.x = o.x || c.x; return; }
      seen[code] = c; out.push(c);
    });
    return out;
  }
  function logEntries(log) { return Object.keys(log || {}).map(function (k) { return Object.assign({ code: k }, log[k]); }); }
  /** Add entries to `log` (mutates). Fills blanks, never replaces a date/trip already there; n/total take a newer non-zero value; "not needed" sticks. */
  function mergePickupLog(log, entries) {
    var res = { added: 0, updated: 0 };
    cleanPickupList(entries).forEach(function (e) {
      var cur = log[e.code], before;
      if (!cur) { log[e.code] = pickLog(e); res.added++; return; }
      before = JSON.stringify(cur);
      if (!cur.trip && e.trip) cur.trip = e.trip;
      if (!cur.date && e.date) cur.date = e.date;
      if (e.n) cur.n = e.n; if (e.total) cur.total = e.total; if (e.x) cur.x = 1;
      if (JSON.stringify(cur) !== before) res.updated++;
    });
    return res;
  }
  function pickLog(e) { var o = {}; if (e.trip) o.trip = e.trip; if (e.date) o.date = e.date; if (e.n) o.n = e.n; if (e.total) o.total = e.total; if (e.x) o.x = 1; return o; }
  /** Order-independent fingerprint, so sync notices when the log differs between devices. */
  function pickupLogKey(log) {
    return cleanPickupList(logEntries(log)).sort(function (a, b) { return a.code < b.code ? -1 : 1; })
      .map(function (e) { return [e.code, e.trip, e.date, e.n, e.total, e.x].join("~"); }).join(";");
  }
  /**
   * Rows for the Pickup page, newest first. The "database" is two sources merged by code:
   *   - the log (codes imported from the NUJ Pickup List, with trip and date), and
   *   - codes already typed on your parcels (date = the latest delivered/arrived date among them).
   * `parcels` = how many saved parcels carry the code; 0 means that pickup still needs its parcels recorded.
   */
  function pickupLogView(log, parcels) {
    var have = {}, seen = {};
    (parcels || []).forEach(function (p) {
      var c = normalizePickupCode(p.pickupCode); if (!c) return;
      var h = have[c] || (have[c] = { n: 0, date: "", total: 0 });
      h.n++; h.total += num(p.nujCost, 0); var d = M.parseDateLoose(p.delivered) || M.parseDateLoose(p.arrived) || ""; if (d > h.date) h.date = d;
    });
    var rows = cleanPickupList(logEntries(log)).map(function (e) {
      seen[e.code] = 1;
      return { code: e.code, trip: e.trip, date: e.date || (have[e.code] && have[e.code].date) || "", n: e.n, total: e.total, skipped: !!e.x, parcels: have[e.code] ? have[e.code].n : 0, branch: e.code.charAt(0), fromParcels: false };
    });
    Object.keys(have).forEach(function (c) {
      if (seen[c]) return;
      rows.push({ code: c, trip: "", date: have[c].date, n: have[c].n, total: Math.round(have[c].total * 100) / 100, skipped: false, parcels: have[c].n, branch: c.charAt(0), fromParcels: true });
    });
    return rows.sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.code < b.code ? 1 : -1); });
  }

  var api = {
    cleanPickupList: cleanPickupList, mergePickupLog: mergePickupLog, pickupLogKey: pickupLogKey, pickupLogView: pickupLogView,
    normalizePickupCode: normalizePickupCode, dedupePickupItems: dedupePickupItems, checkPickup: checkPickup, matchPickup: matchPickup, applyPickup: applyPickup,
    cleanupReport: cleanupReport,
    CATEGORIES: CATEGORIES, STATUSES: STATUSES, PLATFORMS: PLATFORMS,
    normalizeTracking: normalizeTracking, extractTrackingNumbers: extractTrackingNumbers,
    guessCategory: guessCategory, makeDraft: makeDraft,
    toParcel: toParcel, findTrackingFixes: findTrackingFixes
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ParcelParse = api;
})(typeof window !== "undefined" ? window : this);
