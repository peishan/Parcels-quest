// Parcel Quest — Gist sync: pull -> merge -> push, automatically a few seconds after each change.
// Merge only ever ADDS to this device (plus applying deletions made elsewhere), so a stale device can never wipe newer data;
// the Gist keeps every revision as well. Depends on js/model.js, js/today.js (meta + deletion records) and globals from js/app.js.
(function () {
  "use strict";
  var M = window.ParcelModel;
  var FILE = "parcel_quest_data.json", IMG_FILE = "parcel_quest_images.json";
  var DEBOUNCE_MS = parseInt((function () { try { return localStorage.getItem("parcelQuest_syncDelayMs"); } catch (e) { return ""; } })(), 10) || 8000;   // seconds after the last change; overridable for tests
  var st = { busy: false, rerun: false, timer: null, lastHash: "", syncing: false, error: "", last: 0 };

  function $(id) { return document.getElementById(id); }
  function ls(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function cfg() { return { id: ls("parcelQuest_gistId").trim(), token: ls("parcelQuest_gistToken").trim(), auto: ls("parcelQuest_autoSync") === "1" }; }

  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); }
  var PP = window.ParcelParse;
  function logKey(l) { try { return PP.pickupLogKey(l); } catch (e) { return ""; } }
  function listsKey(l) { try { return window.sharedListsKey(l); } catch (e) { return ""; } }
  function imgSig(map) { try { return window.ParcelImages ? ParcelImages.signature(map) : ""; } catch (e) { return ""; } }
  function localHash(noImages) { var h = hash(M.canonList(parcels, getTombstones()) + "|" + logKey(window.getPickupLog && getPickupLog()) + "|" + listsKey(getParcelMeta().lists)); return noImages ? h : h + "|" + imgSig(window.ParcelImages && ParcelImages.all()); }
  var fp = {};   // parcel key -> content fingerprint, to notice which parcels were edited (and stamp them)

  function headers(token) {
    var h = { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" };
    if (token) h["Authorization"] = "Bearer " + token;
    return h;
  }
  function api(url, opts, token) {
    opts = opts || {}; opts.headers = Object.assign(headers(token), opts.headers || {});
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) throw new Error("GitHub rejected the token (401)");
      if (r.status === 404) throw new Error("Gist not found (404) — check the ID and token");
      if (r.status === 403 || r.status === 429) throw new Error("GitHub rate limit or permission problem (" + r.status + ")");
      if (!r.ok) throw new Error("GitHub error " + r.status);
      return r.json();
    });
  }
  function remoteContent(g) {
    var f = g.files && g.files[FILE];
    if (!f) return Promise.resolve(null);
    if (f.truncated && f.raw_url) return fetch(f.raw_url).then(function (r) { return r.text(); });
    return Promise.resolve(f.content);
  }

  /** The pictures file in the Gist -> { key: dataURL } (empty when there is none or it can't be read). */
  function readImages(files) {
    var f = files && files[IMG_FILE]; if (!f || !window.ParcelImages) return Promise.resolve({});
    var p = f.truncated && f.raw_url ? fetch(f.raw_url).then(function (r) { return r.text(); }) : Promise.resolve(f.content);
    return p.then(function (t) { try { return ParcelImages.clean(JSON.parse(t)); } catch (e) { return {}; } }, function () { return {}; });
  }

  // ---------------------------------------------------------------- status line (More menu)
  function ago(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago"; if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago";
  }
  function renderStatus() {
    var el = $("syncStatus"); if (!el) return;
    var c = cfg(), txt;
    if (st.syncing) txt = "☁️ syncing…";
    else if (st.error) txt = "☁️ sync problem: " + st.error;
    else if (!c.id || !c.token) txt = "☁️ not set up";
    else if (!c.auto) txt = "☁️ auto-sync off" + (st.last ? " · last " + ago(st.last) : "");
    else txt = st.last ? "☁️ synced " + ago(st.last) : "☁️ waiting to sync";
    el.textContent = txt; el.title = "Tap to sync now";
    el.classList.toggle("bad", !!st.error);
  }

  // ---------------------------------------------------------------- the sync
  /**
   * @param {boolean} manual  true when the user pressed "Sync now" (shows toasts and syncs even if auto-sync is off)
   * Pull the Gist, add anything missing here (skipping parcels deleted on another device), apply deletions made elsewhere,
   * then upload if the Gist differs from this device.
   */
  window.syncNow = function (manual) {
    var c = cfg();
    if (!c.id || !c.token) { if (manual) showToast("Set your Gist ID and token in Settings → Gist Sync first", "warning"); renderStatus(); return Promise.resolve(false); }
    if (!manual && !c.auto) { renderStatus(); return Promise.resolve(false); }
    if (st.busy) { st.rerun = true; return Promise.resolve(false); }
    st.busy = true; st.syncing = true; st.error = ""; renderStatus();
    clearTimeout(st.timer);

    var gistFiles = null;
    return api("https://api.github.com/gists/" + c.id, {}, c.token).then(function (g) {
      gistFiles = g.files || {};
      return remoteContent(g);
    }).then(function (text) {
      var remote = null;
      if (text) { try { remote = JSON.parse(text); } catch (e) { throw new Error("the Gist file isn't valid JSON"); } }
      var added = 0, updated = 0, removed = 0, skipped = 0;
      if (remote && Array.isArray(remote.parcels)) {
        // safety net: if this sync is going to change anything here, keep a copy of what we have first
        try {
          var tombs = M.mergeTombstones(getTombstones(), remote.meta && remote.meta.deleted);
          var probe = JSON.parse(JSON.stringify(parcels)), gone = M.applyTombstones(probe, tombs);
          var plan = M.mergeParcels(probe, remote.parcels, { sync: true, tombstones: tombs });
          if ((gone || plan.added || plan.updated) && window.ParcelBackup) ParcelBackup.snapshotNow("Before syncing with the Gist", "safety");
        } catch (e) {}
        // 1) deletions made on other devices (merged into our records), applied here
        if (remote.meta && window.setParcelMeta) setParcelMeta(remote.meta, true);
        removed = applyRemoteDeletions();
        // 2) add what we're missing (never removing or overwriting), skipping anything deleted elsewhere
        var r = M.mergeParcels(parcels, remote.parcels, { sync: true, tombstones: getTombstones() });
        added = r.added; updated = r.updated; skipped = r.skipped;
        if (remote.priceHistory && Array.isArray(remote.priceHistory) && remote.priceHistory.length > priceHistory.length) {
          var seen = {}; priceHistory.forEach(function (p) { seen[(p.item || "") + "|" + (p.platform || "") + "|" + p.price + "|" + (p.date || "")] = 1; });
          remote.priceHistory.forEach(function (p) { var k = (p.item || "") + "|" + (p.platform || "") + "|" + p.price + "|" + (p.date || ""); if (!seen[k]) { priceHistory.push(p); seen[k] = 1; } });
        }
        if (added || updated || removed) { st.syncing = true; saveData(); renderAll(); }
      }
      // 2b) pictures: add the Gist's pictures we don't have (never overwrite), and note whether the Gist is missing any of ours
      return readImages(gistFiles).then(function (remoteImgs) {
        // 3) push if the Gist doesn't already match this device
        // compare content only (not order, local ids or edit stamps), so devices don't keep re-uploading the same data
        var remoteClean = remote && Array.isArray(remote.parcels) ? JSON.parse(JSON.stringify(remote.parcels)) : null;
        if (remoteClean) M.sanitizeParcels(remoteClean);
        var remoteHash = remoteClean ? hash(M.canonList(remoteClean, (remote.meta && remote.meta.deleted) || {}) + "|" + logKey(remote.meta && remote.meta.pickups) + "|" + listsKey(remote.meta && remote.meta.lists)) : "";
        var imgPush = false;
        if (window.ParcelImages) {
          var addedImgs = ParcelImages.mergeIn(remoteImgs), localImgs = ParcelImages.all();
          imgPush = Object.keys(localImgs).some(function (k) { return !remoteImgs[k]; });
          if (addedImgs) { try { renderAll(); } catch (e) {} }
        }
        var mine = localHash();                                   // includes pictures: remembered so only real changes start a sync
        var needPush = !remoteClean || remoteHash !== localHash(true) || imgPush;
        var done = function () {
          st.last = Date.now(); st.lastHash = mine; lsSet("parcelQuest_lastSync", String(st.last));
          if (manual || added || removed) {
            var parts = [];
            if (added) parts.push(added + " added"); if (removed) parts.push(removed + " removed"); if (updated) parts.push(updated + " updated");
            showToast("☁️ Synced" + (parts.length ? ": " + parts.join(", ") : " — everything is up to date"), "success");
          }
        };
        if (!needPush) { done(); return; }
        var body = JSON.stringify({ files: (function () { var o = {}; o[FILE] = { content: JSON.stringify({ parcels: parcels, priceHistory: priceHistory, player: player, meta: getParcelMeta(), exportedAt: new Date().toISOString() }, null, 2) }; if (window.ParcelImages && Object.keys(ParcelImages.all()).length) o[IMG_FILE] = { content: JSON.stringify(ParcelImages.all()) }; return o; })() });
        return api("https://api.github.com/gists/" + c.id, { method: "PATCH", body: body, headers: { "content-type": "application/json" } }, c.token).then(done);
      });
    }).catch(function (e) {
      st.error = e.message || "failed";
      if (manual) showToast("❌ Sync failed: " + st.error, "danger");
      console.warn("sync failed:", e);
    }).then(function () {
      st.busy = false; st.syncing = false; renderStatus();
      if (st.rerun) { st.rerun = false; schedule(); }
      return !st.error;
    });
  };

  // ---------------------------------------------------------------- automatic: a few seconds after each change
  function schedule() {
    var c = cfg();
    if (!c.auto || !c.id || !c.token) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(function () { syncNow(false); }, DEBOUNCE_MS);
  }
  var origSave = window.saveData;
  window.saveData = function () {
    // stamp parcels edited since the last save (unless this save is applying a sync, which keeps the stamps it received)
    try { M.stampParcels(parcels, fp, Date.now(), !st.syncing); } catch (e) {}
    var r = origSave.apply(this, arguments);
    if (!st.syncing) { try { if (localHash() !== st.lastHash) schedule(); } catch (e) {} }
    return r;
  };
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && st.timer) { clearTimeout(st.timer); st.timer = null; syncNow(false); }
  });
  window.addEventListener("online", function () { schedule(); });

  window.refreshSyncStatus = renderStatus;
  st.last = parseInt(ls("parcelQuest_lastSync"), 10) || 0;
  renderStatus(); setInterval(renderStatus, 30000);
  // the page may have loaded before localHash is meaningful; baseline it so only real edits trigger an upload
  try { M.stampParcels(parcels, fp, Date.now(), false); st.lastHash = localHash(); } catch (e) {}
})();
