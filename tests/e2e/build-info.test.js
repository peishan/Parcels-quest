const assert = require("assert"); const { open, run } = require("./lib");
run("build number is shown at the bottom of the page and in the sidebar", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url);
  const texts = await page.$$eval(".build-info", e => e.map(x => x.textContent));
  assert.strictEqual(texts.length, 2, "one in the sidebar, one at the bottom of the page");
  texts.forEach(t => assert.strictEqual(t, "Build dev (local copy)"));          // an unstamped local copy
  assert.strictEqual(await page.evaluate(() => { window.APP_BUILD = { n: 33, sha: "d2c9116", date: "2026-12-12" }; return buildLabel(); }), "Build 33 · d2c9116 · 2026-12-12");
  assert.strictEqual(await page.evaluate(() => scrollingElement = document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
