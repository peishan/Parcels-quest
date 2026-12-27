// Parcel Quest — "By item" card on the NUJ Estimator page (logic in js/nujest.js).
(function () {
  "use strict";
  var E = window.NujEstimate, TXT = "parcelQuest_nujLines", ALI = "parcelQuest_nujAliases";
  function $(id) { return document.getElementById(id); }
  function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function money(n) { return "$" + n.toFixed(2); }
  function row(label, value, note) {
    var d = document.createElement("div"); d.className = "estimate-row";
    var a = document.createElement("span"); a.className = "modal-label"; a.textContent = label;
    var b = document.createElement("span"); b.className = "modal-value"; b.textContent = value;
    d.appendChild(a); d.appendChild(b);
    if (note) { var c = document.createElement("div"); c.className = "imp-note"; c.textContent = note; d.appendChild(c); }
    return d;
  }
  window.renderItemEstimate = function () {
    var out = $("itemEstOut"), box = $("itemEstText"), ali = $("itemEstAlias"); if (!out || !box) return;
    set(TXT, box.value); var before = get(ALI); set(ALI, ali.value); if (before !== ali.value && window.shareLists) shareLists();
    var r = E.estimateAll(box.value, (typeof parcels !== "undefined" ? parcels : []), ali.value);
    out.textContent = "";
    if (!r.rows.length) { var e = document.createElement("div"); e.className = "imp-note"; e.textContent = "One item per line, for example: 5 packs kopi chelims"; out.appendChild(e); return; }
    r.rows.forEach(function (x) {
      out.appendChild(row(x.qty + " × " + x.name, money(x.fee), x.source === "nokeyword" ? "No item name found, so this is the general fee. Add the item's name." : x.source === "history"
        ? "From " + x.matched + " past parcel" + (x.matched === 1 ? "" : "s") + " with these keywords" + (x.low !== x.high ? " (range " + money(x.low) + " to " + money(x.high) + ")" : "")
        : "No past parcel matches, so this is the general fee for " + x.qty + " item" + (x.qty === 1 ? "" : "s")));
    });
    if (r.rows.length > 1) {
      out.appendChild(row("Total, separate parcels", money(r.total)));
      out.appendChild(row("If all in one parcel (" + r.qty + " items)", money(r.oneParcel), "General fee only. Keyword weights apply per line."));
    }
  };
  document.addEventListener("DOMContentLoaded", function () {
    var box = $("itemEstText"), ali = $("itemEstAlias"); if (!box) return;
    box.value = get(TXT); ali.value = get(ALI);
    box.addEventListener("input", renderItemEstimate); ali.addEventListener("input", renderItemEstimate); renderItemEstimate();
  });
  var prevRefresh = window.refreshSharedLists;
  window.refreshSharedLists = function () { if (prevRefresh) prevRefresh(); var a = $("itemEstAlias"); if (a && a !== document.activeElement && get(ALI) !== a.value) { a.value = get(ALI); renderItemEstimate(); } };
  var orig = window.calculateEstimate;
  window.calculateEstimate = function () { var r = orig && orig.apply(this, arguments); try { renderItemEstimate(); } catch (e) {} return r; };
})();
