const assert = require("assert"); const { open, run, P } = require("./lib");
run("upkeep names and estimator short names travel with the synced data and only ever merge in", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1)] });
  await page.evaluate(() => { localStorage.setItem("parcelQuest_upkeepNames", "Pet"); localStorage.setItem("parcelQuest_nujAliases", "g2g = glad2glow"); shareLists(); });
  let m = await page.evaluate(() => getParcelMeta().lists);
  assert.deepStrictEqual(m, { names: ["Pet"], aliases: ["g2g = glad2glow"] });
  // another device's lists arrive: merged in, nothing of ours is lost
  await page.evaluate(() => setParcelMeta({ lists: { names: ["pet", "Mimi"], aliases: ["kc = kopi chelims"] } }, true));
  m = await page.evaluate(() => getParcelMeta().lists);
  assert.deepStrictEqual(m.names, ["Pet", "Mimi"]); assert.deepStrictEqual(m.aliases, ["g2g = glad2glow", "kc = kopi chelims"]);
  assert.strictEqual(await page.evaluate(() => localStorage.getItem("parcelQuest_upkeepNames")), "Pet, Mimi");
  // the box shows it and the key changes so a sync would push
  const k1 = await page.evaluate(() => sharedListsKey(getParcelMeta().lists)); await page.evaluate(() => setParcelMeta({ lists: { names: ["Zed"] } }, true));
  assert.notStrictEqual(k1, await page.evaluate(() => sharedListsKey(getParcelMeta().lists)));
  // an edit on this device wins here (removing a name sticks)
  await page.evaluate(() => { localStorage.setItem("parcelQuest_upkeepNames", "Pet"); shareLists(); });
  assert.deepStrictEqual(await page.evaluate(() => getParcelMeta().lists.names), ["Pet"]);
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
