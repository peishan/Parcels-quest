const assert = require("assert"); const { open, run, P } = require("./lib");
const many = n => Array.from({ length: n }, (_, i) => P(i + 1, { item: "Item " + (i + 1) }));

run("restore: merge keeps everything and saves a backup first; replace warns and can be undone; bad JSON is refused", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1, { item: "Mine" }), P(2, { item: "Also mine" })] });
  const dialogs = []; page.on("dialog", d => { dialogs.push(d.message()); d.accept(); });
  const set = txt => page.evaluate(t => { openRestore(); document.getElementById("rsText").value = t; }, txt);
  await set("{ not json"); await page.evaluate(() => restoreFromText("merge"));
  assert.strictEqual(await page.evaluate(() => parcels.length), 2, "bad JSON changes nothing");
  await set(JSON.stringify({ parcels: [P(7, { tracking: "TRK-OLD-1", item: "From backup" }), P(1, { item: "Mine" })] }));
  await page.evaluate(() => restoreFromText("merge")); await page.waitForTimeout(300);
  assert.deepStrictEqual(await page.evaluate(() => parcels.map(p => p.item).sort()), ["Also mine", "From backup", "Mine"], "merged, nothing removed");
  assert(dialogs.some(d => /Merge 2 parcels/.test(d)), dialogs.join("|"));
  let snaps = await page.evaluate(() => ParcelBackup.list().map(s => [s.kind, s.count, s.reason])); assert(snaps.some(s => s[1] === 2 && /Before merging/.test(s[2])), JSON.stringify(snaps));
  // replace with a smaller backup warns, and the earlier data is in the safety backup
  await set(JSON.stringify([P(9, { tracking: "TRK-ONLY", item: "Only this" })])); await page.evaluate(() => restoreFromText("replace")); await page.waitForTimeout(300);
  assert(dialogs.some(d => /FEWER parcels/.test(d)), "warned about fewer parcels");
  assert.deepStrictEqual(await page.evaluate(() => parcels.map(p => p.item)), ["Only this"]);
  snaps = await page.evaluate(() => ParcelBackup.list()); assert(snaps.some(s => s.count === 3 && /Before replacing/.test(s.reason)), "the 3 parcels are saved before replacing");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});

run("pager: 45 parcels is 3 pages; wraps both ways; jump works; filter resets to page 1", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: many(45) });
  await page.evaluate(() => showSection("parcels"));
  const state = () => page.evaluate(() => [currentPage, totalPageCount(), document.querySelectorAll("#section-parcels tbody tr, #section-parcels .parcel-card").length]);
  let s = await state(); assert.deepStrictEqual(s.slice(0, 2), [1, 3]);
  await page.evaluate(() => prevPage()); assert.strictEqual((await state())[0], 3, "back from page 1 wraps to the last page");
  await page.evaluate(() => nextPage()); assert.strictEqual((await state())[0], 1, "forward from the last wraps to 1");
  await page.evaluate(() => goPage(99)); assert.strictEqual((await state())[0], 3, "past the end clamps");
  await page.evaluate(() => goPage("abc")); assert.strictEqual((await state())[0], 1);
  await page.selectOption("#pagerTop .pg-select", "2"); assert.strictEqual((await state())[0], 2, "the dropdown jumps");
  assert(/of 3/.test(await page.$eval("#pagerBottom", e => e.innerText)));
  await page.evaluate(() => setFilter("Delivered")); assert.strictEqual((await state())[0], 1, "changing the filter returns to page 1");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});

run("text size: A+ / A- change the size, it is remembered after a reload, and no sideways scrolling at the largest size", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: many(5) });
  const attr = () => page.evaluate(() => document.documentElement.getAttribute("data-text"));
  assert.strictEqual(await attr(), null);
  await page.evaluate(() => bumpTextSize(1)); assert.strictEqual(await attr(), "lg");
  await page.evaluate(() => bumpTextSize(1)); assert.strictEqual(await attr(), "xl");
  await page.evaluate(() => bumpTextSize(1)); assert.strictEqual(await attr(), "xl", "stops at the largest");
  await page.reload(); await page.waitForTimeout(800); assert.strictEqual(await attr(), "xl", "remembered");
  for (const sec of ["today", "parcels", "nuj", "requests", "quests", "settings"]) {
    await page.evaluate(n => showSection(n), sec); await page.waitForTimeout(100);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(w[0] <= w[1], sec + " scrolls sideways at the largest text: " + w);
  }
  await page.evaluate(() => setTextSize("md")); assert.strictEqual(await attr(), null);
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
