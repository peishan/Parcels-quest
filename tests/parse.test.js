// Run: node tests/parse.test.js
const assert = require("assert");
const fs = require("fs");
const P = require("../js/parse.js");

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("SPXMY… is already the full tracking", () => {
  const r = P.normalizeTracking("SPXMY069928741046");
  assert.deepStrictEqual([r.tracking, r.platform, r.complete], ["SPXMY069928741046", "Shopee", true]);
});
t("MY…U followed by SPX tail is trimmed to MY…U (screenshot example)", () => {
  const r = P.normalizeTracking("MY265518180161USPXLM102...");
  assert.deepStrictEqual([r.tracking, r.platform, r.complete, r.cut], ["MY265518180161U", "Shopee", true, true]);
});
t("trailing letter varies and is kept", () => {
  assert.strictEqual(P.normalizeTracking("MY264522628156TSPXLM10152651").tracking, "MY264522628156T");
  assert.strictEqual(P.normalizeTracking("MY260988669442N").tracking, "MY260988669442N");
});
t("MY…digits followed directly by SPX does not swallow the S", () => {
  assert.strictEqual(P.normalizeTracking("MY2655181801610SPXLM102").tracking, "MY2655181801610");
});
t("bare truncated MY number is flagged incomplete", () => {
  assert.strictEqual(P.normalizeTracking("MY26551818…").complete, false);
});
t("TikTok and Lazada formats", () => {
  assert.strictEqual(P.normalizeTracking("680053989206318").platform, "TikTok");
  assert.strictEqual(P.normalizeTracking("649149555250").platform, "Lazada");
});
t("extract from messy pasted text", () => {
  const txt = "ship: MY265518180161USPXLM102…\n680053989206318, 680053989206318 and spxmy069928741046; 649149555250";
  assert.deepStrictEqual(P.extractTrackingNumbers(txt).map(x => x.tracking),
    ["MY265518180161U", "680053989206318", "SPXMY069928741046", "649149555250"]);
});
t("SPXMY is not also extracted as MY…", () => {
  assert.deepStrictEqual(P.extractTrackingNumbers("SPXMY069928741046").map(x => x.tracking), ["SPXMY069928741046"]);
});
t("draft: Shopee screenshot example", () => {
  const d = P.makeDraft({ tracking: "MY265518180161USPXLM102...", platform: "Shopee",
    item: "PUTEH EDITION LUXE 1KG - PE LUXE 1 BOTOL", qty: 10, price: "RM504.60",
    category: "Health Care", status: "Delivered", boughtBy: "San", order_date: "", delivered_date: "07-11-2026 14:15", promise_date: "15-11-2026" }, []);
  assert.strictEqual(d.tracking, "MY265518180161U");
  assert.strictEqual(d.price, 504.6);
  assert.strictEqual(d.status, "Delivered");
  assert.strictEqual(d.delivered, "2026-11-07");
  assert.strictEqual(d.expected, "2026-11-15");
  assert.strictEqual(d.boughtBy, "San");
  assert.ok(!("receiver" in d));
  assert.strictEqual(d.dupOf, null);
});
t("draft: TikTok receipt example, duplicate detection", () => {
  const existing = [{ id: 7, tracking: "680053989206318" }];
  const d = P.makeDraft({ tracking: "680053989206318", item: "5pek Latte Hazelnut (30hari) HELLOFIT Coffee",
    qty: 2, price: 236.3, boughtBy: "KW Liang", order_date: "24 October 2026, 12:17", "for": "Joel" }, existing);
  assert.strictEqual(d.platform, "TikTok");
  assert.strictEqual(d.category, "Health Care");
  assert.strictEqual(d.status, "Pending");
  assert.strictEqual(d.dupOf, 7);
  assert.strictEqual(d.ordered, "2026-10-24");
  assert.strictEqual(d.boughtBy, "KW Liang");
  assert.strictEqual(d["for"], "Joel");
  const p = P.toParcel(d, 99);
  assert.ok(!("receiver" in p) && p.ordered === "2026-10-24" && p.boughtBy === "KW Liang" && !("arrived" in p));
});
t("Shopee Direct and Temu are accepted platforms and keep an unrecognised tracking format as typed", () => {
  const d = P.makeDraft({ tracking: "TEMU-ABC123XYZ", platform: "Temu", item: "Phone case" }, []);
  assert.strictEqual(d.platform, "Temu"); assert.strictEqual(d.tracking, "TEMU-ABC123XYZ");
  assert.strictEqual(P.makeDraft({ tracking: "SPXMY123456789012", platform: "Shopee Direct" }, []).platform, "Shopee Direct");
});
t("estimated delivery range from a purchase screenshot; guaranteed-by date extends the window", () => {
  const d = P.makeDraft({ tracking: "680053989206318", estimated_from: "2026-11-12", estimated_to: "2026-11-18" }, []);
  assert.deepStrictEqual([d.expected, d.expectedEnd], ["2026-11-12", "2026-11-18"]);
  const single = P.makeDraft({ tracking: "680053989206318", estimated_from: "2026-11-15", estimated_to: "2026-11-15" }, []);
  const parcel = P.toParcel(single, 1);
  assert.deepStrictEqual([parcel.expected, "expectedEnd" in parcel], ["2026-11-15", false], "single date has no end");
  const voucher = P.makeDraft({ tracking: "680053989206318", estimated_from: "2026-11-12", estimated_to: "2026-11-14", promise_date: "15-11-2026" }, []);
  assert.strictEqual(voucher.expectedEnd, "2026-11-15");
  const onlyPromise = P.toParcel(P.makeDraft({ tracking: "680053989206318", promise_date: "15-11-2026" }, []), 2);
  assert.deepStrictEqual([onlyPromise.expected, "expectedEnd" in onlyPromise], ["2026-11-15", false]);
});
t("unknown buyer/for fall back to defaults (never invented names)", () => {
  const d = P.makeDraft({ tracking: "680053989206318", boughtBy: "someone", "for": "x" }, []);
  assert.strictEqual(d.boughtBy, "San"); assert.strictEqual(d["for"], "Aisyah");
});
t("SPXMY and MY…U are never treated as the same parcel", () => {
  const d = P.makeDraft({ tracking: "MY069928741046" }, [{ id: 1, tracking: "SPXMY069928741046" }]);
  assert.strictEqual(d.dupOf, null);
});
t("findTrackingFixes trims stray SPX tails on Shopee rows only", () => {
  const f = P.findTrackingFixes([
    { id: 1, platform: "Shopee", tracking: "MY264522628156TSPXLM10152651" },
    { id: 2, platform: "Shopee", tracking: "SPXMY069928741046" },
    { id: 3, platform: "Shopee", tracking: "MY260988669442N" },
    { id: 4, platform: "TikTok", tracking: "680053989206318" }]);
  assert.deepStrictEqual(f.map(x => [x.id, x.to]), [[1, "MY264522628156T"]]);
});
t("every tracking format in a realistic synthetic dataset round-trips with the right platform", () => {
  const { makeParcels } = require("./fixture.js");
  const parcels = makeParcels(214);
  assert.strictEqual(parcels.length, 214);
  assert.deepStrictEqual(P.findTrackingFixes(parcels), []);
  const kinds = new Set(parcels.map(p => /^SPXMY/.test(p.tracking) ? "spxmy" : /^MY/.test(p.tracking) ? "my" : /^680/.test(p.tracking) ? "tiktok" : /^649/.test(p.tracking) ? "lazada" : "other"));
  ["spxmy", "my", "tiktok", "lazada", "other"].forEach(k => assert.ok(kinds.has(k), "fixture lacks " + k));
  parcels.forEach(p => {
    const r = P.normalizeTracking(p.tracking);
    assert.strictEqual(r.tracking, p.tracking, p.tracking);
    if (r.platform) assert.strictEqual(r.platform, p.platform, "platform for " + p.tracking);
  });
});
t("cleanup report: only screenshots whose parcels are all registered are safe to delete", () => {
  const files = [{ name: "a.jpg", status: "ok" }, { name: "b.jpg", status: "ok" }, { name: "c.jpg", status: "error", error: "rate limited" }, { name: "d.jpg", status: "empty" }, { name: "e.jpg", status: "ok" }, { name: "f.jpg", status: "ok" }];
  const drafts = [
    { sources: ["a.jpg"], include: true, registered: true },                       // registered now
    { sources: ["b.jpg", "e.jpg"], include: true, registered: true },              // one parcel seen in two screenshots
    { sources: ["e.jpg"], include: false, registered: false },                     // e also has a parcel the user unticked
    { sources: ["f.jpg"], include: false, registered: false, dupOf: 12 }           // already in the app -> safe even if skipped
  ];
  const r = P.cleanupReport(files, drafts);
  assert.deepStrictEqual(r.safe, ["a.jpg", "b.jpg", "f.jpg"]);
  assert.deepStrictEqual(r.keep.map(k => k.name), ["c.jpg", "d.jpg", "e.jpg"]);
  assert.ok(/rate limited/.test(r.keep[0].reason) && /no parcel was found/.test(r.keep[1].reason) && /1 parcel from it was not registered/.test(r.keep[2].reason));
  assert.deepStrictEqual(P.cleanupReport([], []), { safe: [], keep: [] });
  assert.deepStrictEqual(P.cleanupReport([{ name: "x.jpg", status: "ok" }], []).keep[0].name, "x.jpg", "a file with no parcels at all is never called safe");
});
t("pickup codes are normalised", () => {
  assert.strictEqual(P.normalizePickupCode("l-61632"), "L-61632");
  assert.strictEqual(P.normalizePickupCode(" L 61632 "), "L-61632");
  assert.strictEqual(P.normalizePickupCode("L-61632/4"), "L-61632");
  assert.strictEqual(P.normalizePickupCode("hello"), "");
  assert.strictEqual(P.normalizePickupCode(""), "");
});
t("pickup items: overlapping screenshot strips are de-duplicated by tracking number", () => {
  const rows = P.dedupePickupItems([{ tracking: "680000000000001", sub_code: "L-1/1", total: 10 }, { tracking: "680000000000001", sub_code: "L-1/1", total: 10 },
    { tracking: " 680 000 000 000 002 ", sub_code: "L-1/2", total: 5 }, { tracking: "", sub_code: "x", total: 1 }]);
  assert.deepStrictEqual(rows.map(r => [r.tracking, r.total]), [["680000000000001", 10], ["680000000000002", 5]]);
});
t("pickup check: flags a wrong count, a wrong total and a missing card", () => {
  const items = [1, 2, 3].map(n => ({ tracking: "68000000000000" + n, sub: "L-9/" + n, total: 10 }));
  assert.deepStrictEqual(P.checkPickup({ total_parcels: 3, grand_total: 30 }, items), []);
  assert.ok(/page says 4 parcels but 3 were read/.test(P.checkPickup({ total_parcels: 4, grand_total: 30 }, items)[0]));
  const gappy = [1, 2, 4].map(n => ({ tracking: "68000000000000" + n, sub: "L-9/" + n, total: 10 }));   // 3 parcels numbered /1 /2 /4: a gap in numbering is not a problem
  assert.deepStrictEqual(P.checkPickup({ total_parcels: 3, grand_total: 30 }, gappy), []);
  assert.ok(P.checkPickup({ total_parcels: 3, grand_total: 31 }, items).some(w => /add up to \$30\.00 but the page total is \$31\.00/.test(w)));
  assert.ok(P.checkPickup({ total_parcels: 4, grand_total: 0 }, items.slice(0, 2).concat([{ tracking: "680000000000009", sub: "L-9/4", total: 1 }])).some(w => /Sub-codes not seen: \/3/.test(w)));
});
t("pickup match + apply: exact, partial, unmatched; code, fee and delivered date are set; delivered date is kept", () => {
  const parcels = [
    { id: 1, tracking: "680000000000001", status: "Pending", pickupCode: "", nujCost: 0 },
    { id: 2, tracking: "680000000000002", status: "Delivered", delivered: "2026-06-30", pickupCode: "", nujCost: 0 },
    { id: 3, tracking: "680000000000003", status: "Pending", pickupCode: "L-9", nujCost: 0 }];
  const items = P.dedupePickupItems([{ tracking: "680000000000001", sub_code: "L-9/1", total: 8 }, { tracking: "680000000000002", sub_code: "L-9/2", total: 5 },
    { tracking: "649000000099", sub_code: "L-9/3", total: 6 }, { tracking: "999680000000000003", sub_code: "L-9/4", total: 2 }]);
  const m = P.matchPickup(items, parcels, "L-9");
  assert.deepStrictEqual(m.map(r => [r.parcelId, r.how]), [[1, "exact"], [2, "exact"], [null, "none"], [3, "partial"]]);
  const plan = { code: "L-9", date: "2026-07-06", rows: m.map(r => Object.assign({}, r, { action: r.parcelId ? "set" : "new" })) };
  const res = P.applyPickup(plan, parcels);
  assert.deepStrictEqual([res.set, res.added, res.newlyDelivered], [3, 1, 3]);   // parcel 2 was already Delivered -> not counted as newly delivered
  assert.deepStrictEqual([parcels[0].status, parcels[0].delivered, parcels[0].pickupCode, parcels[0].nujCost], ["Delivered", "2026-07-06", "L-9", 8]);
  assert.strictEqual(parcels[1].delivered, "2026-06-30", "an existing delivered date is kept");
  const nw = parcels[3];
  assert.deepStrictEqual([nw.id, nw.tracking, nw.platform, nw.status, nw.delivered, nw.pickupCode, nw.nujCost], [4, "649000000099", "Lazada", "Delivered", "2026-07-06", "L-9", 6]);
  assert.strictEqual(P.applyPickup({ code: "L-9", date: "", rows: [{ action: "skip" }, { action: "set", parcelId: 999 }] }, parcels).skipped, 2);
  assert.ok(P.matchPickup(items.slice(0, 1), parcels, "L-9")[0].already, "a parcel already carrying this code and delivered is reported as already done");
});
t("pickup log: list entries are cleaned, merged without overwriting, fingerprinted and compared with saved parcels", () => {
  const log = {};
  const r1 = P.mergePickupLog(log, [{ code: "s-64457", trip: "S/2026-08-13/259", date: "2026-08-20" }, { code: "L-64383", trip: "L/2026-08-13/259", date: "2026-08-19" },
    { code: "S-64457", trip: "", date: "" }, { code: "junk", trip: "x", date: "2026-01-01" }, { code: "L-61912", trip: "L/2026-07-06/252 ", date: "2026-07-11" }]);
  assert.deepStrictEqual([r1.added, r1.updated, Object.keys(log).sort()], [3, 0, ["L-61912", "L-64383", "S-64457"]]);
  assert.strictEqual(log["L-61912"].trip, "L/2026-07-06/252", "stray characters trimmed");
  // a later import fills blanks and counts, but never replaces a date already there
  const r2 = P.mergePickupLog(log, [{ code: "L-61912", date: "2030-01-01", n: 44, total: 501 }, { code: "S-64457", date: "2026-08-20" }]);
  assert.deepStrictEqual([r2.added, r2.updated, log["L-61912"].date, log["L-61912"].n, log["L-61912"].total], [0, 1, "2026-07-11", 44, 501]);
  const k1 = P.pickupLogKey(log), rev = {}; Object.keys(log).reverse().forEach(c => rev[c] = log[c]);
  assert.strictEqual(P.pickupLogKey(rev), k1, "order does not matter");
  P.mergePickupLog(log, [{ code: "S-64457", x: 1 }]); assert.notStrictEqual(P.pickupLogKey(log), k1, "marking one 'not needed' changes the fingerprint");
  const view = P.pickupLogView(log, [{ pickupCode: "L-61912" }, { pickupCode: "l-61912" }, { pickupCode: "" },
    { pickupCode: "S-5555", delivered: "2026-09-01", nujCost: 4 }, { pickupCode: "S-5555", arrived: "2026-09-03", nujCost: 6 }]);   // S-5555 was only ever typed on parcels
  assert.deepStrictEqual(view.map(v => [v.code, v.date, v.parcels, v.skipped, v.fromParcels]),
    [["S-5555", "2026-09-03", 2, false, true], ["S-64457", "2026-08-20", 0, true, false], ["L-64383", "2026-08-19", 0, false, false], ["L-61912", "2026-07-11", 2, false, false]]);
  assert.deepStrictEqual([view[0].n, view[0].total], [2, 10], "parcel count and fees come from the parcels");
  assert.strictEqual(P.pickupLogKey(null), ""); assert.deepStrictEqual(P.pickupLogView(undefined, []), []);
});
console.log("\n" + n + " tests passed");
