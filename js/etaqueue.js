// Parcel Quest — "Add dates" queue: step through pending parcels that have no estimated delivery date and set one,
// so reminders can start working for them. Depends on js/model.js and globals from js/app.js.
(function () {
  "use strict";
  var M = window.ParcelModel;
  var queue = [], idx = 0, saved = 0;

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
  function build() {
    return parcels.filter(function (p) { return (p.status === "Pending" || p.status === "Scheduled") && !p.expected && !p.noEta; })
      .sort(function (a, b) { return b.id - a.id; }).map(function (p) { return p.id; });   // newest first
  }
  function current() { var id = queue[idx]; return parcels.filter(function (p) { return p.id === id; })[0]; }

  window.openEtaQueue = function () {
    queue = build(); idx = 0; saved = 0;
    $("etaModal").classList.add("show");
    renderEta();
  };
  window.closeEtaQueue = function () {
    $("etaModal").classList.remove("show");
    if (saved) {
      var xp = saved * 2;
      try { player.gameXP = (player.gameXP || 0) + xp; if (window.logActivity) logActivity(); } catch (e) {}
      saveData(); renderAll(); try { updateLevel(); } catch (e) {}
      showToast("📅 Added " + saved + " estimated date" + (saved === 1 ? "" : "s") + " · +" + xp + " XP", "xp");
    } else renderAll();
    saved = 0;
  };

  function next() { idx++; renderEta(); }

  function renderEta() {
    var body = $("etaBody"); body.textContent = "";
    var p = current();
    if (!p) {
      body.appendChild(el("div", { "class": "empty-state" }, [el("div", { "class": "empty-state-icon", text: "🎉" }), el("div", { text: queue.length ? "All done — every pending parcel has an estimate now." : "Every pending or scheduled parcel already has an estimated date." }),
        el("button", { "class": "btn btn-primary", style: "margin-top:12px", text: "Close", onclick: closeEtaQueue })]));
      return;
    }
    body.appendChild(el("div", { "class": "imp-note", text: (idx + 1) + " of " + queue.length + (saved ? " · " + saved + " saved" : "") }));
    body.appendChild(el("div", { "class": "eq-bar" }, [el("div", { "class": "eq-bar-fill", style: "width:" + Math.round(idx / queue.length * 100) + "%" })]));
    body.appendChild(el("div", { "class": "eq-card" }, [
      el("div", { "class": "eq-plat", text: p.platform }),
      el("div", { "class": "eq-item", text: p.item }),
      el("div", { "class": "imp-note", text: "RM" + (+p.price || 0).toFixed(2) + " · for " + p["for"] + (p.boughtBy ? " · assisted by " + p.boughtBy : "") + (p.ordered ? " · ordered " + p.ordered : "") })
    ]));
    var from = el("input", { type: "date", id: "eqFrom", "class": "imp-input" }), to = el("input", { type: "date", id: "eqTo", "class": "imp-input" });
    var ord = el("input", { type: "date", id: "eqOrdered", "class": "imp-input", value: p.ordered || "" });
    var today = M.todayISO();
    var chips = el("div", { "class": "eq-chips" }, [7, 14, 21, 30].map(function (d) {
      return el("button", { type: "button", "class": "eq-chip", text: "In " + d + " days", onclick: function () { from.value = M.addDays(today, d); to.value = ""; } });
    }));
    body.appendChild(el("div", { "class": "eq-label", text: "Estimated delivery" }));
    body.appendChild(chips);
    body.appendChild(el("div", { "class": "estimator-form", style: "margin-bottom:0" }, [
      el("div", { "class": "form-group" }, [el("label", { text: "From" }), from]),
      el("div", { "class": "form-group" }, [el("label", { text: "To (optional)" }), to])
    ]));
    if (!p.ordered) body.appendChild(el("div", { "class": "form-group" }, [el("label", { text: "Order date (optional — helps stuck-parcel alerts)" }), ord]));
    body.appendChild(el("div", { "class": "imp-actions" }, [
      el("button", { "class": "btn btn-primary", text: "Save & next", onclick: function () {
        var f = M.parseDateLoose(from.value); if (!f) { showToast("Pick a 'from' date or a quick option first", "warning"); return; }
        p.expected = f; var t = M.parseDateLoose(to.value); if (t && t !== f) p.expectedEnd = t; else delete p.expectedEnd;
        var o = M.parseDateLoose(ord.value); if (o && !p.ordered) p.ordered = o;
        saved++; saveData(); if (window.questBump) questBump("eta", 1); next();
      } }),
      el("button", { "class": "btn", text: "Skip", onclick: next }),
      el("button", { "class": "btn", text: "No estimate", title: "Stop asking about this parcel", onclick: function () { p.noEta = true; saveData(); next(); } })
    ]));
  }
})();
