const assert = require("assert"); const { open, run, serve, chromium } = require("./lib");
run("PWA: manifest + icons, install card, home-screen shortcuts, works offline, update banner", async ({ url, browser }) => {
  const { ctx, page, errors } = await open(browser, url); page.setDefaultTimeout(8000); const step = (n) => console.log("step", n);
  // manifest and icons
  const m = await page.evaluate(() => fetch("manifest.webmanifest").then(r => r.json()));
  assert.strictEqual(m.display, "standalone"); assert(m.id && m.start_url && m.scope && m.name && m.short_name);
  assert.deepStrictEqual(m.shortcuts.map(s => s.url).sort(), ["./index.html?action=add", "./index.html?section=pickup", "./index.html?section=today"]);
  for (const ic of m.icons) {
    const dim = await page.evaluate((src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => rej(new Error("missing " + src)); i.src = src; }), ic.src);
    assert.deepStrictEqual(dim, ic.sizes.split("x").map(Number), ic.src);
  }
  assert(["any", "maskable"].every(p => m.icons.some(i => i.purpose === p && i.sizes === "512x512")), "separate any and maskable 512 icons");
  assert.strictEqual(await page.$eval('link[rel="apple-touch-icon"]', e => e.getAttribute("href")), "apple-touch-icon.png");
  assert.strictEqual(await page.$eval('meta[name="apple-mobile-web-app-capable"]', e => e.content), "yes");

  step(1);
  // install card: which instructions show
  assert.deepStrictEqual(await page.evaluate(() => [pwaMode({ standalone: true }), pwaMode({ standalone: false, hasPrompt: true }),
    pwaMode({ standalone: false, hasPrompt: false, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" }), pwaMode({ standalone: false, hasPrompt: false, ua: "Mozilla/5.0 (X11; Linux x86_64)" })]), ["installed", "prompt", "ios", "other"]);
  await page.evaluate(() => showSection("settings"));
  assert(/browser's menu/.test(await page.$eval("#pwaBody", e => e.textContent)), "no prompt yet -> menu instructions");
  await page.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({ outcome: "accepted" }); window.dispatchEvent(e); });
  await page.click("#pwaBody >> text=Install Parcel Quest"); assert.strictEqual(await page.evaluate(() => window.__prompted), 1, "tapping the button shows the browser's install prompt");
  assert(!/Install Parcel Quest/.test(await page.$eval("#pwaBody", e => e.textContent)), "the button goes away once used");

  step(2);
  // shortcuts
  for (const [q, check] of [["?section=pickup", () => document.getElementById("section-pickup").classList.contains("active")], ["?action=add", () => document.getElementById("addSheet").classList.contains("show")]]) {
    const p2 = await ctx.newPage(); await p2.goto(url + q); await p2.waitForTimeout(900);
    assert(await p2.evaluate(check), "shortcut " + q); assert.strictEqual(await p2.evaluate(() => location.search), "", "the address is cleaned up"); await p2.close();
  }

  step(3);
  // offline: the service worker has the app files
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(800);
  await page.reload(); await page.waitForTimeout(800);   // now controlled by the worker
  const cached = await page.evaluate(async () => { const keys = await caches.keys(); const c = await caches.open(keys[0]); return (await c.keys()).map(r => new URL(r.url).pathname.split("/").pop()); });
  ["index.html", "pwa.js", "manifest.webmanifest", "apple-touch-icon.png", "icon-maskable-512.png", "version.js"].forEach(f => assert(cached.includes(f), "cached: " + f));
  await ctx.setOffline(true); await page.reload(); await page.waitForTimeout(800);
  assert(/Parcel Quest/.test(await page.title()) && await page.$("#section-today"), "the app opens with no network");
  await ctx.setOffline(false);

  step(4);
  // update banner
  await page.evaluate(() => pwaShowUpdate()); assert(/new version is ready/.test(await page.$eval("#pwaUpdate", e => e.textContent)));
  await page.click("#pwaUpdate >> text=Later"); assert.strictEqual(await page.$("#pwaUpdate"), null);
  const real = errors.filter(e => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
  assert.deepStrictEqual(real, [], JSON.stringify(real));
});
