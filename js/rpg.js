// Parcel Quest — the RPG layer's screens: Quest Log, Party, Loot and Arcade tabs, the Today quest strip,
// claiming rewards, chests and relics. Depends on js/quests.js, js/today.js (questState/persistMeta), js/games.js and app globals.
(function () {
  "use strict";
  var Q = window.ParcelQuests, M = window.ParcelModel, R = window.ParcelReminders;
  var tab = "quests", lootFilter = "all";

  function $(id) { return document.getElementById(id); }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === "text") n.textContent = props[k]; else if (k === "class") n.className = props[k];
      else if (k === "style") n.setAttribute("style", props[k]); else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), props[k]);
      else if (k === "data") Object.keys(props[k]).forEach(function (d) { n.dataset[d] = props[k][d]; }); else n[k] = props[k];
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function qs() { return window.questState(); }
  function today() { return M.todayISO(); }
  function streak() { return R.streak(getParcelMeta().activityWeeks, today()); }
  function ctx() { return Q.context(parcels, qs(), today(), streak()); }
  function save() { window.persistMeta(); }

  // ------------------------------------------------------------------ XP + counters
  window.rpgGrantXP = function (n, label) {
    if (!n) return;
    player.gameXP = (player.gameXP || 0) + n; saveData(); try { updateLevel(); } catch (e) {}
    showToast((label || "✨") + " +" + n + " XP", "xp");
  };
  function readyKeys() { var o = {}; Q.list(ctx()).forEach(function (q) { if (q.done && !q.claimed) o[q.key] = 1; }); return o; }
  /** Count something the player did (errand cleared, parcel logged, date charted…). Announces any quest this finishes. */
  window.questBump = function (kind, n) {
    var before = readyKeys();
    Q.bump(qs(), kind, n, today()); announce(before); save(); render();
  };
  function announce(before) {
    var s = qs(); s.seen = s.seen || {};
    Q.list(ctx()).forEach(function (q) {
      if (q.done && !q.claimed && !before[q.key] && !s.seen[q.key]) { s.seen[q.key] = 1; showToast("⚔️ Quest complete: " + q.name + " — claim your reward!", "xp"); }
    });
  }
  /** Called after every render: announce quests that finished because of data changes (a parcel delivered…); first run is silent. */
  window.rpgRefresh = function () {
    try {
      var s = qs();
      if (!s.seeded) { s.seen = s.seen || {}; Q.list(ctx()).forEach(function (q) { if (q.done) s.seen[q.key] = 1; }); s.seeded = true; save(); }
      else announce({});
      save(); render();
    } catch (e) { console.error("rpgRefresh failed:", e); }
  };

  // arcade result: pays through the daily cap, counts toward quests
  window.rpgArcadeResult = function (game, rawXp, score) {
    var before = readyKeys();
    var res = Q.arcadeAward(qs(), game, rawXp, today(), score);
    if (res.granted) rpgGrantXP(res.granted, "🎮 " + Arcade.GAMES[game].name);
    Q.bump(qs(), "arcade", 1, today()); announce(before); save();
    return res;
  };

  // ------------------------------------------------------------------ claiming + chests
  function claim(key) {
    var q = Q.find(ctx(), key); if (!q) return;
    var r = Q.claim(qs(), q, Date.now());
    if (!r.ok) return;
    save(); rpgGrantXP(r.xp, "🏆 " + q.name);
    if (r.chest) showToast("🎁 You earned a treasure chest!", "success");
    if (window.logActivity) logActivity();
    render();
  }
  var CAT_EMOJI = { "Beauty Care": "💄", "Health Care": "💊", "Fashion Acc": "👜", "Elec. Appl.": "🔌", "Garment": "👗", "Kitchen": "🍳", "Home": "🏠", "Printed": "📚", "Others": "🎁" };

  function openNextChest() {
    var keys = Q.pendingChests(qs()); if (!keys.length) { showToast("No chests to open — claim a chest quest first", "info"); return; }
    var had = Q.collection(qs()).counts, relic = Q.openChest(qs(), keys[0], Math.random(), Math.random());
    if (!relic) return; save();
    var rar = Q.RARITY[relic.r], isNew = !had[relic.id];
    var body = $("revealBody"); body.textContent = "";
    body.appendChild(el("div", { "class": "rv-chest", text: "🎁" }));
    body.appendChild(el("div", { "class": "rv-card r-" + relic.r, style: "--rc:" + rar.color }, [
      el("div", { "class": "rv-emoji", text: relic.e }), el("div", { "class": "rv-name", text: relic.n }), el("div", { "class": "rv-rar", text: rar.label + (isNew ? " · NEW!" : " · you own " + (had[relic.id] + 1)) })
    ]));
    var left = Q.pendingChests(qs()).length;
    body.appendChild(el("div", { "class": "imp-actions", style: "justify-content:center" }, [
      left ? el("button", { "class": "btn btn-primary", text: "Open another (" + left + ")", onclick: openNextChest }) : null,
      el("button", { "class": "btn", text: "Done", onclick: function () { $("revealModal").classList.remove("show"); render(); } })
    ]));
    $("revealModal").classList.add("show"); render();
  }
  window.rpgOpenChest = openNextChest;

  // ------------------------------------------------------------------ rendering helpers
  function questCard(q) {
    var pct = Math.round(q.progress / q.target * 100);
    var right = q.claimed ? el("span", { "class": "qc-done", text: "✓ Claimed" })
      : q.done ? el("button", { "class": "btn btn-primary qc-claim", text: "Claim", onclick: function () { claim(q.key); } }) : el("span", { "class": "qc-count", text: q.progress + " / " + q.target });
    return el("div", { "class": "qc " + (q.done && !q.claimed ? "ready" : "") + (q.claimed ? " claimed" : ""), data: { quest: q.id } }, [
      el("div", { "class": "qc-icon", text: q.icon }),
      el("div", { "class": "qc-body" }, [
        el("div", { "class": "qc-title" }, [el("span", { text: q.name }), q.chain ? el("span", { "class": "qc-step", text: "step " + q.step + "/" + q.steps }) : null]),
        el("div", { "class": "qc-desc", text: q.desc }),
        el("div", { "class": "qc-bar" }, [el("div", { "class": "qc-bar-fill", style: "width:" + pct + "%" })]),
        el("div", { "class": "qc-reward", text: "Reward: +" + q.xp + " XP" + (q.chest ? " + 🎁 chest" : "") })
      ]), right
    ]);
  }

  function renderQuestsTab(pane) {
    var list = Q.list(ctx()), chests = Q.pendingChests(qs()).length;
    pane.appendChild(el("div", { "class": "qp-top" }, [
      el("div", {}, [el("div", { "class": "qp-top-title", text: "📜 Quest Log" }), el("div", { "class": "imp-note", text: "Real errands, real rewards. Daily quests reset at midnight, weekly quests on Monday." })]),
      el("button", { "class": "btn " + (chests ? "btn-primary" : ""), id: "chestBtn", text: "🎁 Chests: " + chests, onclick: openNextChest })
    ]));
    [["daily", "☀️ Daily"], ["weekly", "🗓️ Weekly"], ["milestone", "🏔️ Milestones"]].forEach(function (g) {
      var qs_ = list.filter(function (q) { return q.tier === g[0]; }); if (!qs_.length) return;
      var ready = qs_.filter(function (q) { return q.done && !q.claimed; }).length;
      pane.appendChild(el("div", { "class": "qp-group" }, [el("span", { text: g[1] }), ready ? el("span", { "class": "qp-ready", text: ready + " ready" }) : null]));
      qs_.sort(function (a, b) { return (b.done && !b.claimed) - (a.done && !a.claimed) || (a.claimed - b.claimed); }).forEach(function (q) { pane.appendChild(questCard(q)); });
    });
  }

  function renderPartyTab(pane) {
    pane.appendChild(el("div", { "class": "qp-top" }, [el("div", {}, [el("div", { "class": "qp-top-title", text: "🛡️ The Party" }), el("div", { "class": "imp-note", text: "Hero levels rise as parcels are landed for them. Class names are just for fun." })])]));
    Q.partyStats(parcels).forEach(function (h) {
      var pct = Math.round((10 - h.toNext) / 10 * 100);
      pane.appendChild(el("div", { "class": "hero", style: "--hc:" + h.color, data: { hero: h.id } }, [
        el("div", { "class": "hero-emoji", text: h.emoji }),
        el("div", { "class": "hero-body" }, [
          el("div", { "class": "hero-name" }, [el("span", { text: h.name }), el("span", { "class": "hero-lv", text: "Lv " + h.level })]),
          el("div", { "class": "hero-cls", text: h.cls }),
          el("div", { "class": "imp-note", text: h.blurb }),
          el("div", { "class": "qc-bar" }, [el("div", { "class": "qc-bar-fill", style: "width:" + pct + "%;background:" + h.color })]),
          el("div", { "class": "hero-stats", text: h.id === "KW Liang" ? "Assisted " + h.assists + " order" + (h.assists === 1 ? "" : "s") + " · " + h.toNext + " more landed parcels for the next level" : h.forCount + " parcels · " + h.landed + " landed · RM" + h.spent.toFixed(2) + " · " + h.toNext + " to next level" })
        ])
      ]));
    });
  }

  function renderLootTab(pane) {
    var col = Q.collection(qs()), chests = Q.pendingChests(qs()).length;
    pane.appendChild(el("div", { "class": "qp-top" }, [
      el("div", {}, [el("div", { "class": "qp-top-title", text: "💎 Relics " + col.owned + " / " + col.total }), el("div", { "class": "imp-note", text: "Earn chests from quests to find relics." })]),
      el("button", { "class": "btn " + (chests ? "btn-primary" : ""), text: "🎁 Open chest (" + chests + ")", onclick: openNextChest })
    ]));
    var grid = el("div", { "class": "relic-grid" });
    Q.RELICS.forEach(function (r) {
      var n = col.counts[r.id] || 0, rar = Q.RARITY[r.r];
      grid.appendChild(el("div", { "class": "relic " + (n ? "owned" : "locked"), style: "--rc:" + rar.color, title: n ? r.n + " · " + rar.label : "Undiscovered " + rar.label + " relic" }, [
        el("div", { "class": "relic-e", text: n ? r.e : "?" }), el("div", { "class": "relic-n", text: n ? r.n : rar.label }), n > 1 ? el("div", { "class": "relic-c", text: "×" + n }) : null
      ]));
    });
    pane.appendChild(grid);

    // parcel loot: every delivered parcel is a card, rarity by price
    var delivered = parcels.filter(function (p) { return p.status === "Delivered"; }), prices = delivered.map(function (p) { return +p.price || 0; });
    var counts = { all: delivered.length }; Q.RARITY_ORDER.forEach(function (k) { counts[k] = 0; });
    var cards = delivered.map(function (p) { var r = Q.rarityOfPrice(+p.price || 0, prices); counts[r]++; return { p: p, r: r }; });
    pane.appendChild(el("div", { "class": "qp-group" }, [el("span", { text: "🧺 Parcel loot (" + delivered.length + " landed)" })]));
    var chips = el("div", { "class": "loot-chips" });
    ["all"].concat(Q.RARITY_ORDER).forEach(function (k) {
      chips.appendChild(el("button", { "class": "loot-chip" + (lootFilter === k ? " on" : ""), style: k === "all" ? "" : "--rc:" + Q.RARITY[k].color, text: (k === "all" ? "All" : Q.RARITY[k].label) + " " + counts[k], onclick: function () { lootFilter = k; render(); } }));
    });
    pane.appendChild(chips);
    var shown = cards.filter(function (c) { return lootFilter === "all" || c.r === lootFilter; }).sort(function (a, b) { return b.p.id - a.p.id; }).slice(0, 30);
    if (!shown.length) pane.appendChild(el("div", { "class": "empty-state" }, [el("div", { "class": "empty-state-icon", text: "🧺" }), el("div", { text: delivered.length ? "No parcels of that rarity yet." : "Land your first parcel to start your loot collection." })]));
    var lg = el("div", { "class": "loot-grid" });
    shown.forEach(function (c) {
      lg.appendChild(el("div", { "class": "loot r-" + c.r, style: "--rc:" + Q.RARITY[c.r].color, onclick: function () { openModal(c.p.id); } }, [
        el("div", { "class": "loot-e", text: CAT_EMOJI[c.p.category] || "🎁" }), el("div", { "class": "loot-n", text: c.p.item }),
        el("div", { "class": "loot-p", text: "RM" + (+c.p.price || 0).toFixed(2) + " · " + Q.RARITY[c.r].label })
      ]));
    });
    pane.appendChild(lg);
    if (cards.length > 30 && shown.length === 30) pane.appendChild(el("div", { "class": "imp-note", style: "text-align:center;margin-top:8px", text: "Showing your 30 newest." }));
  }

  function renderArcadeTab(pane) {
    var a = qs().arcade, used = a.day === today() ? a.xp : 0;
    pane.appendChild(el("div", { "class": "qp-top" }, [el("div", {}, [el("div", { "class": "qp-top-title", text: "🕹️ Arcade" }), el("div", { "class": "imp-note", text: "Quick games for bonus XP. The first 3 wins per game each day pay in full; replays pay 25%." })])]));
    pane.appendChild(el("div", { "class": "qc-bar", style: "margin:6px 0 4px" }, [el("div", { "class": "qc-bar-fill", style: "width:" + Math.round(used / Q.ARCADE_CAP * 100) + "%" })]));
    pane.appendChild(el("div", { "class": "imp-note", style: "margin-bottom:12px", text: "Arcade XP today: " + used + " / " + Q.ARCADE_CAP }));
    Object.keys(Arcade.GAMES).forEach(function (id) {
      var g = Arcade.GAMES[id], plays = a.day === today() ? (a.plays[id] || 0) : 0, best = a.best[id];
      pane.appendChild(el("button", { "class": "arc-card", data: { game: id }, onclick: function () { Arcade.open(id); } }, [
        el("div", { "class": "arc-icon", text: g.icon }),
        el("div", { "class": "arc-body" }, [el("div", { "class": "arc-name", text: g.name }), el("div", { "class": "imp-note", text: g.desc }),
          el("div", { "class": "arc-meta", text: "Up to +" + g.max + " XP · today " + Math.min(plays, 3) + "/3 full-pay" + (best ? " · best " + best : "") })]),
        el("div", { "class": "arc-go", text: "Play ▸" })
      ]));
    });
  }

  function renderPage() {
    var root = $("questsRoot"); if (!root) return;
    var list = Q.list(ctx()), readyN = list.filter(function (q) { return q.done && !q.claimed; }).length;
    var tabs = $("questTabs"); tabs.textContent = "";
    [["quests", "📜 Quests", readyN], ["party", "🛡️ Party", 0], ["loot", "💎 Loot", Q.pendingChests(qs()).length], ["arcade", "🕹️ Arcade", 0]].forEach(function (t) {
      tabs.appendChild(el("button", { "class": "imp-tab" + (tab === t[0] ? " active" : ""), data: { tab: t[0] }, onclick: function () { tab = t[0]; render(); } }, [el("span", { text: t[1] }), t[2] ? el("span", { "class": "tab-dot", text: String(t[2]) }) : null]));
    });
    var pane = $("questPane"); pane.textContent = "";
    ({ quests: renderQuestsTab, party: renderPartyTab, loot: renderLootTab, arcade: renderArcadeTab })[tab](pane);
  }

  // ------------------------------------------------------------------ Today strip + nav badge
  function renderToday() {
    var box = $("todayQuests"); if (!box) return;
    box.textContent = "";
    var list = Q.list(ctx()), ready = list.filter(function (q) { return q.done && !q.claimed; });
    var open_ = list.filter(function (q) { return !q.done && !q.claimed && (q.tier === "daily" || q.tier === "weekly"); });
    var show = ready.concat(open_).slice(0, 3), chests = Q.pendingChests(qs()).length;
    if (!show.length && !chests) return;
    var card = el("div", { "class": "card tq" }, [
      el("div", { "class": "card-header" }, [el("div", { "class": "card-title", text: "⚔️ Quest Log" }), el("button", { "class": "btn", text: "All quests ▸", onclick: function () { tab = "quests"; showSection("quests"); } })])
    ]);
    show.forEach(function (q) {
      card.appendChild(el("div", { "class": "tq-row" + (q.done ? " ready" : "") }, [
        el("div", { "class": "tq-icon", text: q.icon }),
        el("div", { "class": "tq-main" }, [el("div", { "class": "tq-name", text: q.name }), el("div", { "class": "qc-bar" }, [el("div", { "class": "qc-bar-fill", style: "width:" + Math.round(q.progress / q.target * 100) + "%" })]), el("div", { "class": "imp-note", text: q.desc + " · " + q.progress + "/" + q.target })]),
        q.done ? el("button", { "class": "btn btn-primary", text: "Claim +" + q.xp, onclick: function () { claim(q.key); } }) : el("span", { "class": "qc-count", text: "+" + q.xp + " XP" })
      ]));
    });
    if (chests) card.appendChild(el("div", { "class": "imp-actions" }, [el("button", { "class": "btn btn-primary", text: "🎁 Open chest (" + chests + ")", onclick: openNextChest })]));
    box.appendChild(card);
  }
  function renderBadge() {
    var n = Q.list(ctx()).filter(function (q) { return q.done && !q.claimed; }).length + Q.pendingChests(qs()).length;
    var b = $("navQuestCount"); if (b) { b.textContent = n; b.style.display = n ? "" : "none"; }
  }
  function render() { try { renderToday(); renderBadge(); var s = $("section-quests"); if (s && s.classList.contains("active")) renderPage(); } catch (e) { console.error("rpg render failed:", e); } }

  // ------------------------------------------------------------------ wiring
  var origShow = window.showSection;
  window.showSection = function (name) { var r = origShow.apply(this, arguments); if (name === "quests") renderPage(); return r; };
  var origAll = window.renderAll;
  window.renderAll = function () { var r = origAll.apply(this, arguments); rpgRefresh(); return r; };
  // count parcels the player logs / imports / charts, wherever it happens
  function wrapCounting(name, kind) {
    var orig = window[name]; if (typeof orig !== "function") return;
    window[name] = function () {
      var before = parcels.length, snap = parcels.map(function (p) { return p.id; });
      var r = orig.apply(this, arguments);
      var added = parcels.filter(function (p) { return snap.indexOf(p.id) < 0; });
      if (added.length) {
        questBump("logged", added.length);
        var charted = added.filter(function (p) { return p.expected; }).length; if (charted) questBump("eta", charted);
      }
      return r;
    };
  }
  wrapCounting("submitAddParcel"); wrapCounting("importConfirm");
  window.rpgRender = render;
  rpgRefresh();
})();
