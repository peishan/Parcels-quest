const assert = require("assert"); const { open, run, P, todayISO } = require("./lib");
run("customers & upkeep: tabs, repeat due dates, names list, order again", async ({ url, browser }) => {
  const d = n => todayISO(n);
  const data = [
    P(1, { item: "Face serum 30ml", remark: "for personal use", ordered: d(-60), delivered: d(-50), status: "Delivered", price: 20 }),
    P(2, { item: "Face serum 30ml", remark: "for personal use", ordered: d(-30), delivered: d(-20), status: "Delivered", price: 22 }),
    P(3, { item: "Cat litter", remark: "for Pet", ordered: d(-5), status: "Pending", price: 15 }),
    P(4, { item: "Phone case", remark: "for customer", ordered: d(-3), status: "Pending", price: 9 }),
    P(5, { item: "Plain thing", remark: "", ordered: d(-3), price: 5 })];
  const { page, errors } = await open(browser, url, { data });
  await page.evaluate(() => showSection("requests"));
  let txt = await page.$eval("#reqPane", e => e.innerText);
  assert(/Face serum/.test(txt) && /Repeat orders/.test(txt) && /Order again/.test(txt), txt);
  assert(!/Cat litter|Phone case|Plain thing/.test(txt), "pet and customer orders are not in upkeep until listed");
  await page.fill("#reqPane input.imp-input", "Pet"); await page.press("#reqPane input.imp-input", "Tab");
  assert(/Cat litter/.test(await page.$eval("#reqPane", e => e.innerText)), "listed name now counts");
  await page.click("#reqTabs button:has-text('Customer')");
  txt = await page.$eval("#reqPane", e => e.innerText);
  assert(/Phone case/.test(txt) && !/Face serum/.test(txt), txt);
  await page.click("#reqTabs button:has-text('Upkeep')");
  await page.locator(".rq-row", { hasText: "Face serum" }).locator("button").click();
  await page.waitForTimeout(200);
  assert.strictEqual(await page.$eval("#apItem", e => e.value), "Face serum 30ml");
  assert.strictEqual(await page.$eval("#apRemark", e => e.value), "for personal use");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
run("add form: start from a previous order", async ({ url, browser }) => {
  const data = [P(1, { item: "Face serum 30ml", remark: "for personal use", ordered: todayISO(-30), price: 22, platform: "Lazada" }), P(2, { item: "Cat litter 5kg", ordered: todayISO(-5), price: 15 })];
  const { page, errors } = await open(browser, url, { data });
  await page.evaluate(() => addParcel());
  assert.strictEqual(await page.locator("#tplList .tpl-chip").count(), 2);
  await page.fill("#tplQ", "serum"); assert.strictEqual(await page.locator("#tplList .tpl-chip").count(), 1);
  await page.click("#tplList .tpl-chip");
  assert.strictEqual(await page.$eval("#apItem", e => e.value), "Face serum 30ml"); assert.strictEqual(await page.$eval("#apPrice", e => e.value), "22");
  assert.strictEqual(await page.$eval("#apRemark", e => e.value), "for personal use"); assert.strictEqual(await page.$eval("#apTracking", e => e.value), "");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
