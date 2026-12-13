const assert = require("assert"); const { open, run } = require("./lib"); const { makeParcels } = require("../fixture");
run("smoke: every page loads without errors, no sideways scrolling, bottom tabs and add sheet work", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: makeParcels(120) });
  for (const s of ["today", "dashboard", "parcels", "pickup", "prices", "nuj", "quests", "settings"]) {
    await page.evaluate((x) => showSection(x), s); await page.waitForTimeout(120);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(w[0] <= w[1] + 1, s + " scrolls sideways " + w);
  }
  await page.evaluate(() => showSection("today")); await page.click("#bottomNav .bn-add"); assert(await page.$eval("#addSheet", e => e.classList.contains("show")));
  await page.click("#addSheet >> text=From screenshots or receipts"); assert(await page.$eval("#importModal", e => e.classList.contains("show")));
  assert.strictEqual(await page.evaluate(() => parcels.length), 120);
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
