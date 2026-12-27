const assert = require("assert"); const { open, run, P, todayISO } = require("./lib");
const calm = page => page.evaluate(() => { try { closeLevelup(); } catch (e) {} });

run("arcade: every game opens and closes; a won round pays XP once per cap and completes the daily quest", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1)] });
  for (const id of ["sorter", "matcher", "hunter", "decoder"]) {
    await page.evaluate(g => Arcade.open(g), id);
    assert(await page.$eval("#gameOverlay", e => e.classList.contains("show")), id + " opens");
    assert((await page.$eval("#gameBody", e => e.innerText)).length > 5, id + " shows something");
    await page.evaluate(() => Arcade.close());
    assert(!(await page.$eval("#gameOverlay", e => e.classList.contains("show"))), id + " closes");
  }
  // play the Triage Table perfectly: read the answer off each card and tap that bin
  await page.evaluate(() => Arcade.open("sorter"));
  const xp0 = await page.evaluate(() => player.gameXP || 0);
  for (let i = 0; i < 10; i++) {
    await page.waitForFunction(n => { const p = document.getElementById("sorterProg"); return p && p.textContent.startsWith("Card " + (n + 1) + " of"); }, i, { timeout: 5000 });
    const ans = await page.$eval("#sorterClue", e => e.dataset.answer);
    await page.click('.gm-bin[data-bin="' + ans + '"]');
  }
  await page.waitForSelector(".gm-result", { timeout: 5000 });
  const res = await page.$eval(".gm-result", e => e.innerText);
  assert(/10 \/ 10/.test(res) && /\+50 XP/.test(res), res);
  assert.strictEqual((await page.evaluate(() => player.gameXP || 0)) - xp0, 50);
  assert.deepStrictEqual(await page.evaluate(() => questState().arcade.played), { sorter: 1 });
  // a lost round pays nothing and does not count as a win
  await page.evaluate(() => Arcade.open("sorter"));
  for (let i = 0; i < 10; i++) {
    await page.waitForFunction(n => { const p = document.getElementById("sorterProg"); return p && p.textContent.startsWith("Card " + (n + 1) + " of"); }, i, { timeout: 5000 });
    const ans = await page.$eval("#sorterClue", e => e.dataset.answer);
    await page.click('.gm-bin[data-bin="' + (ans === "Pending" ? "Delivered" : "Pending") + '"]');
  }
  await page.waitForSelector(".gm-result"); assert(/No reward this time/.test(await page.$eval(".gm-result", e => e.innerText)));
  assert.strictEqual((await page.evaluate(() => player.gameXP || 0)) - xp0, 50, "a lost round pays nothing");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});

run("quests: finished quest can be claimed once; chest quests give a chest that opens; progress survives reload", async ({ url, browser }) => {
  const { page, errors } = await open(browser, url, { data: [P(1)] });
  await page.evaluate(() => { showSection("quests"); });
  assert(/Arcade Break/.test(await page.$eval("#questsRoot", e => e.innerText)));
  // finish the daily arcade quest by winning a round (the shared result path the games use)
  await page.evaluate(() => rpgArcadeResult("sorter", 50, 10)); await calm(page);
  await page.evaluate(() => { showSection("quests"); });
  const claimBtn = page.locator("#questsRoot .qc", { hasText: "Arcade Break" }).locator(".qc-claim");
  assert.strictEqual(await claimBtn.count(), 1, "claim button appears for the finished quest");
  const xp0 = await page.evaluate(() => player.gameXP || 0);
  await claimBtn.click(); await calm(page);
  assert.strictEqual((await page.evaluate(() => player.gameXP || 0)) - xp0, 10, "reward paid");
  assert.strictEqual(await page.locator("#questsRoot .qc", { hasText: "Arcade Break" }).locator(".qc-claim").count(), 0, "cannot claim twice");
  assert(/Claimed/.test(await page.locator("#questsRoot .qc", { hasText: "Arcade Break" }).innerText()));
  // landing 3 parcels finishes the weekly chest quest
  await page.evaluate(() => { for (let i = 0; i < 3; i++) parcels.push(Object.assign({}, parcels[0], { id: 100 + i, tracking: "TRKD" + i, status: "Delivered", delivered: new Date().toISOString().slice(0, 10) })); saveData(); renderAll(); }); await calm(page);
  await page.evaluate(() => showSection("quests"));
  const landing = page.locator("#questsRoot .qc", { hasText: "Landing Party" }).locator(".qc-claim"); assert.strictEqual(await landing.count(), 1, "Landing Party is claimable");
  await landing.click(); await calm(page);
  assert.strictEqual(await page.evaluate(() => ParcelQuests.pendingChests(questState()).length), 1, "a chest is waiting");
  await page.click("#chestBtn"); await page.waitForTimeout(300); await calm(page);
  assert.strictEqual(await page.evaluate(() => ParcelQuests.pendingChests(questState()).length), 0, "chest opened");
  // survives a reload
  await page.reload(); await page.waitForTimeout(900); await calm(page);
  assert.strictEqual(await page.evaluate(() => questState().claimed ? Object.keys(questState().claimed).length : 0) >= 2, true, "claims remembered");
  assert.deepStrictEqual(errors, [], JSON.stringify(errors));
});
