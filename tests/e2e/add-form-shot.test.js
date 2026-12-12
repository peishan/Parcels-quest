const assert = require("assert"); const { open, run, PNG } = require("./lib");
run("Add Parcel form: fill from a screenshot, then it says the screenshot can be deleted", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  await page.route("https://api.anthropic.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_parcels", input: { parcels: [
    { tracking_raw: "MY265518180161USPXLM102...", order_id: "", platform: "Shopee", item: "PUTEH EDITION LUXE 1KG", qty: 10, amount_paid: 504.6, list_price: 590, category: "Health Care", status: "Delivered", order_date: "", delivered_date: "2026-11-07", estimated_from: "", estimated_to: "", promise_date: "", notes: "" }] } }] }) }));
  await page.evaluate(() => addParcel()); await page.click("#apShot summary");
  await page.setInputFiles("#apShotFile", { name: "IMG-20261127-WA0022.jpg", mimeType: "image/png", buffer: PNG }); await page.click("#apShotBtn");
  await page.waitForFunction(() => /Filled in/.test(document.getElementById("apShotStatus").textContent));
  assert.strictEqual(await page.$eval("#apTracking", e => e.value), "MY265518180161U");
  await page.click("#submitParcelBtn"); await page.waitForTimeout(400);
  const toasts = await page.$$eval(".toast", t => t.map(x => x.textContent)); console.log(JSON.stringify(toasts.filter(t => /delete/.test(t))));
  assert(toasts.some(t => /You can delete the screenshot .IMG-20261127-WA0022\.jpg. from your phone now/.test(t)));
  // a manually typed parcel does not claim a screenshot is safe to delete
  await page.evaluate(() => addParcel()); await page.fill("#apTracking", "MANUAL1"); await page.fill("#apItem", "By hand"); await page.click("#submitParcelBtn"); await page.waitForTimeout(300);
  assert.strictEqual((await page.$$eval(".toast", t => t.map(x => x.textContent))).filter(t => /delete the screenshot/.test(t)).length, 1);
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
