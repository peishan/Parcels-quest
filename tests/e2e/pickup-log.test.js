const assert = require("assert"); const { open, run, P } = require("./lib");
run("Pickup List (PDF) -> pickup log -> parcels recorded for one of them; log survives reload and goes into the synced data", async ({ url, browser }) => {
  const data = [P(1, { tracking: "680000000000001", status: "Pending" })];
  const { page, errors } = await open(browser, url, { data, storage: { parcelQuest_anthropicKey: "sk-ant-test" } });
  const reqs = []; let mode = "list";
  const LIST = [{ code: "S-64457", trip: "S/2026-08-13/259", date: "2026-08-20" }, { code: "L-64383", trip: "L/2026-08-13/259", date: "2026-08-19" }, { code: "L-61912", trip: "L/2026-07-06/252", date: "2026-07-11" }];
  await page.route("https://api.anthropic.com/**", (r) => { reqs.push(JSON.parse(r.request().postData()));
    const input = mode === "list" ? { pickup_code: "", trip: "", pickup_date: "", total_parcels: 0, grand_total: 0, items: [], list: LIST }
      : { pickup_code: "L-64383", trip: "L/2026-08-13/259", pickup_date: "2026-08-19", total_parcels: 1, grand_total: 8, items: [{ tracking: "680000000000001", sub_code: "L-64383/1", total: 8 }], list: [] };
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "record_pickup", input }] }) }); });
  // 1) a PDF of the Pickup List
  await page.evaluate(() => openImport("pickup"));
  await page.setInputFiles("#impPkFile", [{ name: "list.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") }]);
  await page.click("#impPkReadBtn"); await page.waitForSelector(".pk-listrow");
  assert(reqs[0].messages[0].content.some(b => b.type === "document" && b.source.media_type === "application/pdf"), "the PDF is sent as a document");
  assert(/3 pickups found · 3 new for your log/.test(await page.$eval(".pk-match", e => e.textContent)));
  assert(/3 new pickups for the log/.test(await page.$eval("#impPkCount", e => e.textContent)));
  await page.click("#impPkConfirm"); await page.waitForSelector(".cu-title");
  let rep = await page.$eval("#impPreview", e => e.innerText.replace(/\n+/g, " | ")); console.log("report:", rep);
  assert(/3 pickups added to the log/.test(rep) && /Safe to delete from your phone \(1\).*list\.pdf/.test(rep));
  await page.evaluate(() => { try { closeLevelup(); } catch (e) {} }); await page.click("#impPreview >> text=Done");

  // 2) the Pickup page shows the log, newest first
  await page.evaluate(() => showSection("pickup"));
  let card = await page.$eval("#pickupLog", e => e.innerText.replace(/\n+/g, " | ")); console.log("log:", card);
  assert(/3 pickups logged · 0 recorded · 3 not recorded yet · newest S-64457 \(2026-08-20\)/.test(card));
  const codes = await page.$$eval("#pickupLog .pg-code", e => e.map(x => x.textContent)); assert.deepStrictEqual(codes, ["S-64457", "L-64383", "L-61912"]);

  // 3) read the details of one of them: its parcel is matched, the log learns the parcel count and fees, and it counts as recorded
  mode = "details";
  await page.evaluate(() => openImport("pickup"));
  await page.setInputFiles("#impPkFile", [{ name: "details.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") }]);
  await page.click("#impPkReadBtn"); await page.waitForSelector(".pk-line");
  assert(/1 of 1 parcels will be recorded/.test(await page.$eval("#impPkCount", e => e.textContent)));
  await page.click("#impPkConfirm"); await page.waitForSelector(".cu-title");
  await page.evaluate(() => { try { closeLevelup(); } catch (e) {} }); await page.click("#impPreview >> text=Done");
  await page.evaluate(() => showSection("pickup"));
  card = await page.$eval("#pickupLog", e => e.innerText.replace(/\n+/g, " | ")); console.log("log:", card);
  assert(/3 pickups logged · 1 recorded · 2 not recorded yet/.test(card));
  const entry = await page.evaluate(() => getPickupLog()["L-64383"]); assert.deepStrictEqual(entry, { trip: "L/2026-08-13/259", date: "2026-08-19", n: 1, total: 8 });

  // 4) "not needed" removes one from the to-do list, and it stays after a reload
  await page.click("#pickupLog .pg-row >> nth=0 >> text=✕");
  assert(/1 not needed/.test(await page.$eval("#pickupLog", e => e.innerText)));
  await page.reload(); await page.waitForTimeout(1000); await page.evaluate(() => { try { closeLevelup(); } catch (e) {} });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("parcelQuest_meta")).pickups);
  assert.deepStrictEqual(Object.keys(saved).sort(), ["L-61912", "L-64383", "S-64457"]); assert.strictEqual(saved["S-64457"].x, 1);
  const exported = await page.evaluate(() => Object.keys(getParcelMeta().pickups).length); assert.strictEqual(exported, 3, "it travels with the synced / exported data");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
