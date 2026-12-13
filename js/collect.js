// Parcel Quest — pickup run: tick the parcels you collected at the branch, mark them all Delivered in one tap.
// Depends on js/model.js, js/reminders.js, js/today.js and globals from js/app.js.
(function () {
  "use strict";
  var M = window.ParcelModel, R = window.ParcelReminders;
  var picked = {};

  function $(id) { return document.getElementById(id); }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === "text") n.textContent = props[k]; else if (k === "class") n.className = props[k];
      else if (k === "style") n.setAttribute("style", props[k]); else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), props[k]); else n[k] = props[k];
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function branchOf(p) {
    var c = String(p.pickupCode || "");
    if (c.indexOf("L-") === 0) return "Lambak";
    if (c.indexOf("S-") === 0) return "Sengkurong";
    if (p.for === "Aisyah") return "Lambak";
    if (p.for === "San") return "Sengkurong";
    return "Other";
  }
  var ORDER = ["Lambak", "Sengkurong", "Other"];
  // The pickup run is for Sengkurong (S-) parcels. A switch in the run screen adds Lambak and the rest (remembered on this device).
  var ALL_KEY = "parcelQuest_runAll";
  function runAll() { try { return localStorage.getItem(ALL_KEY) === "1"; } catch (e) { return false; } }
  function setRunAll(on) { try { if (on) localStorage.setItem(ALL_KEY, "1"); else localStorage.removeItem(ALL_KEY); } catch (e) {} }
  function inRun(p) { return runAll() || branchOf(p) === "Sengkurong"; }
  function holdDays() { return R.settingsWith(window.getParcelMeta ? getParcelMeta().settings : {}).holdDays; }

  /** Parcels that are on their way and have a pickup code or an arrival date. */
  function waiting() {
    return parcels.filter(function (p) { return (p.status === "Pending" || p.status === "Scheduled") && (p.pickupCode || p.arrived) && inRun(p); });
  }
  function deadlineOf(p) { return p.arrived ? M.addDays(p.arrived, holdDays()) : ""; }
  function groups() {
    var g = {}; ORDER.forEach(function (b) { g[b] = []; });
    waiting().forEach(function (p) { g[branchOf(p)].push(p); });
    ORDER.forEach(function (b) {
      g[b].sort(function (x, y) { var dx = deadlineOf(x) || "9999", dy = deadlineOf(y) || "9999"; return dx < dy ? -1 : dx > dy ? 1 : y.id - x.id; });
    });
    return g;
  }

  window.openCollect = function () {
    picked = {};
    renderCollect();
    $("collectModal").classList.add("show");
  };
  window.closeCollect = function () { $("collectModal").classList.remove("show"); };

  function selectedIds() { return Object.keys(picked).filter(function (k) { return picked[k]; }).map(Number); }
  function updateFooter() {
    var n = selectedIds().length;
    $("collectCount").textContent = n + " selected";
    $("collectBtn").disabled = n === 0;
    $("collectBtn").textContent = n ? "✓ Mark " + n + " collected" : "✓ Mark collected";
  }

  function renderCollect() {
    var body = $("collectBody"); body.textContent = "";
    var g = groups(), total = 0, today = M.todayISO();
    ORDER.forEach(function (b) { total += g[b].length; });
    var sw = el("label", { "class": "cl-branch" }, [el("input", { type: "checkbox", checked: runAll(), onchange: function () { setRunAll(this.checked); picked = {}; renderCollect(); } }), el("span", { "class": "imp-note", text: "Also show Lambak (L-) and other parcels" })]);
    body.appendChild(sw);
    if (!total) {
      body.appendChild(el("div", { "class": "empty-state" }, [el("div", { "class": "empty-state-icon", text: "🎉" }), el("div", { text: (runAll() ? "Nothing waiting." : "Nothing waiting at Sengkurong.") + " Parcels that aren't delivered yet and have a pickup code or an arrival date show up here." })]));
      updateFooter(); return;
    }
    ORDER.forEach(function (b) {
      var list = g[b]; if (!list.length) return;
      var all = el("input", { type: "checkbox", onchange: function () { var on = this.checked; list.forEach(function (p) { picked[p.id] = on; }); renderCollect(); } });
      all.checked = list.every(function (p) { return picked[p.id]; });
      body.appendChild(el("label", { "class": "cl-branch" }, [all, el("strong", { text: "🏠 " + b }), el("span", { "class": "imp-note", text: list.length + " waiting" })]));
      list.forEach(function (p) {
        var cb = el("input", { type: "checkbox", onchange: function () { picked[p.id] = this.checked; renderCollect(); } }); cb.checked = !!picked[p.id];
        var dl = deadlineOf(p), chip = null;
        if (dl) { var d = M.diffDays(today, dl); chip = el("span", { "class": "cl-chip " + (d < 0 ? "late" : d <= 2 ? "soon" : ""), text: d < 0 ? "overdue " + (-d) + "d" : d === 0 ? "last day" : d + "d left" }); }
        body.appendChild(el("label", { "class": "cl-row" + (picked[p.id] ? " on" : "") }, [
          cb,
          el("div", { "class": "cl-main" }, [
            el("div", { "class": "cl-top" }, [el("span", { "class": "cl-code", text: p.pickupCode || "no code" }), chip]),
            el("div", { "class": "cl-item", text: p.item }),
            el("div", { "class": "cl-meta", text: p.platform + " · for " + p.for + " · RM" + (+p.price || 0).toFixed(2) })
          ])
        ]));
      });
    });
    updateFooter();
  }

  window.confirmCollect = function () {
    var ids = selectedIds(); if (!ids.length) return;
    var today = M.todayISO(), n = 0;
    parcels.forEach(function (p) { if (ids.indexOf(p.id) >= 0) { p.status = "Delivered"; p.delivered = today; n++; } });
    var xp = n * 5 + (n >= 3 ? 15 : 0);
    try { player.gameXP = (player.gameXP || 0) + xp; } catch (e) {}
    if (window.logActivity) logActivity();
    saveData(); renderAll(); try { updateLevel(); } catch (e) {}
    if (window.questBump) { questBump("runParcels", n); questBump("cleared", 1); }
    closeCollect();
    showToast("🎉 Run complete: " + n + " collected · +" + xp + " XP" + (n >= 3 ? " (run bonus)" : ""), "xp");
  };

  // ---- Today card: "N parcels waiting at Lambak 5 · Sengkurong 2"
  function renderRunCard() {
    var box = $("todayRun"); if (!box) return;
    box.textContent = "";
    var g = groups(), total = 0, parts = [];
    ORDER.forEach(function (b) { total += g[b].length; if (g[b].length) parts.push(b + " " + g[b].length); });
    if (!total) return;
    box.appendChild(el("div", { "class": "cl-card" }, [
      el("div", { "class": "cl-card-icon", text: "🔑" }),
      el("div", { "class": "cl-card-body" }, [el("div", { "class": "cl-card-title", text: total + " parcel" + (total === 1 ? "" : "s") + " waiting for pickup" }), el("div", { "class": "imp-note", text: parts.join(" · ") })]),
      el("button", { "class": "btn btn-primary", text: "Start pickup run", onclick: openCollect })
    ]));
  }
  var origToday = window.renderToday;
  window.renderToday = function () { var r = origToday && origToday.apply(this, arguments); try { renderRunCard(); } catch (e) {} return r; };
  window.waitingForPickupCount = function () { return waiting().length; };

  // ---- Pickup page: the most recent codes, big, with a copy button
  function latestCodes(n) {
    return parcels.filter(function (p) { return p.pickupCode && String(p.pickupCode).trim(); })
      .sort(function (a, b) { return (b.arrived || "") < (a.arrived || "") ? -1 : (b.arrived || "") > (a.arrived || "") ? 1 : b.id - a.id; }).slice(0, n);
  }
  function renderLatest() {
    var box = $("pickupLatest"); if (!box) return;
    box.textContent = "";
    var list = latestCodes(3);
    if (!list.length) return;
    var today = M.todayISO();
    var card = el("div", { "class": "card pl" }, [el("div", { "class": "card-header" }, [el("div", { "class": "card-title", text: "🔑 Latest pickup codes" })])]);
    list.forEach(function (p, i) {
      var delivered = p.status === "Delivered";
      card.appendChild(el("div", { "class": "pl-row" + (i === 0 ? " first" : "") }, [
        el("div", { "class": "pl-main" }, [
          el("div", { "class": "pl-code", text: String(p.pickupCode) }),
          el("div", { "class": "pl-item", text: p.item }),
          el("div", { "class": "imp-note", text: branchOf(p) + " · #" + p.id + (p.arrived ? " · arrived " + p.arrived : "") })
        ]),
        el("span", { "class": "cl-chip" + (delivered ? "" : " soon"), text: delivered ? "collected" : "waiting" }),
        el("button", { "class": "btn", text: "Copy", onclick: function () { try { navigator.clipboard.writeText(String(p.pickupCode)); showToast("Copied " + p.pickupCode, "success"); } catch (e) { showToast(String(p.pickupCode), "info"); } } })
      ]));
    });
    box.appendChild(card);
  }
  // ---- Pickup log: every NUJ pickup you have imported from the Pickup List, and which ones still have no parcels recorded here
  var showAllLog = false;
  function renderLog() {
    var box = $("pickupLog"); if (!box) return;
    box.textContent = "";
    var view = window.ParcelParse.pickupLogView(window.getPickupLog ? getPickupLog() : {}, parcels);
    var card = el("div", { "class": "card pg" }, [el("div", { "class": "card-header" }, [el("div", { "class": "card-title", text: "📒 Pickup log" })])]);
    if (!view.length) {
      card.appendChild(el("div", { "class": "imp-hint", text: "Import screenshots of the NUJ Pickup List to log every pickup, then see which ones still need their parcels recorded here." }));
      card.appendChild(el("div", { "class": "imp-actions" }, [el("button", { "class": "btn", text: "📸 Import the Pickup List", onclick: function () { openImport("pickup"); } })]));
      box.appendChild(card); return;
    }
    var open = view.filter(function (v) { return !v.skipped && !v.parcels; });
    var recorded = view.filter(function (v) { return v.parcels; }).length, skipped = view.filter(function (v) { return v.skipped && !v.parcels; }).length;
    card.appendChild(el("div", { "class": "imp-note", text: view.length + " pickups logged · " + recorded + " recorded · " + open.length + " not recorded yet" + (skipped ? " · " + skipped + " not needed" : "") + " · newest " + view[0].code + (view[0].date ? " (" + view[0].date + ")" : "") }));
    var shown = showAllLog ? open : open.slice(0, 8);
    shown.forEach(function (v) {
      card.appendChild(el("div", { "class": "pg-row" }, [
        el("div", { "class": "pg-main" }, [el("div", { "class": "pg-code", text: v.code }), el("div", { "class": "imp-note", text: (v.date || "no date") + (v.trip ? " · " + v.trip : "") })]),
        el("button", { "class": "btn", text: "Import", title: "Import this pickup's parcels", onclick: function () { openImport("pickup"); } }),
        el("button", { "class": "btn", text: "✕", title: "Not needed (no parcels of mine)", onclick: function () { addPickupLog([{ code: v.code, x: 1 }]); saveData(); renderLog(); } })
      ]));
    });
    if (open.length > shown.length || (showAllLog && open.length > 8)) {
      card.appendChild(el("button", { "class": "btn", text: showAllLog ? "Show fewer" : "Show all " + open.length, onclick: function () { showAllLog = !showAllLog; renderLog(); } }));
    }
    box.appendChild(card);
  }
  var origPickup = window.renderPickup;
  window.renderPickup = function () { var r = origPickup && origPickup.apply(this, arguments); try { renderLatest(); } catch (e) {} try { renderLog(); } catch (e) { console.error(e); } return r; };
  window.latestPickupCode = function () { var l = latestCodes(1)[0]; return l ? String(l.pickupCode) : ""; };
})();
