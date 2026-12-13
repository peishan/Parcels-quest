// Run: node tests/quests.test.js
const assert = require("assert");
const M = require("../js/model.js"); const R = require("../js/reminders.js"); const Q = require("../js/quests.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const TODAY = "2026-12-06";            // a Sunday; its week starts Mon 2026-11-30
const P = (o) => Object.assign({ id: 1, tracking: "T", platform: "Shopee", price: 10, status: "Pending", for: "San" }, o);
const ctxOf = (parcels, state, today, streak) => Q.context(parcels, state, today || TODAY, streak);
const byId = (ctx, id) => Q.list(ctx).find(q => q.id === id);

t("definitions are well-formed: unique ids, positive targets and rewards, chains ascend", () => {
  const ids = Q.DEFS.map(d => d.id); assert.strictEqual(new Set(ids).size, ids.length);
  Q.DEFS.forEach(d => { assert.ok(d.target > 0 && d.xp > 0 && d.name && d.icon && d.desc, d.id); assert.ok(["daily", "weekly", "milestone"].includes(d.tier)); });
  const chains = {}; Q.DEFS.filter(d => d.chain).forEach(d => (chains[d.chain] = chains[d.chain] || []).push(d));
  Object.values(chains).forEach(c => { for (let i = 1; i < c.length; i++) { assert.ok(c[i].target > c[i - 1].target && c[i].xp > c[i - 1].xp); } });
});
t("rollover resets daily counters each day and weekly counters each week", () => {
  const s = Q.newState(); Q.bump(s, "cleared", 2, "2026-12-01"); Q.bump(s, "eta", 3, "2026-12-01");
  Q.rollover(s, "2026-12-02"); assert.strictEqual(s.stats.d.cleared, undefined); assert.strictEqual(s.stats.w.eta, 3, "same week keeps weekly");
  Q.rollover(s, "2026-12-07"); assert.strictEqual(s.stats.w.eta, undefined, "new week (Mon 7 Dec) resets weekly");
});
t("bump adds to both the day and the week", () => {
  const s = Q.newState(); Q.bump(s, "logged", 1, TODAY); Q.bump(s, "logged", 2, TODAY);
  assert.deepStrictEqual([s.stats.d.logged, s.stats.w.logged], [3, 3]);
});
t("keys are per-period for daily/weekly and permanent for milestones", () => {
  const c = ctxOf([], Q.newState());
  assert.strictEqual(byId(c, "d_scribe").key, "d:2026-12-06:d_scribe"); assert.strictEqual(byId(c, "w_review").key, "w:2026-11-30:w_review"); assert.strictEqual(byId(c, "hoard_1").key, "m:hoard_1");
});
t("progress comes from the data: landed counts only this week, platforms are distinct, charted counts estimates", () => {
  const ps = [P({ id: 1, status: "Delivered", delivered: "2026-12-01" }), P({ id: 2, status: "Delivered", delivered: "2026-11-29" }), P({ id: 3, status: "Delivered", delivered: "2026-12-06" }),
    P({ id: 4, platform: "TikTok", expected: "2026-12-10" }), P({ id: 5, platform: "Temu" })];
  const c = ctxOf(ps, Q.newState());
  assert.strictEqual(byId(c, "w_landing").progress, 2, "Sat 29 Nov is last week");
  assert.strictEqual(byId(c, "landed_1").progress, 3); assert.strictEqual(byId(c, "explorer_1").progress, 3); assert.strictEqual(byId(c, "charted_1").progress, 1); assert.strictEqual(byId(c, "hoard_1").progress, 5);
});
t("tide quests follow the weekly streak", () => {
  const c = ctxOf([], Q.newState(), TODAY, { current: 3, thisWeekDone: true });
  assert.strictEqual(byId(c, "w_tide").done, true); assert.strictEqual(byId(c, "tide_1").done, true); assert.strictEqual(byId(c, "tide_1").progress, 2, "capped at the target"); assert.strictEqual(byId(c, "tide_2"), undefined, "next step appears after claiming");
});
t("a milestone chain shows only its next unclaimed step", () => {
  const ps = Array.from({ length: 60 }, (_, i) => P({ id: i + 1, tracking: "T" + i }));
  const s = Q.newState(); let c = ctxOf(ps, s);
  assert.strictEqual(Q.list(c).filter(q => q.chain === "hoard").length, 1); assert.strictEqual(byId(c, "hoard_1").done, true);
  assert.ok(Q.claim(s, byId(c, "hoard_1"), 1).ok);
  c = ctxOf(ps, s); const next = Q.list(c).find(q => q.chain === "hoard"); assert.strictEqual(next.id, "hoard_2"); assert.strictEqual(next.done, true);
  assert.ok(Q.claim(s, next, 2).ok); c = ctxOf(ps, s); assert.strictEqual(Q.list(c).find(q => q.chain === "hoard").id, "hoard_3");
});
t("claiming works once, only when done, and flags chests", () => {
  const s = Q.newState(); const c0 = ctxOf([], s);
  assert.strictEqual(Q.claim(s, byId(c0, "d_scribe"), 1).ok, false, "not done");
  Q.bump(s, "logged", 1, TODAY); const c = ctxOf([], s); const q = byId(c, "d_scribe");
  const r = Q.claim(s, q, 5); assert.deepStrictEqual([r.ok, r.xp, r.chest], [true, 15, false]);
  assert.strictEqual(Q.claim(s, q, 6).ok, false, "second claim refused"); assert.strictEqual(byId(ctxOf([], s), "d_scribe").claimed, true);
  const ps = [P({ id: 1, status: "Delivered", delivered: "2026-12-01" }), P({ id: 2, status: "Delivered", delivered: "2026-12-02" }), P({ id: 3, status: "Delivered", delivered: "2026-12-03" })];
  const land = byId(ctxOf(ps, s), "w_landing"); assert.ok(land.done && land.chest); assert.strictEqual(Q.claim(s, land, 7).chest, true);
});
t("daily and weekly quests reappear in their next period (new key, claimable again)", () => {
  const s = Q.newState(); Q.bump(s, "logged", 1, TODAY); Q.claim(s, byId(ctxOf([], s), "d_scribe"), 1);
  const tomorrow = byId(ctxOf([], s, "2026-12-07"), "d_scribe"); assert.strictEqual(tomorrow.claimed, false); assert.strictEqual(tomorrow.progress, 0);
});
t("chests: only claimed chest quests give one, each opens once, and the relic matches the roll", () => {
  const s = Q.newState(); Q.bump(s, "reviews", 1, TODAY); const q = byId(ctxOf([], s), "w_review"); Q.claim(s, q, 1);
  assert.deepStrictEqual(Q.pendingChests(s), [q.key]);
  const rel = Q.openChest(s, q.key, 0.0, 0.0); assert.strictEqual(rel.r, "common");
  assert.strictEqual(Q.openChest(s, q.key, 0.9, 0.9), null, "already opened"); assert.deepStrictEqual(Q.pendingChests(s), []);
  assert.strictEqual(Q.openChest(s, "d:x:nope", 0, 0), null, "no such chest");
  const col = Q.collection(s); assert.deepStrictEqual([col.owned, col.total, col.counts[rel.id]], [1, Q.RELICS.length, 1]);
});
t("relic rolls respect the rarity weights at the boundaries", () => {
  assert.strictEqual(Q.rollRelic(0.0, 0).r, "common"); assert.strictEqual(Q.rollRelic(0.59, 0).r, "common"); assert.strictEqual(Q.rollRelic(0.60, 0).r, "uncommon");
  assert.strictEqual(Q.rollRelic(0.84, 0).r, "uncommon"); assert.strictEqual(Q.rollRelic(0.85, 0).r, "rare"); assert.strictEqual(Q.rollRelic(0.95, 0).r, "epic"); assert.strictEqual(Q.rollRelic(0.9999, 0.99).r, "legendary");
  assert.strictEqual(Q.rollRelic(0.9999, 0.0).id, Q.RELICS.filter(r => r.r === "legendary")[0].id);
  Q.RARITY_ORDER.forEach(k => assert.ok(Q.RELICS.some(r => r.r === k), "relics for " + k));
  const w = Q.RARITY_ORDER.reduce((a, k) => a + Q.RARITY[k].weight, 0); assert.strictEqual(w, 100);
});
t("arcade: 3 full-pay wins per game per day, then 25%, and a daily cap across all games", () => {
  const s = Q.newState(); const g = (game, xp, d = TODAY) => Q.arcadeAward(s, game, xp, d);
  assert.strictEqual(g("matcher", 30).granted, 30); assert.strictEqual(g("matcher", 30).granted, 30); assert.strictEqual(g("matcher", 30).granted, 30);
  const fourth = g("matcher", 30); assert.deepStrictEqual([fourth.granted, fourth.reduced], [7, true], "30 * 25% = 7");
  assert.strictEqual(g("sorter", 50).granted, 50, "another game is unaffected");
  assert.strictEqual(s.arcade.xp, 90 + 7 + 50);
  const capped = g("hunter", 40); assert.deepStrictEqual([capped.granted, capped.capped], [3, true], "only 3 XP of room left under the 150 cap"); assert.strictEqual(g("decoder", 25).granted, 0);
  assert.strictEqual(g("decoder", 25, "2026-12-07").granted, 25, "new day, fresh allowance");
});
t("arcade remembers which games were played and best scores (so 'Arcade Regular' needs all four)", () => {
  const s = Q.newState(); ["sorter", "matcher", "hunter"].forEach(x => Q.arcadeAward(s, x, 10, TODAY, x === "hunter" ? 900 : undefined));
  assert.strictEqual(byId(ctxOf([], s), "m_arcade_all").progress, 3); assert.strictEqual(s.arcade.best.hunter, 900);
  Q.arcadeAward(s, "hunter", 10, TODAY, 500); assert.strictEqual(s.arcade.best.hunter, 900, "best score keeps the highest");
  Q.arcadeAward(s, "decoder", 10, TODAY); const q = byId(ctxOf([], s), "m_arcade_all"); assert.ok(q.done && q.chest);
});
t("parcel loot rarity: price thresholds for small collections, percentiles for big ones", () => {
  assert.deepStrictEqual([10, 50, 150, 400, 900].map(p => Q.rarityOfPrice(p, [1, 2, 3])), ["common", "uncommon", "rare", "epic", "legendary"]);
  const prices = Array.from({ length: 100 }, (_, i) => i + 1);          // 1..100
  assert.strictEqual(Q.rarityOfPrice(30, prices), "common"); assert.strictEqual(Q.rarityOfPrice(60, prices), "uncommon"); assert.strictEqual(Q.rarityOfPrice(85, prices), "rare");
  assert.strictEqual(Q.rarityOfPrice(97, prices), "epic"); assert.strictEqual(Q.rarityOfPrice(100, prices), "legendary");
});
t("party stats: parcels per hero, landed, spend (excluding cancelled/refunded), KW Liang's assists, hero levels", () => {
  const ps = [P({ id: 1, for: "Aisyah", status: "Delivered", price: 100, boughtBy: "KW Liang" }), P({ id: 2, for: "Aisyah", status: "Cancelled", price: 50, boughtBy: "KW Liang" }), P({ id: 3, for: "Joel", price: 20, boughtBy: "San" }), P({ id: 4, for: "San", status: "Delivered", price: 5 })];
  const by = {}; Q.partyStats(ps).forEach(h => (by[h.id] = h));
  assert.deepStrictEqual(Object.keys(by), ["San", "Joel", "Aisyah", "KW Liang"]);
  assert.deepStrictEqual([by.Aisyah.forCount, by.Aisyah.landed, by.Aisyah.spent], [2, 1, 100]); assert.strictEqual(by["KW Liang"].assists, 2); assert.strictEqual(by["KW Liang"].forCount, 0);
  assert.strictEqual(by.Joel.assists, 0); assert.strictEqual(by.San.assists, 1); assert.deepStrictEqual([by.San.level, by.San.toNext], [1, 9]);
  const big = Array.from({ length: 25 }, (_, i) => P({ id: i, for: "San", status: "Delivered" })); assert.deepStrictEqual([Q.partyStats(big)[0].level, Q.partyStats(big)[0].toNext], [3, 5]);
});
t("merging two devices: claims and opened chests only grow, so nothing can be claimed or opened twice", () => {
  const a = Q.newState(), b = Q.newState();
  a.claimed["m:hoard_1"] = { t: 5, c: 0 }; b.claimed["m:hoard_1"] = { t: 9, c: 0 }; b.claimed["w:x:w_review"] = { t: 7, c: 1 }; b.opened["w:x:w_review"] = "r_badge"; b.arcade.played.sorter = 1; b.arcade.best.sorter = 5;
  const m = Q.mergeState(a, b); assert.deepStrictEqual(Object.keys(m.claimed).sort(), ["m:hoard_1", "w:x:w_review"]); assert.strictEqual(m.claimed["m:hoard_1"].t, 5, "first claim kept");
  assert.strictEqual(m.opened["w:x:w_review"], "r_badge"); assert.deepStrictEqual(Q.pendingChests(m), []); assert.strictEqual(m.arcade.played.sorter, 1); assert.strictEqual(m.arcade.best.sorter, 5);
  assert.deepStrictEqual(Object.keys(a.claimed), ["m:hoard_1"], "inputs are not mutated");
});
console.log("\n" + n + " tests passed");
