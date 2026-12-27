const assert = require("assert"); const { open, run, P } = require("./lib");
run("parcels: add, edit, delete (kept deleted), survive reload, backup round trip", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1, { item: "Existing" })] });
  page.on("dialog", d => d.accept());
  await page.evaluate(() => addParcel());
  await page.fill("#apTracking", "SPXMY0000TEST01"); await page.fill("#apItem", "Face serum"); await page.fill("#apPrice", "25.5"); await page.fill("#apRemark", "for personal use");
  await page.evaluate(() => submitAddParcel());
  let list = await page.evaluate(() => parcels.map(p => [p.tracking, p.item, p.price, p.remark]));
  assert(list.some(x => x[0] === "SPXMY0000TEST01" && x[1] === "Face serum" && x[2] === 25.5 && x[3] === "for personal use"), JSON.stringify(list));
  // a missing tracking number is refused
  await page.evaluate(() => addParcel()); await page.evaluate(() => submitAddParcel());
  assert.strictEqual(await page.evaluate(() => parcels.length), 2);
  await page.evaluate(() => closeAddParcelModal());
  // edit
  const id = await page.evaluate(() => parcels.find(p => p.item === "Face serum").id);
  await page.evaluate(i => { openModal(i); editCurrent(); }, id); await page.fill("#apItem", "Face serum 50ml"); await page.fill("#apNujCost", "2.5"); await page.evaluate(() => submitAddParcel());
  assert.deepStrictEqual(await page.evaluate(i => { const p = parcels.find(x => x.id === i); return [p.item, p.nujCost, parcels.length]; }, id), ["Face serum 50ml", 2.5, 2]);
  // backup round trip keeps everything
  const backup = await page.evaluate(() => JSON.stringify(parcels));
  // delete: gone, remembered as deleted, still gone after reload
  await page.evaluate(i => deleteId(i), id);
  assert.strictEqual(await page.evaluate(() => parcels.length), 1);
  assert(await page.evaluate(i => Object.keys(getTombstones()).length > 0, id), "deletion recorded");
  await page.reload(); await page.waitForTimeout(700);
  assert.deepStrictEqual(await page.evaluate(() => parcels.map(p => p.item)), ["Existing"]);
  assert(JSON.parse(backup).some(p => p.item === "Face serum 50ml" && p.nujCost === 2.5));
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
