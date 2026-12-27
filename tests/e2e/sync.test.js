const assert = require("assert"); const { open, run, P } = require("./lib");
// A tiny pretend GitHub Gist: GET returns the file, PATCH replaces it.
async function fakeGist(ctx, initial, opts = {}) {
  const g = { file: initial, gets: 0, patches: 0, status: opts.status || 200 };
  await ctx.route("https://api.github.com/gists/**", async (route) => {
    const req = route.request();
    if (g.status !== 200) return route.fulfill({ status: g.status, contentType: "application/json", body: "{}" });
    if (req.method() === "PATCH") { g.patches++; g.file = JSON.parse(req.postData()).files["parcel_quest_data.json"].content; return route.fulfill({ status: 200, contentType: "application/json", body: "{}" }); }
    g.gets++; route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "g1", files: g.file ? { "parcel_quest_data.json": { content: g.file } } : {} }) });
  });
  return g;
}
const SYNC = { parcelQuest_gistId: "g1", parcelQuest_gistToken: "ghp_test", parcelQuest_autoSync: "0" };

run("sync: merges both ways, never overwrites, pushes once, deletions travel", async ({ url, browser }) => {
  // device B deletes parcel 2 and uploads that record
  const b = await open(browser, url, { data: [P(2, { tracking: "TRKB2", item: "Doomed" })] });
  await b.page.evaluate(() => { const gone = parcels.splice(0, 1); recordParcelDeletions(gone); saveData(); });
  const tombs = await b.page.evaluate(() => getTombstones());
  const remote = { parcels: [P(1, { tracking: "TRKR1", item: "From the Gist" })], priceHistory: [], player: {}, meta: { deleted: tombs } };
  const a = await open(browser, url, { data: [P(5, { tracking: "TRKL5", item: "Only here" }), P(2, { tracking: "TRKB2", item: "Doomed" })], storage: SYNC });
  const g = await fakeGist(a.ctx, JSON.stringify(remote));
  await a.page.evaluate(() => syncNow(true)); await a.page.waitForTimeout(700);
  const items = await a.page.evaluate(() => parcels.map(p => p.item).sort());
  assert.deepStrictEqual(items, ["From the Gist", "Only here"], "remote added, local kept, deleted one removed: " + items);
  assert.strictEqual(g.patches, 1, "one upload of the merged result");
  const pushed = JSON.parse(g.file); assert.deepStrictEqual(pushed.parcels.map(p => p.item).sort(), ["From the Gist", "Only here"]);
  // already in step: syncing again uploads nothing
  await a.page.evaluate(() => syncNow(true)); await a.page.waitForTimeout(500);
  assert.strictEqual(g.patches, 1, "no repeat upload");
  // an empty Gist gets the data
  const c = await open(browser, url, { data: [P(9, { item: "Fresh" })], storage: SYNC }); const g2 = await fakeGist(c.ctx, null);
  await c.page.evaluate(() => syncNow(true)); await c.page.waitForTimeout(600);
  assert.strictEqual(g2.patches, 1); assert.strictEqual(JSON.parse(g2.file).parcels.length, 1);
  assert.deepStrictEqual([a.errors, b.errors, c.errors].flat().filter(e => !/40[134]|Failed to load resource/.test(e)), []);
});

run("sync: a bad token or missing Gist is reported and nothing is lost", async ({ url, browser }) => {
  const a = await open(browser, url, { data: [P(1, { item: "Keep me" })], storage: SYNC }); const g = await fakeGist(a.ctx, null, { status: 401 });
  await a.page.evaluate(() => syncNow(true)); await a.page.waitForTimeout(600);
  assert.deepStrictEqual(await a.page.evaluate(() => parcels.map(p => p.item)), ["Keep me"]);
  assert.strictEqual(g.patches, 0);
  // no Gist set up: manual sync just says so
  const d = await open(browser, url, { data: [P(1)] }); assert.strictEqual(await d.page.evaluate(() => syncNow(true)), false);
});
