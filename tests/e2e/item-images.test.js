const assert = require("assert"); const { open, run, PNG, P } = require("./lib");
const SYNC = { parcelQuest_gistId: "g1", parcelQuest_gistToken: "ghp_test", parcelQuest_autoSync: "0" };
const GOOD = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

run("item pictures: add, shared by repeat orders, shown in list and detail, removable, kept after reload", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1, { item: "Face serum 30ml" })] });
  await page.evaluate(() => addParcel());
  await page.fill("#apTracking", "SPXMY0000IMG01"); await page.fill("#apItem", "Face serum 50ml");
  await page.setInputFiles("#imgFile", { name: "serum.png", mimeType: "image/png", buffer: PNG });
  await page.waitForSelector("#imgPreview img");
  await page.evaluate(() => submitAddParcel()); await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => ParcelImages.count()), 1);
  assert(/^data:image\/jpeg;base64,/.test(await page.evaluate(() => ParcelImages.get("Face serum 30ml"))), "same item, other size, same picture");
  // list + detail show it; the older order of the same item gets it too
  await page.evaluate(() => showSection("parcels"));
  assert.strictEqual(await page.locator("#parcelTable img.thumb").count(), 2);
  await page.evaluate(() => openModal(1)); assert.strictEqual(await page.locator("#modalContent .thumb-xl").count(), 1);
  await page.evaluate(() => closeModal());
  // adding another order of that item shows the existing picture straight away
  await page.evaluate(() => addParcel()); await page.fill("#apItem", "face serum 100ml"); assert.strictEqual(await page.locator("#imgPreview img").count(), 1);
  await page.evaluate(() => closeAddParcelModal());
  // survives reload; backup export carries it
  await page.reload(); await page.waitForTimeout(800); await page.evaluate(() => { try { closeLevelup(); } catch (e) {} });
  assert.strictEqual(await page.evaluate(() => ParcelImages.count()), 1);
  // remove it
  await page.evaluate(() => { openModal(1); editCurrent(); }); assert.strictEqual(await page.locator("#imgPreview img").count(), 1);
  await page.click("#imgRemove"); await page.evaluate(() => submitAddParcel()); await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => ParcelImages.count()), 0);
  // garbage is refused
  assert.strictEqual(await page.evaluate(() => ParcelImages.set("x item", "javascript:alert(1)")), false);
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});

run("item pictures: travel through the Gist (add-only) and restore", async ({ url, browser }) => {
  const a = await open(browser, url, { data: [P(1, { item: "Cat litter 5kg" })], storage: SYNC });
  let file = null, imgFile = JSON.stringify({ "kopi chelims": GOOD, bad: "javascript:alert(1)" });
  const state = { patches: 0, last: null };
  await a.ctx.route("https://api.github.com/gists/**", route => {
    const req = route.request();
    if (req.method() === "PATCH") { state.patches++; state.last = JSON.parse(req.postData()).files; return route.fulfill({ status: 200, contentType: "application/json", body: "{}" }); }
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "g1", files: Object.assign({}, file ? { "parcel_quest_data.json": { content: file } } : {}, imgFile ? { "parcel_quest_images.json": { content: imgFile } } : {}) }) });
  });
  await a.page.evaluate(() => ParcelImages.set("Cat litter 5kg", "data:image/jpeg;base64,/9j/AAAA"));
  await a.page.evaluate(() => syncNow(true)); await a.page.waitForTimeout(800);
  const keys = await a.page.evaluate(() => Object.keys(ParcelImages.all()).sort());
  assert.deepStrictEqual(keys, ["cat litter", "kopi chelims"], "the Gist's picture arrived, the bad one was ignored");
  assert(state.last && state.last["parcel_quest_images.json"], "our picture was uploaded too");
  const up = JSON.parse(state.last["parcel_quest_images.json"].content); assert.deepStrictEqual(Object.keys(up).sort(), ["cat litter", "kopi chelims"]);
  assert(/^data:image\/jpeg/.test(await a.page.evaluate(() => ParcelImages.get("Kopi Chelims 10"))));
  // the Gist's copy never overwrites ours
  imgFile = JSON.stringify({ "cat litter": GOOD }); await a.page.evaluate(() => syncNow(true)); await a.page.waitForTimeout(600);
  assert.strictEqual(await a.page.evaluate(() => ParcelImages.get("Cat litter")), "data:image/jpeg;base64,/9j/AAAA");
  // export + restore carry pictures
  const exp = await a.page.evaluate(() => { let t = ""; navigator.clipboard.writeText = s => { t = s; return Promise.resolve(); }; exportJSON(); return new Promise(r => setTimeout(() => r(t), 200)); });
  assert(JSON.parse(exp).images["cat litter"]);
  const b = await open(browser, url, { data: [P(5, { item: "Other", tracking: "ZZZ5" })] }); b.page.on("dialog", d => d.accept());
  await b.page.evaluate(t => { openRestore(); document.getElementById("rsText").value = t; restoreFromText("merge"); }, exp); await b.page.waitForTimeout(400);
  assert.deepStrictEqual(await b.page.evaluate(() => Object.keys(ParcelImages.all()).sort()), ["cat litter", "kopi chelims"]);
  assert.deepStrictEqual([a.errors, b.errors].flat().filter(e => !/Failed to load/.test(e)), []);
});
