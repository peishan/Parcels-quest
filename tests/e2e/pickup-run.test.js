const assert = require("assert"); const { open, run, P, todayISO } = require("./lib");
run("pickup run: Sengkurong (S-) parcels only, with a switch for Lambak", async ({ url, browser }) => {
  const arrived = todayISO(-1);
  const data = [P(1, { pickupCode: "S-200", arrived, item: "S parcel one" }), P(2, { pickupCode: "S-201", arrived, item: "S parcel two" }), P(3, { pickupCode: "L-100", arrived, item: "L parcel" }),
    P(4, { arrived, for: "San", item: "No code, for San" }), P(5, { arrived, for: "Aisyah", item: "No code, for Aisyah" })];
  const { page, errors } = await open(browser, url, { data });
  const rows = () => page.$$eval("#collectBody .cl-item", e => e.map(x => x.textContent));
  await page.evaluate(() => { showSection("today"); renderToday(); });
  assert(/3 parcels waiting for pickup/.test(await page.$eval("#todayRun", e => e.innerText)) && /Sengkurong 3/.test(await page.$eval("#todayRun", e => e.innerText)) && !/Lambak/.test(await page.$eval("#todayRun", e => e.innerText)), "Today card counts S parcels only");
  assert.strictEqual(await page.evaluate(() => waitingForPickupCount()), 3);
  await page.evaluate(() => openCollect());
  assert.deepStrictEqual((await rows()).sort(), ["No code, for San", "S parcel one", "S parcel two"]);
  assert.strictEqual(await page.$eval("#collectBody input[type=checkbox]", e => e.checked), false, "the switch starts off");
  await page.check("#collectBody label:has-text('Also show Lambak') input");
  assert.deepStrictEqual((await rows()).sort(), ["L parcel", "No code, for Aisyah", "No code, for San", "S parcel one", "S parcel two"]);
  await page.uncheck("#collectBody label:has-text('Also show Lambak') input");
  assert.strictEqual((await rows()).length, 3, "switching off hides L again");
  // collect two S parcels
  await page.locator(".cl-row", { hasText: "S parcel one" }).locator("input").check(); await page.locator(".cl-row", { hasText: "S parcel two" }).locator("input").check();
  await page.click("#collectBtn"); await page.waitForTimeout(300);
  const st = await page.evaluate(() => parcels.map(p => [p.id, p.status]));
  assert.deepStrictEqual(st, [[1, "Delivered"], [2, "Delivered"], [3, "Pending"], [4, "Pending"], [5, "Pending"]]);
  // the switch is remembered on this device
  await page.evaluate(() => { try { closeLevelup(); } catch (e) {} openCollect(); });
  await page.check("#collectBody label:has-text('Also show Lambak') input"); await page.reload(); await page.waitForTimeout(900); await page.evaluate(() => { try { closeLevelup(); } catch (e) {} openCollect(); });
  assert(await page.$eval("#collectBody input[type=checkbox]", e => e.checked), "remembered after reload"); assert(/L parcel/.test((await rows()).join()));
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
