// Shared helpers for the browser tests. Run any test with `node tests/e2e/<name>.test.js`, or all with `node tests/e2e/run.js`.
// Needs Playwright (`require('playwright')`). No Python or other server needed: a tiny static server is started on a random port.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end("not found"); }
      res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
    }).listen(0, () => resolve({ url: "http://localhost:" + srv.address().port + "/index.html", close: () => srv.close() }));
  });
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const todayISO = (n = 0) => { const d = new Date(Date.now() + n * 86400000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const P = (i, o) => Object.assign({ id: i, tracking: "TRK" + String(i).padStart(4, "0"), platform: "Shopee", category: "Others", item: "Parcel " + i, qty: 1, price: 10 + i, pickupCode: "", nujCost: 0, status: "Pending", remark: "", for: "San" }, o);

/** Opens the app in a fresh browser context, with `data` (an array of parcels) saved before the app starts. */
async function open(browser, url, { data = null, viewport = { width: 390, height: 844 }, touch = false, storage = {}, permissions = [] } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, permissions });
  await ctx.addInitScript(([d, st]) => { if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded", "1");
    if (d) localStorage.setItem("parcelQuest_data", JSON.stringify(d)); Object.keys(st).forEach(k => localStorage.setItem(k, st[k])); }, [data, storage]);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => { try { closeLevelup(); } catch (e) {} });
  return { ctx, page, errors };
}
async function run(name, fn) {
  const srv = await serve(), browser = await chromium.launch();
  try { await fn({ url: srv.url, browser }); console.log("PASS " + name); }
  catch (e) { console.error("FAIL " + name + ": " + (e && e.message)); process.exitCode = 1; }
  finally { await browser.close(); srv.close(); }
}
module.exports = { serve, open, run, PNG, P, todayISO, chromium };
