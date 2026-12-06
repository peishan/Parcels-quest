// Parcel Quest — the arcade: four tap-first mini-games in a full-screen overlay (so they fit a phone).
// Rewards come from ParcelQuests.arcadeAward (first 3 wins per game per day pay in full, daily cap across games).
// Depends on js/quests.js, js/rpg.js (rpgArcadeResult) and globals from js/app.js (parcels).
(function () {
  "use strict";
  var Q = window.ParcelQuests;
  var timers = [], current = null;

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
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function every(ms, fn) { var id = setInterval(fn, ms); timers.push(id); return id; }
  function later(ms, fn) { var id = setTimeout(fn, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); timers = []; }

  var GAMES = {
    sorter:  { name: "Triage Table",    icon: "📦", desc: "Read the courier's status line and sort it. 10 cards, 6 seconds each. Win with 7 or more.", max: 50 },
    matcher: { name: "Platform Matcher", icon: "🧠", desc: "Flip cards and match the pairs. Clear the board to win.", max: 30 },
    hunter:  { name: "Price Hunter",    icon: "👆", desc: "Tap the deals for 15 seconds. Don't touch the expired vouchers!", max: 40 },
    decoder: { name: "Tracking Decoder", icon: "🔢", desc: "Tap the scrambled tiles in order to rebuild the end of a tracking number. 25 seconds.", max: 25 }
  };

  // ------------------------------------------------------------------ overlay
  function open(id) {
    if (!GAMES[id]) return;
    close();
    current = id;
    $("gameTitle").textContent = GAMES[id].icon + " " + GAMES[id].name;
    $("gameBody").textContent = ""; $("gameFoot").textContent = "";
    $("gameOverlay").classList.add("show");
    document.body.classList.add("game-open");
    RUN[id]($("gameBody"));
  }
  function close() {
    clearTimers(); current = null;
    var o = $("gameOverlay"); if (o) o.classList.remove("show");
    document.body.classList.remove("game-open");
    if (window.rpgRefresh) rpgRefresh();
  }

  /** End a round: pay out (if won), then show the result panel with replay/close. */
  function finish(id, win, rawXp, score, headline) {
    clearTimers();
    var body = $("gameBody"); body.textContent = "";
    var res = null;
    if (win && window.rpgArcadeResult) res = rpgArcadeResult(id, rawXp, score);
    var lines = [];
    if (win) {
      lines.push(res && res.granted ? "+" + res.granted + " XP" : "+0 XP");
      if (res && res.reduced) lines.push("Replays pay 25% — the first 3 wins per game each day pay in full.");
      if (res && res.capped) lines.push("Daily arcade limit reached (" + res.cap + " XP). Come back tomorrow!");
      if (res) lines.push("Arcade XP today: " + res.usedToday + " / " + res.cap);
    } else lines.push("No reward this time — give it another go.");
    body.appendChild(el("div", { "class": "gm-result" }, [
      el("div", { "class": "gm-result-emoji", text: win ? "🏆" : "💨" }),
      el("div", { "class": "gm-result-title", text: headline }),
      el("div", { "class": "gm-result-score", text: score != null ? "Score: " + score : "" }),
      el("div", { "class": "gm-result-lines" }, lines.map(function (l) { return el("div", { text: l }); })),
      el("div", { "class": "imp-actions", style: "justify-content:center" }, [
        el("button", { "class": "btn btn-primary", text: "Play again", onclick: function () { open(id); } }),
        el("button", { "class": "btn", text: "Close", onclick: close })
      ])
    ]));
  }

  // ------------------------------------------------------------------ 1. Triage Table
  var CLUES = {
    Pending:   ["Seller is preparing your order", "Order placed — waiting for the seller to ship", "Payment confirmed, awaiting dispatch", "Your order is being packed", "Waiting for the seller to hand over to the courier"],
    Scheduled: ["Out for delivery today", "Arrived at sorting hub", "Courier has picked up your parcel", "Parcel ready for collection at the branch", "In transit to your delivery area", "Delivery attempt scheduled for tomorrow"],
    Delivered: ["Parcel has been delivered", "Collected by recipient", "Order received — thank you!", "Delivered to the front door", "Signed for by recipient"]
  };
  function runSorter(root) {
    var all = []; Object.keys(CLUES).forEach(function (s) { CLUES[s].forEach(function (c) { all.push({ clue: c, answer: s }); }); });
    var deck = shuffle(all).slice(0, 10), i = 0, correct = 0, left = 6, locked = false;
    var prog = el("div", { "class": "imp-note", id: "sorterProg" }), clue = el("div", { "class": "gm-clue", id: "sorterClue" }), bar = el("div", { "class": "gm-timebar" }, [el("div", { "class": "gm-timebar-fill", id: "sorterBar" })]);
    var btns = el("div", { "class": "gm-bins" }, ["Pending", "Scheduled", "Delivered"].map(function (s) {
      return el("button", { "class": "gm-bin", text: (s === "Pending" ? "⏳ " : s === "Scheduled" ? "📅 " : "✅ ") + s, data: { bin: s }, onclick: function () { answer(s); } });
    }));
    root.appendChild(prog); root.appendChild(bar); root.appendChild(clue); root.appendChild(btns);
    function show() {
      if (i >= deck.length) { var win = correct >= 7; finish("sorter", win, correct * 5, correct + " / 10", win ? "Sharp eyes!" : "Almost — you needed 7."); return; }
      locked = false; left = 6; prog.textContent = "Card " + (i + 1) + " of 10 · " + correct + " correct";
      clue.textContent = "“" + deck[i].clue + "”"; clue.dataset.answer = deck[i].answer; clue.className = "gm-clue";
      $("sorterBar").style.width = "100%";
    }
    function answer(s) {
      if (locked) return; locked = true;
      var ok = deck[i].answer === s; if (ok) correct++;
      clue.className = "gm-clue " + (ok ? "ok" : "bad");
      later(450, function () { i++; show(); });
    }
    every(1000, function () {
      if (locked || i >= deck.length) return;
      left--; $("sorterBar").style.width = Math.max(0, left / 6 * 100) + "%";
      if (left <= 0) answer(null);
    });
    show();
  }

  // ------------------------------------------------------------------ 2. Platform Matcher
  function runMatcher(root) {
    var icons = shuffle(["📦", "📦", "🛒", "🛒", "🍊", "🍊", "🎵", "🎵", "💄", "💄", "💊", "💊"]);
    var flipped = [], matched = 0, moves = 0, can = true;
    var score = el("div", { "class": "gm-score", id: "memoryScore", text: "Matches: 0 / 6 · Moves: 0" }), grid = el("div", { "class": "memory-grid" });
    root.appendChild(score); root.appendChild(grid);
    icons.forEach(function (icon) {
      var card = el("div", { "class": "memory-card", text: "❓", data: { icon: icon } });
      card.addEventListener("click", function () {
        if (!can || card.classList.contains("flipped") || card.classList.contains("matched")) return;
        card.classList.add("flipped"); card.textContent = icon; flipped.push(card);
        if (flipped.length < 2) return;
        moves++; can = false;
        if (flipped[0].dataset.icon === flipped[1].dataset.icon) {
          flipped[0].classList.add("matched"); flipped[1].classList.add("matched"); matched++; flipped = []; can = true;
          score.textContent = "Matches: " + matched + " / 6 · Moves: " + moves;
          if (matched === 6) later(500, function () { finish("matcher", true, 30, moves + " moves", "Board cleared!"); });
        } else {
          score.textContent = "Matches: " + matched + " / 6 · Moves: " + moves;
          later(700, function () { flipped.forEach(function (c) { c.classList.remove("flipped"); c.textContent = "❓"; }); flipped = []; can = true; });
        }
      });
      grid.appendChild(card);
    });
  }

  // ------------------------------------------------------------------ 3. Price Hunter
  function runHunter(root) {
    var score = 0, left = 15;
    var HUD = el("div", { "class": "gm-hud" }, [el("span", { id: "hunterScore", text: "Score: 0" }), el("span", { id: "hunterTime", text: "15s" })]);
    var arena = el("div", { "class": "gm-arena", id: "hunterArena" }), target = el("button", { "class": "gm-target", id: "clickerTarget" });
    arena.appendChild(target); root.appendChild(HUD); root.appendChild(arena);
    var TYPES = [{ e: "💰", v: 10 }, { e: "💰", v: 10 }, { e: "🎁", v: 15 }, { e: "💎", v: 20 }, { e: "🔥", v: 25 }, { e: "⚠️", v: -15 }];
    function spawn() {
      var t = TYPES[Math.floor(Math.random() * TYPES.length)], w = arena.clientWidth || 300, h = arena.clientHeight || 300, s = 64;
      target.textContent = t.e; target.dataset.value = t.v; target.classList.toggle("bad", t.v < 0);
      target.style.left = Math.round(Math.random() * Math.max(0, w - s)) + "px"; target.style.top = Math.round(Math.random() * Math.max(0, h - s)) + "px";
    }
    target.addEventListener("click", function () { score = Math.max(0, score + parseInt(target.dataset.value, 10)); $("hunterScore").textContent = "Score: " + score; spawn(); });
    every(1200, spawn);           // it hops away if you wait
    every(1000, function () {
      left--; $("hunterTime").textContent = left + "s";
      if (left <= 0) { var xp = Math.min(40, Math.floor(score / 30)); finish("hunter", xp > 0, xp, score, xp > 0 ? "Bargain bagged!" : "The deals got away."); }
    });
    spawn();
  }

  // ------------------------------------------------------------------ 4. Tracking Decoder
  function runDecoder(root) {
    var samples = parcels.map(function (p) { return String(p.tracking || ""); }).filter(function (s) { return s.length >= 8 && !/^DEMO-/.test(s); });
    if (!samples.length) samples = ["680053989", "MY2655181", "649149555"];
    var full = samples[Math.floor(Math.random() * samples.length)], ans = full.slice(-7), left = 25, built = "";
    var order = shuffle(ans.split("").map(function (c, i) { return { c: c, i: i }; }));
    var hud = el("div", { "class": "gm-hud" }, [el("span", { text: "…" + full.slice(0, Math.max(0, full.length - 7)).slice(-4) + " ▸ ?" }), el("span", { id: "decoderTimer", text: "25s" })]);
    var out = el("div", { "class": "gm-built", id: "decoderBuilt" }), tiles = el("div", { "class": "gm-tiles" });
    window.decoderAnswer = ans;
    function render() { out.textContent = built.padEnd(ans.length, "·").split("").join(" "); }
    order.forEach(function (o) {
      var b = el("button", { "class": "gm-tile", text: o.c, onclick: function () {
        if (b.disabled) return; b.disabled = true; built += o.c; stack.push(b); render();
        if (built.length === ans.length) {
          if (built === ans) finish("decoder", true, 25, left + "s left", "Decoded!");
          else { out.classList.add("bad"); later(500, function () { out.classList.remove("bad"); built = ""; stack.forEach(function (x) { x.disabled = false; }); stack = []; render(); }); }
        }
      } }); tiles.appendChild(b);
    });
    var stack = [];
    var undo = el("button", { "class": "btn", text: "⌫ Undo", onclick: function () { var b = stack.pop(); if (b) { b.disabled = false; built = built.slice(0, -1); render(); } } });
    root.appendChild(hud); root.appendChild(el("div", { "class": "imp-note", text: "Rebuild the last " + ans.length + " characters of a tracking number from your parcels." })); root.appendChild(out); root.appendChild(tiles); root.appendChild(el("div", { "class": "imp-actions", style: "justify-content:center" }, [undo]));
    render();
    every(1000, function () { left--; $("decoderTimer").textContent = left + "s"; if (left <= 0) finish("decoder", false, 0, null, "Time's up! It was " + ans + "."); });
  }

  var RUN = { sorter: runSorter, matcher: runMatcher, hunter: runHunter, decoder: runDecoder };
  window.Arcade = { GAMES: GAMES, open: open, close: close };
})();
