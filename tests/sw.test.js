// Guards the offline shell: the service worker's file list must have no duplicates (the browser rejects them), only real files,
// and every script/stylesheet/icon the page loads. Run: node tests/sw.test.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."); let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok - " + name); };
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8"), html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const shell = eval(sw.match(/APP_SHELL = (\[[^\]]*\])/)[1]);
const file = (u) => u === "./" ? "index.html" : u.replace(/^\.\//, "");
t("shell list: no duplicates, every entry is a real file", () => {
  assert.deepStrictEqual(shell.filter((u, i) => shell.indexOf(u) !== i), [], "duplicate entries make Cache.addAll fail");
  shell.forEach(u => assert.ok(fs.existsSync(path.join(root, file(u))), "missing " + u));
});
t("shell list covers every script, stylesheet and icon index.html loads", () => {
  const used = [...html.matchAll(/<script src="([^"]+)"/g), ...html.matchAll(/<link rel="(?:stylesheet|manifest|apple-touch-icon)" href="([^"]+)"/g), ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
  assert.ok(used.length > 20);
  [...new Set(used)].forEach(u => assert.ok(shell.map(file).includes(u), "not cached for offline: " + u));
});
t("manifest icons and shortcuts point at real files and are cached", () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  m.icons.forEach(i => { assert.ok(fs.existsSync(path.join(root, file(i.src))), i.src); assert.ok(shell.map(file).includes(file(i.src)), "icon not cached: " + i.src); });
  assert.ok(m.icons.some(i => i.purpose === "maskable") && m.icons.some(i => i.purpose === "any"));
});
t("fetch handler: a 404 from the host is never cached and the saved copy is served instead", () => {
  const vm = require("vm"); const handlers = {}, stored = {}, puts = [];
  const mk = (ok, body) => ({ ok, status: ok ? 200 : 404, body, clone() { return this; } });
  const ctx = { URL, self: { location: { origin: "https://x.test" }, addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim() {} } }, Promise,
    caches: { open: () => Promise.resolve({ put: (r, res) => { puts.push(r.url); return Promise.resolve(); }, add: () => Promise.resolve() }), match: (r) => Promise.resolve(stored[typeof r === "string" ? r : r.url]), keys: () => Promise.resolve([]) },
    fetch: (req) => Promise.resolve(ctx.__next) };
  vm.createContext(ctx); vm.runInContext(sw.replace(/^const /gm, "var "), ctx);
  const run = (url, next, mode) => { ctx.__next = next; let out; handlers.fetch({ request: { method: "GET", url, mode: mode || "same-origin" }, respondWith: (p) => { out = p; } }); return out; };
  stored["https://x.test/app/index.html"] = mk(true, "saved app");
  return Promise.all([
    run("https://x.test/app/index.html", mk(false, "GitHub 404 page")).then(r => assert.strictEqual(r.body, "saved app")),
    run("https://x.test/app/js/never-saved.js", mk(false, "404")).then(r => assert.strictEqual(r.body, "404")),
    run("https://x.test/app/index.html", mk(true, "fresh app")).then(r => assert.strictEqual(r.body, "fresh app"))
  ]).then(() => { assert.deepStrictEqual(puts, ["https://x.test/app/index.html"], "only the good response was cached"); console.log("ok - 404s are not cached (async)"); });
});
console.log("\n" + n + " tests passed");
