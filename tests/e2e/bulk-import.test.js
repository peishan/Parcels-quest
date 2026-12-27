const assert = require("assert"); const { open, run, PNG, P } = require("./lib");
const rec = (tracking, item, o = {}) => Object.assign({ tracking_raw: tracking, order_id: "", platform: "Shopee", item, qty: 1, amount_paid: 12.5, list_price: 15, category: "Others", status: "Pending",
  order_date: "2026-11-01", delivered_date: "", estimated_from: "2026-11-10", estimated_to: "2026-11-14", promise_date: "", notes: "" }, o);
const reply = recs => ({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_parcels", input: { parcels: recs } }] }) });
const closeLvl = page => page.evaluate(() => { try { closeLevelup(); } catch (e) {} });

run("bulk screenshot import: several files, one fails and can be retried, duplicates are caught, report says what is safe to delete", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1, { tracking: "SPXMY000000000001", item: "Already here", status: "Pending" })], storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  let calls = 0, failSecond = true;
  await page.route("https://api.anthropic.com/**", route => {
    calls++;
    if (calls === 1) return route.fulfill(reply([rec("SPXMY000000000001", "Already here", { status: "Delivered", delivered_date: "2026-11-12" }), rec("SPXMY000000000002", "Brand new serum", { amount_paid: 30 })]));
    if (calls === 2 && failSecond) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { message: "overloaded" } }) });
    if (calls === 3) return route.fulfill(reply([rec("SPXMY000000000002", "Brand new serum", { amount_paid: 30 }), rec("SPXMY000000000003", "Cat litter", { amount_paid: 20 })]));   // repeats #2 from another screenshot
    return route.fulfill(reply([rec("SPXMY000000000004", "Retried item")]));
  });
  await page.evaluate(() => openImport("shots"));
  await page.setInputFiles("#impFile", [1, 2, 3].map(i => ({ name: "shot" + i + ".png", mimeType: "image/png", buffer: PNG })));
  assert.strictEqual(await page.locator("#impFileList .imp-chip").count(), 3);
  await page.click("#impReadBtn");
  await page.waitForFunction(() => document.querySelectorAll("#impPreview .imp-row").length >= 3, null, { timeout: 15000 });
  // 3 distinct parcels: the repeat across screenshots appears once; the one already in the app is flagged
  const rows = await page.$$eval("#impPreview .imp-row", r => r.map(x => x.innerText));
  assert.strictEqual(rows.length, 3, rows.join("\n--\n"));
  assert(rows.some(r => /Already #1/.test(r)), "known parcel is flagged");
  assert(/overloaded/.test(await page.$eval("#impStatus", e => e.textContent)), "the failed file is explained");
  assert.strictEqual(await page.locator("#impFileList .imp-chip").count(), 1, "only the failed file stays for a retry");
  // retry the failed file; its parcel joins the preview without losing the others
  await page.click("#impReadBtn"); await page.waitForFunction(() => document.querySelectorAll("#impPreview .imp-row").length >= 4, null, { timeout: 15000 });
  assert.strictEqual(await page.locator("#impFileList .imp-chip").count(), 0);
  assert(/3 of 4 selected/.test(await page.$eval("#impCount", e => e.textContent)), await page.$eval("#impCount", e => e.textContent));
  await page.click("#impConfirmBtn"); await page.waitForTimeout(500); await closeLvl(page);
  const items = await page.evaluate(() => parcels.map(p => [p.item, p.price, p.status]));
  assert.deepStrictEqual(items.map(i => i[0]).sort(), ["Already here", "Brand new serum", "Cat litter", "Retried item"]);
  assert.strictEqual(items.find(i => i[0] === "Already here")[2], "Pending", "the known parcel is left alone unless you choose to update it");
  const report = await page.$eval("#impPreview", e => e.innerText);
  assert(/3 new parcels registered/.test(report) && /Safe to delete/.test(report), report);
  assert(/shot1\.png|shot3\.png/.test(report), report);
  assert.deepStrictEqual(errors.filter(e => !/500/.test(e)), [], JSON.stringify(errors));
});

run("bulk import: no API key, an unreadable file and a rejected key give clear messages and change nothing", async ({ url, browser }) => {
  const a = await open(browser, url, { data: [P(1)] });
  await a.page.evaluate(() => openImport("shots")); await a.page.setInputFiles("#impFile", { name: "x.png", mimeType: "image/png", buffer: PNG });
  await a.page.click("#impReadBtn"); assert(await a.page.$eval("#impKeyWarn", e => getComputedStyle(e).display !== "none"), "asks for the API key");
  const b = await open(browser, url, { data: [P(1)], storage: { parcelQuest_anthropicKey: "sk-bad" } });
  await b.page.route("https://api.anthropic.com/**", r => r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { message: "invalid x-api-key" } }) }));
  await b.page.evaluate(() => openImport("shots")); await b.page.setInputFiles("#impFile", { name: "x.png", mimeType: "image/png", buffer: PNG });
  await b.page.click("#impReadBtn"); await b.page.waitForFunction(() => /rejected/.test(document.getElementById("impStatus").textContent), null, { timeout: 10000 });
  assert.strictEqual(await b.page.evaluate(() => parcels.length), 1);
  assert.strictEqual(await b.page.locator("#impFileList .imp-chip").count(), 1, "the file stays so you can retry after fixing the key");
  const c = await open(browser, url, { data: [P(1)], storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  await c.page.route("https://api.anthropic.com/**", r => r.fulfill(reply([])));
  await c.page.evaluate(() => openImport("shots")); await c.page.setInputFiles("#impFile", { name: "blank.png", mimeType: "image/png", buffer: PNG });
  await c.page.click("#impReadBtn"); await c.page.waitForFunction(() => /Files that failed|Nothing found/.test(document.getElementById("impStatus").textContent), null, { timeout: 10000 });
  assert.strictEqual(await c.page.evaluate(() => parcels.length), 1);
});
