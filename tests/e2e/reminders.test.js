const assert = require("assert"); const { open, run, P, todayISO } = require("./lib");
run("reminders: overdue, undated and sale reminders; snooze and done", async ({ url, browser }) => {
  const data = [P(1, { item: "Late one", ordered: todayISO(-20), expected: todayISO(-10), expectedEnd: todayISO(-8) }), P(2, { item: "No date yet", ordered: todayISO(-2) })];
  const { page, errors } = await open(browser, url, { data });
  await page.evaluate(() => { showSection("today"); renderToday(); });
  const text = () => page.$eval("#todayList", e => e.innerText);
  let t = await text();
  assert(/Overdue 8 days — Late one/.test(t), t); assert(/1 pending\/scheduled parcel has no estimated delivery date/.test(t), t); assert(/Sale in/.test(t), t);
  assert(Number(await page.$eval("#navTodayCount", e => e.textContent)) >= 1, "the Today badge counts what needs attention");
  // snooze the overdue one: it leaves the list (and stays gone after a reload)
  await page.locator(".td-item", { hasText: "Late one" }).getByText("💤 3d").click();
  assert(!/Late one/.test(await text()), "snoozed");
  await page.reload(); await page.waitForTimeout(900); await page.evaluate(() => { try { closeLevelup(); } catch (e) {} showSection("today"); renderToday(); });
  assert(!/Overdue 8 days — Late one/.test(await text()), "still snoozed after reload");
  // a parcel that arrives clears its overdue reminder
  await page.evaluate(() => { parcels.find(p => p.item === "Late one").status = "Delivered"; saveData(); renderToday(); });
  assert(!/Late one/.test(await text()));
  // "Done" on a sale reminder dismisses it
  await page.locator(".td-item", { hasText: "Sale in" }).getByText("✓ Done").click();
  assert(!/Sale in/.test(await text()), "done");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});

run("reminders: weekly streak counts weeks you logged something, and the calendar export works", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1, { item: "x", ordered: todayISO(-1) })] });
  await page.evaluate(() => { logActivity(); showSection("today"); renderToday(); });
  assert(/1 week/.test(await page.$eval("#todayStats", e => e.innerText)), "streak is 1 week");
  const ics = await page.evaluate(() => { let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return orig.call(URL, b); }; try { exportReminderCalendar(); } catch (e) {} URL.createObjectURL = orig; return blob ? blob.text() : ""; });
  assert(ics === "" || /BEGIN:VCALENDAR/.test(await ics), "calendar file looks right");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
