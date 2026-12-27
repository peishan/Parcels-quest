const assert = require("assert"); const { open, run, P } = require("./lib");
run("NUJ estimator: estimate by item keywords", async ({ url, browser }) => {
  const data = [P(1, { item: "Kopi Chelims 10 sachets", qty: 5, nujCost: 6 })];
  const { page, errors } = await open(browser, url, { data });
  await page.evaluate(() => showSection("nuj"));
  await page.fill("#itemEstText", "5 packs kopi chelims\n10pcs glad2glow/ g2g grip primer");
  const t = await page.$eval("#itemEstOut", e => e.innerText);
  assert(/5 × kopi chelims\s*\$6\.00/.test(t) && /1 past parcel/.test(t), t);
  assert(/10 × glad2glow\/g2g grip primer\s*\$9\.00/.test(t) && /No past parcel matches/.test(t), t);
  assert(/Total, separate parcels\s*\$15\.00/.test(t), t);
  await page.reload(); await page.waitForTimeout(500); await page.evaluate(() => showSection("nuj"));
  assert((await page.inputValue("#itemEstText")).includes("kopi chelims"), "remembered on this device");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
