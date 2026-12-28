// Parcel Quest — item pictures in the UI: a picture field on the Add/Edit form, thumbnails in the parcel list, the detail view,
// the Customers & upkeep page and the "previous order" picker. Storage and Gist merge live in js/images.js and js/sync.js.
(function () {
  "use strict";
  var I = window.ParcelImages; if (!I) return;
  function $(id) { return document.getElementById(id); }
  var pending;   // undefined = leave as is, "" = remove, data URL = new picture (applied when the parcel is saved)

  function refreshField() {
    var box = $("imgPreview"), item = $("apItem"); if (!box || !item) return;
    var shown = pending === undefined ? I.get(item.value) : pending;
    box.textContent = "";
    if (shown) { var im = document.createElement("img"); im.className = "thumb thumb-lg"; im.alt = ""; im.src = shown; box.appendChild(im); }
    else { var n = document.createElement("span"); n.className = "imp-note"; n.textContent = "No picture yet."; box.appendChild(n); }
    $("imgRemove").style.display = shown ? "" : "none";
    var hint = $("imgHint");
    if (hint) hint.textContent = pending === undefined && shown ? "Shared with every order of this item." : pending ? "Will be saved with this parcel and shared with every order of this item." : "";
  }
  function buildField() {
    var anchor = $("apItem"); if (!anchor || !anchor.parentNode || $("imgGroup")) return;
    var g = document.createElement("div"); g.className = "form-group"; g.id = "imgGroup";
    g.innerHTML = '<label>Item picture (optional)</label><div class="img-row"><div id="imgPreview"></div><div class="img-btns">' +
      '<label class="btn" for="imgFile">📷 Choose picture</label><input type="file" id="imgFile" accept="image/*" hidden>' +
      '<button type="button" class="btn" id="imgRemove" style="display:none">Remove</button></div></div><div class="imp-note" id="imgHint"></div>';
    anchor.parentNode.parentNode.insertBefore(g, anchor.parentNode.nextSibling);
    $("imgFile").addEventListener("change", function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      I.fromFile(f).then(function (t) { pending = t; refreshField(); }, function (e) { showToast("❌ " + e.message, "danger"); });
    });
    $("imgRemove").addEventListener("click", function () { pending = ""; refreshField(); });
    anchor.addEventListener("input", function () { if (pending === undefined) refreshField(); });
  }
  function wrap(name, after) { var o = window[name]; if (typeof o !== "function") return; window[name] = function () { var r = o.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.error(e); } return r; }; }

  document.addEventListener("DOMContentLoaded", function () {
    buildField();
    ["addParcel", "editCurrent", "fillAddForm"].forEach(function (n) { wrap(n, function () { pending = undefined; refreshField(); }); });
    // save the picture together with the parcel (only when the parcel was really saved)
    var origSubmit = window.submitAddParcel;
    window.submitAddParcel = function () {
      var before = parcels.length, item = $("apItem") ? $("apItem").value.trim() : "", edit = $("addParcelModal").dataset.editId, p = pending;
      var r = origSubmit.apply(this, arguments);
      var saved = edit ? !$("addParcelModal").classList.contains("show") : parcels.length > before;
      if (saved && item && p !== undefined) {
        if (p === "") I.remove(item); else if (!I.set(item, p)) showToast("⚠️ Couldn't save the picture (storage is full or the limit of " + I.MAX_IMAGES + " pictures is reached)", "warning");
        pending = undefined; try { renderAll(); } catch (e) {}
      }
      return r;
    };
    // thumbnails
    wrap("openModal", function () {
      var c = $("modalContent"), p = parcels.find(function (x) { return x.id === currentModalId; }), im = p && I.element(p.item, "thumb thumb-xl");
      if (im && c) { var w = document.createElement("div"); w.className = "img-hero"; w.appendChild(im); c.insertBefore(w, c.firstChild); }
    });
  });
})();
