const assert = require("assert"); const { open, run, PNG, P } = require("./lib");
run("NUJ pickup import: read, match by tracking, fix the odd ones, record, safe-to-delete report", async ({ url, browser }) => {
  const data = [P(1, { tracking: "680000000000001", status: "Pending" }), P(2, { tracking: "680000000000002", status: "Scheduled" }), P(3, { tracking: "680000000000003", status: "Pending", item: "Unmatched-by-tracking thing" })];
  const { page, errors } = await open(browser, url, { data, storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  let body = null;
  const items = [["1", 8], ["2", 9], ["5", 3], ["5", 3]].map(([n, t], i) => ({ tracking: "68000000000000" + n, sub_code: "L-61632/" + (i + 1), total: t }));   // 5 appears twice (overlapping strips)
  await page.route("https://api.anthropic.com/**", (r) => { body = JSON.parse(r.request().postData());
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_pickup",
      input: { pickup_code: "l-61632", trip: "L/2026-07-01/251", pickup_date: "2026-07-06", total_parcels: 4, grand_total: 20, items } }] }) }); });
  // a tall screenshot (like a long scroll capture) must be cut into several images rather than shrunk
  const tall = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 4000; c.getContext("2d").fillRect(0, 0, 600, 4000); return c.toDataURL("image/png").split(",")[1]; });
  await page.evaluate(() => openImport("pickup"));
  assert.strictEqual(await page.$eval("#impPickup", e => getComputedStyle(e).display), "block");
  await page.setInputFiles("#impPkFile", [{ name: "details.png", mimeType: "image/png", buffer: PNG }, { name: "list.png", mimeType: "image/png", buffer: Buffer.from(tall, "base64") }]);
  await page.click("#impPkReadBtn"); await page.waitForSelector(".pk-match"); await page.waitForTimeout(200);
  const imgs = body.messages[0].content.filter(b => b.type === "image").length; console.log("images sent:", imgs);
  assert(imgs >= 3, "the tall screenshot is sent as several strips (each file is read in its own request)");
  assert(/record_pickup/.test(JSON.stringify(body.tools)) && /NEVER output the name, email/.test(body.system));
  assert(/2 of 3 parcels matched/.test(await page.$eval(".pk-match", e => e.textContent)), "duplicate card removed; 2 of 3 matched");
  assert.strictEqual(await page.$eval("#impPkPreview input[type=text]", e => e.value), "L-61632", "code normalised");
  assert.strictEqual(await page.$eval("#impPkPreview input[type=date]", e => e.value), "2026-07-06");
  const warn = await page.$$eval(".imp-warn", w => w.map(x => x.textContent).join("|")); console.log("warnings:", warn);
  assert(/page says 4 parcels but 3 were read/.test(warn));
  // the unmatched one defaults to skip; link it to parcel #3
  const sel = page.locator(".imp-row").nth(2).locator("select"); assert.strictEqual(await sel.inputValue(), "skip");
  await sel.selectOption("set:3");
  assert(/3 of 3 parcels will be recorded/.test(await page.$eval("#impPkCount", e => e.textContent)));
  await page.click("#impPkConfirm"); await page.waitForSelector(".cu-title");
  const rep = await page.$eval("#impPreview", e => e.innerText.replace(/\n+/g, " | ")); console.log("report:", rep);
  assert(/Pickup L-61632: 3 of 3 recorded/.test(rep) && /Safe to delete from your phone \(2\)/.test(rep) && /details\.png/.test(rep) && /list\.png/.test(rep));
  const got = await page.evaluate(() => parcels.map(p => [p.id, p.status, p.pickupCode, p.nujCost, p.delivered]));
  console.log(JSON.stringify(got));
  assert.deepStrictEqual(got, [[1, "Delivered", "L-61632", 8, "2026-07-06"], [2, "Delivered", "L-61632", 9, "2026-07-06"], [3, "Delivered", "L-61632", 3, "2026-07-06"]]);
  assert.strictEqual(await page.$eval("#impPickup", e => getComputedStyle(e).display), "none", "form hidden while the report shows");
  await page.evaluate(() => { try { closeLevelup(); } catch (e) {} });   // the XP can pop a level-up banner over the button
  await page.click("#impPreview >> text=Done");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
