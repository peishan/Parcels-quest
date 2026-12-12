const assert = require("assert"); const { open, run, PNG, P } = require("./lib");
run("screenshot upload -> register -> which screenshots are safe to delete", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  let call = 0, mode = "first";
  const REC = (n, o) => Object.assign({ tracking_raw: "680000000000" + n, order_id: "", platform: "TikTok", item: "Item " + n, qty: 1, amount_paid: 10 * n, list_price: 0, category: "Others", status: "Pending", order_date: "", delivered_date: "", estimated_from: "", estimated_to: "", promise_date: "", notes: "" }, o || {});
  await page.route("https://api.anthropic.com/**", (r) => {
    call++; const ok = (parcels) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_parcels", input: { parcels } }] }) });
    if (mode === "first") return call === 1 ? ok([REC(1)]) : call === 2 ? ok([REC(1)]) : call === 3 ? ok([]) : r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "slow down" } }) });
    return ok([REC(call === 5 ? 2 : 3)]);                           // retry round: c.png -> parcel 2, d.png -> parcel 3
  });
  await page.evaluate(() => openImport("shots"));
  await page.setInputFiles("#impFile", ["a.png", "b.png", "c.png", "d.png"].map(name => ({ name, mimeType: "image/png", buffer: PNG })));
  await page.click("#impReadBtn"); await page.waitForSelector(".imp-row"); await page.waitForTimeout(300);
  assert.strictEqual(await page.$$eval(".imp-row", r => r.length), 1, "a.png and b.png showed the same parcel, so it is one row");
  const chips = await page.$$eval("#impFileList .imp-chip", c => c.map(x => x.textContent)); console.log("files left to retry:", JSON.stringify(chips));
  assert(chips.length === 2 && /c\.png/.test(chips[0]) && /d\.png/.test(chips[1]), "files that failed stay in the list");
  assert(/Files that failed stay in the list/.test(await page.$eval("#impStatus", e => e.textContent)));

  // round 1: register what we have -> the report must NOT call c.png / d.png safe
  await page.click("#impConfirmBtn"); await page.waitForSelector(".cu-title");
  let rep = await page.$eval("#impPreview", e => e.innerText.replace(/\n+/g, " | ")); console.log("report 1:", rep);
  assert(/1 new parcel registered/.test(rep)); assert(/Safe to delete from your phone \(2\)/.test(rep) && /a\.png/.test(rep) && /b\.png/.test(rep));
  assert(/Keep these for now \(2\)/.test(rep) && /c\.png.*no parcel was found/.test(rep) && /d\.png.*couldn't be read.*Rate limited/.test(rep));
  assert(await page.$eval("#importModal", e => e.classList.contains("done")), "the report replaces the upload form");
  for (const sel of ["#impShots", "#impPaste", "#impFooter", "#importModal .imp-tabs"]) assert.strictEqual(await page.$eval(sel, e => getComputedStyle(e).display), "none", sel + " must be hidden while the report shows");
  await page.click("#impPreview >> text=Done"); assert(!(await page.$eval("#importModal", e => e.classList.contains("show"))));

  // round 2: a fresh upload of the two failed ones now works, plus a screenshot of a parcel already in the app and one the user unticks
  mode = "retry"; call = 4;
  await page.evaluate(() => openImport("shots"));
  await page.setInputFiles("#impFile", ["c.png", "d.png"].map(name => ({ name, mimeType: "image/png", buffer: PNG })));
  await page.click("#impReadBtn"); await page.waitForSelector(".imp-row"); await page.waitForTimeout(300);
  assert.strictEqual(await page.$$eval(".imp-row", r => r.length), 2);
  await page.locator(".imp-row").nth(1).locator("input[type=checkbox]").first().uncheck();       // user decides not to register the second one
  await page.click("#impConfirmBtn"); await page.waitForSelector(".cu-title");
  rep = await page.$eval("#impPreview", e => e.innerText.replace(/\n+/g, " | ")); console.log("report 2:", rep);
  assert(/Safe to delete from your phone \(1\)/.test(rep) && /c\.png/.test(rep)); assert(/d\.png.*1 parcel from it was not registered/.test(rep));
  await page.click("#impPreview >> text=Done");

  // a screenshot of a parcel that is already in the app is safe to delete (nothing new to register)
  mode = "dup"; call = 0; await page.route("https://api.anthropic.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_parcels", input: { parcels: [REC(1)] } }] }) }));
  await page.evaluate(() => openImport("shots")); await page.setInputFiles("#impFile", [{ name: "again.png", mimeType: "image/png", buffer: PNG }]);
  await page.click("#impReadBtn"); await page.waitForSelector(".imp-row"); await page.waitForTimeout(200);
  assert(/Already #/.test(await page.$eval(".imp-badge", e => e.textContent)));
  await page.click("#impConfirmBtn"); await page.waitForSelector(".cu-title");
  rep = await page.$eval("#impPreview", e => e.innerText.replace(/\n+/g, " | ")); console.log("report 3:", rep);
  assert(/Nothing new to register/.test(rep) && /already in the app/.test(rep) && /Safe to delete from your phone \(1\).*again\.png/.test(rep));
  await page.click("#impPreview >> text=Done");

  // pasting tracking numbers (no screenshots) still just closes the dialog
  await page.evaluate(() => openImport("paste")); await page.fill("#impText", "680099999999999"); await page.click("text=Find tracking numbers"); await page.waitForSelector(".imp-row");
  await page.click("#impConfirmBtn"); await page.waitForTimeout(400); assert(!(await page.$eval("#importModal", e => e.classList.contains("show"))), "no report for pasted numbers");
  const real = errors.filter(e => !/429/.test(e));   // the 429 is the rate-limit this test fakes on purpose
  assert.deepStrictEqual(real, [], JSON.stringify(real));
});
