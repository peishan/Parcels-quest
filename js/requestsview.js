// Parcel Quest — "Customers & upkeep" page: two trackers read from the Remark (see js/requests.js).
// Depends on js/model.js, js/requests.js and globals from js/app.js (parcels, showToast, addParcel) and js/importer.js (fillAddForm).
(function () {
  "use strict";
  var R = window.ParcelRequests, M = window.ParcelModel;
  var NAMES_KEY = "parcelQuest_upkeepNames", TAB_KEY = "parcelQuest_reqTab";
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === "text") n.textContent = props[k]; else if (k === "class") n.className = props[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), props[k]); else n[k] = props[k];
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  var tab = lsGet(TAB_KEY) === "customer" ? "customer" : "upkeep";
  function fmt(d) { if (!d) return "—"; var p = d.split("-"); return +p[2] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+p[1] - 1] + " " + p[0]; }
  function money(n) { return "RM" + (Math.round(n * 100) / 100).toFixed(2); }

  window.requestsData = function () { return R.build(parcels, M.todayISO(), lsGet(NAMES_KEY)); };

  window.orderAgain = function (s) {
    addParcel();
    fillAddForm({ tracking: "", platform: s.platform, item: s.item, qty: s.qty, price: s.price, status: "Pending", "for": s["for"], boughtBy: s.boughtBy, ordered: M.todayISO(), category: s.category });
    if ($("apRemark")) $("apRemark").value = s.remark || "";
    if (window.showToast) showToast("Filled from your last order. Add the new tracking number.", "info");
  };

  function dueChip(g) {
    if (g.daysLeft == null) return null;
    var d = g.daysLeft, text = d < 0 ? "overdue " + (-d) + "d" : d === 0 ? "due today" : "due in " + d + "d";
    return el("span", { "class": "cl-chip " + (d < 0 ? "late" : d <= 7 ? "soon" : ""), text: text });
  }
  function gapText(g) {
    if (!g.gap) return "";
    return "repeats about every " + g.gap + " days" + (g.source === "reorder" ? " (your reorder setting)" : " (from your orders)") + (g.due ? " · next around " + fmt(g.due) : "");
  }
  function groupRow(g) {
    return el("div", { "class": "rq-row" }, [
      window.ParcelImages ? ParcelImages.element(g.item) : null,
      el("div", { "class": "rq-main" }, [
        el("div", { "class": "rq-item", text: g.item }),
        el("div", { "class": "imp-note", text: g.n + " order" + (g.n === 1 ? "" : "s") + " · last " + fmt(g.last) + (g.labels.length ? " · " + g.labels.join(", ") : "") + (g.open ? " · " + g.open + " on the way" : "") }),
        g.gap ? el("div", { "class": "imp-note", text: gapText(g) }) : null
      ]),
      dueChip(g),
      el("button", { "class": "btn", text: "🔁 Order again", onclick: function () { orderAgain(g.sample); } })
    ]);
  }
  function section(title, rows, hint) {
    if (!rows.length) return null;
    return el("div", { "class": "card rq-card" }, [el("div", { "class": "card-header" }, [el("div", { "class": "card-title", text: title })]), hint ? el("div", { "class": "imp-hint", text: hint }) : null].concat(rows));
  }

  function render() {
    var tabs = $("reqTabs"), pane = $("reqPane"); if (!tabs || !pane) return;
    var data = requestsData(), v = data[tab];
    tabs.textContent = "";
    [["upkeep", "🧴 Upkeep (" + data.upkeep.stats.total + ")"], ["customer", "🛍️ Customer requests (" + data.customer.stats.total + ")"]].forEach(function (t) {
      tabs.appendChild(el("button", { type: "button", "class": "imp-tab" + (tab === t[0] ? " active" : ""), text: t[1], onclick: function () { tab = t[0]; lsSet(TAB_KEY, tab); render(); } }));
    });
    pane.textContent = "";
    if (tab === "upkeep") {
      var inp = el("input", { type: "text", "class": "imp-input", value: lsGet(NAMES_KEY), placeholder: "e.g. a pet's name, comma separated", autocomplete: "off" });
      inp.addEventListener("change", function () { lsSet(NAMES_KEY, inp.value.trim()); if (window.shareLists) shareLists(); render(); });
      pane.appendChild(el("div", { "class": "card rq-card" }, [
        el("div", { "class": "imp-hint", text: "Orders with “for personal use” in the Remark count as upkeep. Add names here (a pet, a family member) to include remarks like “for Soel”. Saved on this device." }),
        inp]));
    } else {
      pane.appendChild(el("div", { "class": "imp-hint", text: "Orders whose Remark says “for customer” (an extra request someone asked you to order). Kept apart from your own shopping." }));
    }
    var st = v.stats;
    if (!st.total) {
      pane.appendChild(el("div", { "class": "empty-state" }, [el("div", { "class": "empty-state-icon", text: tab === "upkeep" ? "🧴" : "🛍️" }),
        el("div", { text: tab === "upkeep" ? "Nothing yet. Type “for personal use” (or “for <name>”) in the Remark when you add a parcel." : "Nothing yet. Type “for customer” in the Remark when you add a parcel." })]));
      return;
    }
    pane.appendChild(el("div", { "class": "imp-note rq-stats", text: st.total + " orders · " + st.waiting + " waiting · " + st.repeatItems + " repeat item" + (st.repeatItems === 1 ? "" : "s") + (st.dueSoon ? " · " + st.dueSoon + " due within 2 weeks" : "") + " · " + money(st.spent) + " in total" }));
    var waitingRows = v.waiting.map(function (r) {
      return el("div", { "class": "rq-row" }, [el("div", { "class": "rq-main" }, [el("div", { "class": "rq-item", text: r.item }),
        el("div", { "class": "imp-note", text: r.label + " · " + r.status + (r.pickupCode ? " · " + r.pickupCode : "") + " · " + money(r.price) })])]);
    });
    [section("⏳ Waiting for you", waitingRows),
     section("🔁 Repeat orders", v.repeat.map(groupRow), "Soonest due first. “Due” comes from your “reorder after” days if set, otherwise from the gaps between your orders."),
     section("🧾 Ordered once", v.oneOff.map(groupRow), "Tap Order again if it is worth repeating.")].forEach(function (s) { if (s) pane.appendChild(s); });
  }
  window.renderRequests = render;
  window.refreshSharedLists = function () { try { if ($("section-requests") && $("section-requests").classList.contains("active")) render(); } catch (e) {} };

  // "Start from a previous order" on the Add form: pick an earlier item and the form fills in (tracking number left blank).
  function useTemplate(t) {
    fillAddForm({ tracking: "", platform: t.platform, item: t.item, qty: t.qty, price: t.price, status: "Pending", "for": t["for"], boughtBy: t.boughtBy, ordered: M.todayISO(), category: t.category });
    if ($("apRemark")) $("apRemark").value = t.remark || "";
    if ($("apReorder") && t.reorderDays) $("apReorder").value = t.reorderDays;
    if ($("tplQ")) { $("tplQ").value = ""; showTemplates(); }
    if ($("apTracking")) $("apTracking").focus();
  }
  function showTemplates() {
    var box = $("tplList"), q = $("tplQ"); if (!box || !q) return;
    box.textContent = "";
    var list = R.templates(typeof parcels !== "undefined" ? parcels : [], q.value, 6);
    if (!list.length) { box.appendChild(el("div", { "class": "imp-note", text: q.value ? "No earlier order matches." : "No earlier orders yet." })); return; }
    list.forEach(function (t) {
      box.appendChild(el("button", { type: "button", "class": "tpl-chip", title: t.n + " earlier order" + (t.n === 1 ? "" : "s") + ", last " + fmt(t.last), onclick: function () { useTemplate(t); } },
        [window.ParcelImages ? ParcelImages.element(t.item) : null, el("span", { "class": "tpl-item", text: t.item }), el("span", { "class": "tpl-meta", text: t.platform + " · RM" + (Math.round(t.price * 100) / 100) + (t.qty > 1 ? " · ×" + t.qty : "") })]));
    });
  }
  document.addEventListener("DOMContentLoaded", function () {
    var anchor = $("apTracking"); if (!anchor || !anchor.parentNode) return;
    var q = el("input", { type: "text", id: "tplQ", "class": "imp-input", placeholder: "Type to search, e.g. serum", autocomplete: "off" });
    q.addEventListener("input", showTemplates);
    var g = el("div", { "class": "form-group", id: "tplGroup" }, [el("label", { text: "Start from a previous order (optional)" }), q, el("div", { id: "tplList", "class": "tpl-list" })]);
    anchor.parentNode.parentNode.insertBefore(g, anchor.parentNode);
    var origAdd = window.addParcel;
    window.addParcel = function () { var r = origAdd.apply(this, arguments); g.style.display = ""; q.value = ""; showTemplates(); return r; };
    var origEdit = window.editCurrent;
    if (origEdit) window.editCurrent = function () { var r = origEdit.apply(this, arguments); g.style.display = "none"; return r; };
  });

  var origShow = window.showSection;
  window.showSection = function (name) { var r = origShow && origShow.apply(this, arguments); if (name === "requests") { try { render(); } catch (e) { console.error(e); } } return r; };
  var origAll = window.renderAll;
  window.renderAll = function () {
    var r = origAll && origAll.apply(this, arguments);
    try { if ($("section-requests") && $("section-requests").classList.contains("active")) render(); } catch (e) {}
    return r;
  };
})();
