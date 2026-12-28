// Parcel Quest — one small picture per item (not per parcel), so a repeat order shows the same picture.
// Pictures are shrunk to a 112px square JPEG (a few KB) and kept in this browser; they follow you to other devices in a separate
// Gist file and are only ever added, never overwritten or removed by a sync. They are never part of the repo.
(function (root) {
  "use strict";
  var KEY = "parcelQuest_images", MAX_IMAGES = 600, MAX_LEN = 30000, SIZE = 112, PREFIX = "data:image/jpeg;base64,";

  /** Same product across orders despite different wording of quantity/size (see js/requests.js itemKey). */
  function keyOf(item) {
    var R = root.ParcelRequests || (typeof require === "function" ? safeRequire("./requests.js") : null);
    var k = R && R.itemKey ? R.itemKey(item) : "";
    return k || String(item || "").toLowerCase().trim().slice(0, 60);
  }
  function safeRequire(p) { try { return require(p); } catch (e) { return null; } }
  function validThumb(s) { return typeof s === "string" && s.indexOf(PREFIX) === 0 && s.length <= MAX_LEN && /^[A-Za-z0-9+\/=]+$/.test(s.slice(PREFIX.length)); }
  function clean(map) {
    var out = {}; if (!map || typeof map !== "object") return out;
    Object.keys(map).forEach(function (k) { if (k && k.length <= 80 && validThumb(map[k])) out[k] = map[k]; });
    return out;
  }
  /** Add-only: keeps every picture in `local`, adds the ones only in `remote` (up to the cap). Returns how many were added. */
  function merge(local, remote) {
    var added = 0, r = clean(remote);
    Object.keys(r).forEach(function (k) { if (!local[k] && Object.keys(local).length < MAX_IMAGES) { local[k] = r[k]; added++; } });
    return added;
  }
  function signature(map) { return Object.keys(clean(map)).sort().join("|"); }

  var api = { keyOf: keyOf, validThumb: validThumb, clean: clean, merge: merge, signature: signature, MAX_IMAGES: MAX_IMAGES, SIZE: SIZE };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.ParcelImages = api;

  // ------------------------------------------------------------------ browser part
  function load() { try { return clean(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return {}; } }
  function store(map) { try { localStorage.setItem(KEY, JSON.stringify(map)); return true; } catch (e) { return false; } }
  api.all = load;
  api.count = function () { return Object.keys(load()).length; };
  api.get = function (item) { return load()[keyOf(item)] || ""; };
  api.set = function (item, thumb) {
    var m = load(), k = keyOf(item);
    if (!k || !validThumb(thumb)) return false;
    if (!m[k] && Object.keys(m).length >= MAX_IMAGES) return false;
    m[k] = thumb; var ok = store(m); if (ok) changed(); return ok;
  };
  api.remove = function (item) { var m = load(); delete m[keyOf(item)]; var ok = store(m); if (ok) changed(); return ok; };
  api.mergeIn = function (remote) { var m = load(), n = merge(m, remote); if (n) { store(m); } return n; };
  function changed() { try { if (window.saveData) saveData(); } catch (e) {} }   // lets Gist sync notice a new picture
  /** <img> markup for lists, or "" when this item has no picture. The data is validated, so it is safe to place in an attribute. */
  api.html = function (item, cls) { var t = api.get(item); return t ? '<img class="' + (cls || "thumb") + '" alt="" src="' + t + '">' : ""; };
  api.element = function (item, cls) { var t = api.get(item); if (!t) return null; var i = document.createElement("img"); i.className = cls || "thumb"; i.alt = ""; i.src = t; return i; };

  /** A picked photo -> centred square JPEG data URL. */
  api.fromFile = function (file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(new Error("Choose an image file"));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var s = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - s) / 2, sy = (img.naturalHeight - s) / 2;
          var c = document.createElement("canvas"); c.width = c.height = SIZE; var g = c.getContext("2d");
          g.fillStyle = "#fff"; g.fillRect(0, 0, SIZE, SIZE); g.drawImage(img, sx, sy, s, s, 0, 0, SIZE, SIZE);
          var out = c.toDataURL("image/jpeg", 0.7); URL.revokeObjectURL(url);
          validThumb(out) ? resolve(out) : reject(new Error("That picture is too detailed to shrink"));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Couldn't read that image")); };
      img.src = url;
    });
  };
})(typeof window !== "undefined" ? window : this);
