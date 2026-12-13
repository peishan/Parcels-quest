// Parcel Quest — PWA helpers: "Install the app" card, "new version ready" banner and home-screen shortcut links.
// The manifest and service worker themselves are manifest.webmanifest and sw.js.
(function () {
  "use strict";
  var deferred = null;          // the browser's install prompt, when it offers one (Chrome, Edge, Samsung Internet on Android/desktop)
  function $(id) { return document.getElementById(id); }
  function isStandalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  function isIOS(ua) { ua = ua || navigator.userAgent || ""; return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1); }

  /** "installed" | "prompt" (one tap installs) | "ios" (Share -> Add to Home Screen) | "other" (browser menu). Options let tests pass fake values. */
  window.pwaMode = function (o) {
    o = o || {};
    var standalone = o.standalone != null ? o.standalone : isStandalone();
    var prompt = o.hasPrompt != null ? o.hasPrompt : !!deferred;
    if (standalone) return "installed";
    if (prompt) return "prompt";
    return isIOS(o.ua) ? "ios" : "other";
  };

  function render() {
    var box = $("pwaBody"); if (!box) return;
    box.textContent = "";
    var mode = pwaMode(), line = document.createElement("div");
    if (mode === "installed") line.textContent = "✅ You're using the installed app. It keeps working offline: your parcels are saved on this device.";
    else if (mode === "prompt") {
      line.textContent = "Add Parcel Quest to your home screen: it opens full screen like an app and works offline.";
      var b = document.createElement("button"); b.className = "btn btn-primary"; b.textContent = "📲 Install Parcel Quest"; b.style.marginTop = "10px"; b.addEventListener("click", window.pwaInstall);
      box.appendChild(line); box.appendChild(b); return;
    }
    else if (mode === "ios") line.textContent = "On iPhone or iPad, open this page in Safari, tap the Share button (the square with an arrow), then “Add to Home Screen”.";
    else line.textContent = "Open your browser's menu and choose “Install app” or “Add to Home screen”. It then opens full screen and works offline.";
    box.appendChild(line);
  }

  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; render(); });
  window.addEventListener("appinstalled", function () { deferred = null; render(); if (window.showToast) showToast("📲 Installed — find Parcel Quest on your home screen", "success"); });
  window.pwaInstall = function () {
    if (!deferred) return;
    var d = deferred; deferred = null;
    d.prompt();
    Promise.resolve(d.userChoice).then(function () {}, function () {}).then(render);
  };

  // A new version was deployed and took over: offer a reload (the page on screen is still the old one).
  function showUpdate() {
    if ($("pwaUpdate")) return;
    var bar = document.createElement("div"); bar.id = "pwaUpdate"; bar.className = "pwa-update"; bar.setAttribute("role", "status");
    var t = document.createElement("span"); t.textContent = "A new version is ready.";
    var b = document.createElement("button"); b.className = "btn"; b.textContent = "Reload"; b.addEventListener("click", function () { location.reload(); });
    var x = document.createElement("button"); x.className = "btn"; x.textContent = "Later"; x.addEventListener("click", function () { bar.remove(); });
    bar.appendChild(t); bar.appendChild(b); bar.appendChild(x); document.body.appendChild(bar);
  }
  window.pwaShowUpdate = showUpdate;
  if ("serviceWorker" in navigator) {
    var had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (!had) { had = true; return; } showUpdate(); });
  }

  document.addEventListener("DOMContentLoaded", render);
  if (document.readyState !== "loading") render();
  try { matchMedia("(display-mode: standalone)").addEventListener("change", render); } catch (e) {}
})();
