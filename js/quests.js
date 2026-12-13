// Parcel Quest — the RPG layer: quests, rewards, chests, relics, party and loot rarity.
// Pure functions (no DOM, no storage); all state is one plain object kept in the sync meta. Unit-tested: `node tests/quests.test.js`.
(function (root) {
  "use strict";
  var M = root.ParcelModel || (typeof require === "function" ? require("./model.js") : null);
  var R = root.ParcelReminders || (typeof require === "function" ? require("./reminders.js") : null);

  // ------------------------------------------------------------------ the party (class names are playful placeholders — edit freely)
  var HEROES = [
    { id: "San",      name: "San",      emoji: "📖", cls: "Ledger Sage",    color: "#a78bfa", blurb: "Keeps the books balanced." },
    { id: "Joel",     name: "Joel",     emoji: "🛡️", cls: "Shieldbearer",   color: "#60a5fa", blurb: "Holds the line." },
    { id: "Aisyah",   name: "Aisyah",   emoji: "👑", cls: "Merchant Queen", color: "#f472b6", blurb: "Never misses a sale." },
    { id: "KW Liang", name: "KW Liang", emoji: "🏹", cls: "Scout",          color: "#4ade80", blurb: "Spots the deals from the high ground. Snowball 🐇 tags along." }
  ];

  // ------------------------------------------------------------------ relics (cosmetic collection from chests)
  var RARITY = {
    common:    { label: "Common",    weight: 60, color: "#9ca3af" },
    uncommon:  { label: "Uncommon",  weight: 25, color: "#4ade80" },
    rare:      { label: "Rare",      weight: 10, color: "#60a5fa" },
    epic:      { label: "Epic",      weight: 4,  color: "#c084fc" },
    legendary: { label: "Legendary", weight: 1,  color: "#fbbf24" }
  };
  var RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"];
  var RELICS = [
    { id: "r_badge",    n: "Rusty Courier Badge",     e: "🏅", r: "common" },
    { id: "r_twine",    n: "Ball of Packing Twine",   e: "🧶", r: "common" },
    { id: "r_tape",     n: "Roll of Mighty Tape",     e: "📼", r: "common" },
    { id: "r_boots",    n: "Well-Worn Delivery Boots", e: "🥾", r: "common" },
    { id: "r_map",      n: "Crumpled Route Map",      e: "🗺️", r: "common" },
    { id: "r_cup",      n: "Chipped Kopi Mug",        e: "☕", r: "common" },
    { id: "r_pen",      n: "Dented Pen of Receipts",  e: "🖊️", r: "uncommon" },
    { id: "r_lantern",  n: "Lantern of the Last Mile", e: "🏮", r: "uncommon" },
    { id: "r_scale",    n: "Brass Parcel Scale",      e: "⚖️", r: "uncommon" },
    { id: "r_compass",  n: "Compass of Courier Winds", e: "🧭", r: "uncommon" },
    { id: "r_stamp",    n: "Stamp of Approval",       e: "📮", r: "uncommon" },
    { id: "r_hat",      n: "Pointy Merchant Hat",     e: "🎩", r: "uncommon" },
    { id: "r_ledger",   n: "Ledger of Small Wonders", e: "📒", r: "rare" },
    { id: "r_key",      n: "Key to the Pickup Locker", e: "🗝️", r: "rare" },
    { id: "r_cloak",    n: "Cloak of Free Shipping",  e: "🧥", r: "rare" },
    { id: "r_ring",     n: "Ring of Voucher Luck",    e: "💍", r: "rare" },
    { id: "r_bell",     n: "Doorbell of Good Tidings", e: "🔔", r: "rare" },
    { id: "r_quill",    n: "Quill of Perfect Totals", e: "🪶", r: "epic" },
    { id: "r_hourglass", n: "Hourglass of Patient Waiting", e: "⏳", r: "epic" },
    { id: "r_crown",    n: "Crown of the 11.11 Champion", e: "👑", r: "epic" },
    { id: "r_shield",   n: "Shield of No-Impulse-Buys", e: "🛡️", r: "epic" },
    { id: "r_chest",    n: "Chest of Infinite Bubble Wrap", e: "🎁", r: "legendary" },
    { id: "r_star",     n: "Star of the Never-Late Courier", e: "🌟", r: "legendary" },
    { id: "r_dragon",   n: "Dragon Who Guards the Sale Cart", e: "🐉", r: "legendary" }
  ];

  // ------------------------------------------------------------------ quest definitions
  // metric kinds: "d:<kind>" / "w:<kind>" read the day/week counters bumped by the app; others read the data itself.
  function D(id, name, icon, desc, kind, target, xp, extra) { return Object.assign({ id: id, tier: "daily", name: name, icon: icon, desc: desc, metric: "d:" + kind, target: target, xp: xp }, extra || {}); }
  function W(id, name, icon, desc, metric, target, xp, extra) { return Object.assign({ id: id, tier: "weekly", name: name, icon: icon, desc: desc, metric: metric, target: target, xp: xp }, extra || {}); }
  function chain(chainId, name, icon, descFn, metric, targets, xps, chestFrom) {
    return targets.map(function (t, i) {
      return { id: chainId + "_" + (i + 1), chain: chainId, step: i + 1, steps: targets.length, tier: "milestone", name: name + " " + roman(i + 1), icon: icon, desc: descFn(t), metric: metric, target: t, xp: xps[i], chest: i + 1 >= (chestFrom || 99) };
    });
  }
  function roman(n) { return ["", "I", "II", "III", "IV", "V", "VI", "VII"][n] || String(n); }

  var DEFS = [].concat(
    [
      D("d_errand", "Errand Runner", "🏃", "Clear 2 reminders or errands", "cleared", 2, 20),
      D("d_scribe", "Quill & Ledger", "🪶", "Log or import a parcel", "logged", 1, 15),
      D("d_arcade", "Arcade Break", "🎮", "Win a round in the arcade", "arcade", 1, 10)
    ],
    [
      W("w_landing", "Landing Party", "⚓", "Land 3 parcels this week", "landed", 3, 60, { chest: true }),
      W("w_cartographer", "Cartographer", "🗺️", "Chart 5 estimated delivery dates", "w:eta", 5, 60),
      W("w_raid", "Pickup Raid", "🏴‍☠️", "Collect 3 parcels on pickup runs", "w:runParcels", 3, 50),
      W("w_review", "Ledger Night", "📖", "Review your week", "w:reviews", 1, 40, { chest: true }),
      W("w_tide", "Tide-Turner", "🌊", "Keep your weekly tide streak alive", "tideDone", 1, 30),
      W("w_arcade", "Arcade Night", "🕹️", "Win 3 arcade rounds this week", "w:arcade", 3, 40)
    ],
    chain("hoard", "Hoard", "💰", function (t) { return "Log " + t + " parcels in total"; }, "total", [10, 50, 100, 250, 500, 1000], [50, 100, 150, 250, 400, 700], 3),
    chain("landed", "Landing Legend", "🚢", function (t) { return "Land " + t + " parcels in total"; }, "deliveredTotal", [10, 50, 150, 300, 600], [50, 100, 200, 300, 500], 3),
    chain("tide", "Tide Rider", "🌊", function (t) { return "Keep a " + t + "-week tide streak"; }, "streak", [2, 4, 8, 12, 26], [40, 80, 150, 250, 500], 3),
    chain("explorer", "Realm Explorer", "🧭", function (t) { return "Order from " + t + " different platforms"; }, "platforms", [3, 5], [60, 150], 2),
    chain("charted", "Master Cartographer", "📐", function (t) { return "Chart " + t + " parcels with estimated dates"; }, "charted", [10, 50, 150], [40, 100, 250], 3),
    [{ id: "m_arcade_all", tier: "milestone", name: "Arcade Regular", icon: "🎲", desc: "Play all 4 mini-games", metric: "arcadePlayed", target: 4, xp: 80, chest: true }]
  );

  // ------------------------------------------------------------------ state
  function newState() { return { stats: { d: { date: "" }, w: { week: "" } }, claimed: {}, opened: {}, arcade: { day: "", xp: 0, plays: {}, played: {}, best: {} } }; }
  function ensure(state) {
    state.stats = state.stats || {}; state.stats.d = state.stats.d || { date: "" }; state.stats.w = state.stats.w || { week: "" };
    state.claimed = state.claimed || {}; state.opened = state.opened || {};
    state.arcade = state.arcade || {}; var a = state.arcade; a.plays = a.plays || {}; a.played = a.played || {}; a.best = a.best || {}; if (typeof a.xp !== "number") a.xp = 0; if (!a.day) a.day = "";
    return state;
  }
  /** Reset daily / weekly counters when the day / week changes. */
  function rollover(state, today) {
    ensure(state);
    if (state.stats.d.date !== today) state.stats.d = { date: today };
    var wk = R.weekStart(today);
    if (state.stats.w.week !== wk) state.stats.w = { week: wk };
    if (state.arcade.day !== today) { state.arcade.day = today; state.arcade.xp = 0; state.arcade.plays = {}; }
    return state;
  }
  function bump(state, kind, n, today) {
    rollover(state, today);
    n = n == null ? 1 : n;
    state.stats.d[kind] = (state.stats.d[kind] || 0) + n;
    state.stats.w[kind] = (state.stats.w[kind] || 0) + n;
  }

  // ------------------------------------------------------------------ progress
  function weekRange(today) { var s = R.weekStart(today); return [s, M.addDays(s, 6)]; }
  function context(parcels, state, today, streak) {
    rollover(state, today);
    var wr = weekRange(today), plats = {}, delivered = 0, landed = 0, charted = 0;
    parcels.forEach(function (p) {
      if (p.platform) plats[p.platform] = 1;
      if (p.status === "Delivered") { delivered++; if (p.delivered && p.delivered >= wr[0] && p.delivered <= wr[1]) landed++; }
      if (p.expected) charted++;
    });
    return { parcels: parcels, state: state, today: today, week: wr[0],
      m: { total: parcels.length, deliveredTotal: delivered, landed: landed, platforms: Object.keys(plats).length, charted: charted,
           streak: (streak && streak.current) || 0, tideDone: streak && streak.thisWeekDone ? 1 : 0,
           arcadePlayed: Object.keys(state.arcade.played).length } };
  }
  function progressOf(def, ctx) {
    var mt = def.metric;
    if (mt.indexOf("d:") === 0) return ctx.state.stats.d[mt.slice(2)] || 0;
    if (mt.indexOf("w:") === 0) return ctx.state.stats.w[mt.slice(2)] || 0;
    return ctx.m[mt] || 0;
  }
  function keyOf(def, ctx) { return def.tier === "daily" ? "d:" + ctx.today + ":" + def.id : def.tier === "weekly" ? "w:" + ctx.week + ":" + def.id : "m:" + def.id; }

  /** Every quest with its progress; milestone chains show only their next unclaimed step (plus nothing once finished). */
  function list(ctx) {
    var out = [], seenChain = {};
    DEFS.forEach(function (def) {
      var key = keyOf(def, ctx), claimed = !!ctx.state.claimed[key];
      if (def.chain) { if (claimed) return; if (seenChain[def.chain]) return; seenChain[def.chain] = 1; }
      var prog = Math.min(progressOf(def, ctx), def.target);
      out.push({ key: key, id: def.id, tier: def.tier, chain: def.chain || null, step: def.step || 0, steps: def.steps || 0, name: def.name, icon: def.icon, desc: def.desc,
        progress: prog, target: def.target, done: prog >= def.target, claimed: claimed, xp: def.xp, chest: !!def.chest });
    });
    return out;
  }
  function find(ctx, key) { return list(ctx).filter(function (q) { return q.key === key; })[0] || null; }

  /** Claim a finished quest: records it once and returns the reward. */
  function claim(state, quest, now) {
    ensure(state);
    if (!quest || !quest.done || state.claimed[quest.key]) return { ok: false };
    state.claimed[quest.key] = { t: now || Date.now(), c: quest.chest ? 1 : 0 };
    return { ok: true, xp: quest.xp, chest: quest.chest, key: quest.key };
  }
  function pendingChests(state) { ensure(state); return Object.keys(state.claimed).filter(function (k) { return state.claimed[k].c && !state.opened[k]; }).sort(); }

  /** r1 picks the rarity, r2 the relic within it (both 0..1, so the UI/tests control randomness). */
  function rollRelic(r1, r2) {
    var total = 0, i; RARITY_ORDER.forEach(function (k) { total += RARITY[k].weight; });
    var x = r1 * total, rar = "common";
    for (i = 0; i < RARITY_ORDER.length; i++) { x -= RARITY[RARITY_ORDER[i]].weight; if (x < 0) { rar = RARITY_ORDER[i]; break; } }
    var pool = RELICS.filter(function (r) { return r.r === rar; });
    return pool[Math.min(pool.length - 1, Math.floor(r2 * pool.length))];
  }
  function openChest(state, chestKey, r1, r2) {
    ensure(state);
    if (!state.claimed[chestKey] || !state.claimed[chestKey].c || state.opened[chestKey]) return null;
    var relic = rollRelic(r1, r2); state.opened[chestKey] = relic.id; return relic;
  }
  function collection(state) {
    ensure(state); var counts = {};
    Object.keys(state.opened).forEach(function (k) { var id = state.opened[k]; counts[id] = (counts[id] || 0) + 1; });
    return { counts: counts, owned: Object.keys(counts).length, total: RELICS.length };
  }

  // ------------------------------------------------------------------ arcade: rewards that match the labels, with a daily cap
  var ARCADE_CAP = 150, FULL_PLAYS = 3, REPLAY_RATE = 0.25;
  /** The first 3 wins of a game each day pay in full, later ones 25%; all arcade XP together is capped per day. */
  function arcadeAward(state, game, rawXp, today, score) {
    rollover(state, today);
    var a = state.arcade, n = a.plays[game] || 0, pay = n < FULL_PLAYS ? rawXp : Math.floor(rawXp * REPLAY_RATE);
    var room = Math.max(0, ARCADE_CAP - a.xp), granted = Math.min(pay, room);
    a.plays[game] = n + 1; a.xp += granted; a.played[game] = 1;
    if (typeof score === "number" && score > (a.best[game] || 0)) a.best[game] = score;
    return { granted: granted, reduced: pay < rawXp, capped: granted < pay, usedToday: a.xp, cap: ARCADE_CAP };
  }

  // ------------------------------------------------------------------ loot rarity for a parcel (by how big the price is among your delivered parcels)
  function rarityOfPrice(price, prices) {
    var sorted = prices.slice().sort(function (a, b) { return a - b; }), n = sorted.length;
    if (n < 20) return price >= 600 ? "legendary" : price >= 300 ? "epic" : price >= 100 ? "rare" : price >= 30 ? "uncommon" : "common";
    var below = 0; for (var i = 0; i < n; i++) { if (sorted[i] < price) below++; else break; }
    var pct = below / n;
    return pct >= 0.99 ? "legendary" : pct >= 0.95 ? "epic" : pct >= 0.80 ? "rare" : pct >= 0.50 ? "uncommon" : "common";
  }

  // ------------------------------------------------------------------ party stats
  function partyStats(parcels) {
    var out = HEROES.map(function (h) { return { id: h.id, name: h.name, emoji: h.emoji, cls: h.cls, color: h.color, blurb: h.blurb, forCount: 0, landed: 0, spent: 0, assists: 0 }; });
    var by = {}; out.forEach(function (o) { by[o.id] = o; });
    parcels.forEach(function (p) {
      var f = by[p["for"]]; if (f) { f.forCount++; if (p.status === "Delivered") f.landed++; if (p.status !== "Cancelled" && p.status !== "Refunded") f.spent += +p.price || 0; }
      var a = by[p.boughtBy]; if (a) a.assists++;
    });
    out.forEach(function (o) { o.spent = Math.round(o.spent * 100) / 100; o.level = 1 + Math.floor(o.landed / 10); o.toNext = 10 - (o.landed % 10); });
    return out;
  }

  /** Union-merge two devices' quest states: claims and opened chests only ever grow, so nothing can be claimed twice. */
  function mergeState(a, b) {
    var out = ensure(JSON.parse(JSON.stringify(a || newState()))); b = ensure(JSON.parse(JSON.stringify(b || newState())));
    Object.keys(b.claimed).forEach(function (k) { if (!out.claimed[k]) out.claimed[k] = b.claimed[k]; });
    Object.keys(b.opened).forEach(function (k) { if (!out.opened[k]) out.opened[k] = b.opened[k]; });
    Object.keys(b.arcade.played).forEach(function (g) { out.arcade.played[g] = 1; });
    Object.keys(b.arcade.best).forEach(function (g) { if (b.arcade.best[g] > (out.arcade.best[g] || 0)) out.arcade.best[g] = b.arcade.best[g]; });
    return out;
  }

  var api = { HEROES: HEROES, RELICS: RELICS, RARITY: RARITY, RARITY_ORDER: RARITY_ORDER, DEFS: DEFS, ARCADE_CAP: ARCADE_CAP,
    newState: newState, ensure: ensure, rollover: rollover, bump: bump, context: context, list: list, find: find, claim: claim,
    pendingChests: pendingChests, rollRelic: rollRelic, openChest: openChest, collection: collection, arcadeAward: arcadeAward,
    rarityOfPrice: rarityOfPrice, partyStats: partyStats, mergeState: mergeState };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ParcelQuests = api;
})(typeof window !== "undefined" ? window : this);
