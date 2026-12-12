const assert = require("assert"); const { open, run, P, todayISO } = require("./lib");
run("latest pickup codes card + newest-first pickup list", async ({ url, browser }) => {
  const data = [P(1, { pickupCode: "L-1001", status: "Delivered", for: "Aisyah" }), P(2, { pickupCode: "S-2002" }), P(3), P(4, { pickupCode: "L-1004", arrived: todayISO(-5) }),
    P(5, { pickupCode: "L-1005", arrived: todayISO(-1), for: "Aisyah", item: "Newest arrival" }), P(6, { pickupCode: "S-2006" })];
  const { page, errors } = await open(browser, url, { data, permissions: ["clipboard-read", "clipboard-write"] });
  await page.evaluate(() => showSection("pickup")); await page.waitForTimeout(300);
  const codes = await page.$$eval("#pickupLatest .pl-code", e => e.map(x => x.textContent)); console.log("latest codes:", JSON.stringify(codes));
  assert.deepStrictEqual(codes, ["L-1005", "L-1004", "S-2006"], "most recently arrived first, then newest added");
  const first = await page.$eval("#pickupLatest .pl-row.first", e => e.innerText.replace(/\n+/g, " | ")); assert(/L-1005/.test(first) && /Newest arrival/.test(first) && /Lambak/.test(first) && /waiting/.test(first));
  assert.strictEqual(/collected/.test(await page.$eval("#pickupLatest", e => e.innerText)), false, "only 3 rows: the delivered one is older");
  await page.click("#pickupLatest .pl-row.first >> text=Copy"); await page.waitForTimeout(150);
  assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), "L-1005"); assert.strictEqual(await page.evaluate(() => latestPickupCode()), "L-1005");
  const ids = await page.$$eval("#pickupTable tr", r => r.map(x => +x.querySelector("td").textContent)); console.log("table order (ids):", JSON.stringify(ids));
  assert.deepStrictEqual(ids, [6, 5, 4, 3, 2, 1], "the pickup list is newest first");
  // nothing to show on an empty app
  const e = await open(browser, url, { data: [] }); await e.page.evaluate(() => showSection("pickup")); await e.page.waitForTimeout(200);
  assert.strictEqual(await e.page.$eval("#pickupLatest", x => x.children.length), 0); assert.strictEqual(await e.page.evaluate(() => latestPickupCode()), "");
  assert.deepStrictEqual(errors.concat(e.errors), []);
});
