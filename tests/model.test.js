// Run: node tests/model.test.js
const assert = require("assert");
const fs = require("fs");
const M = require("../js/model.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("people options", () => {
  assert.deepStrictEqual(M.FOR_OPTIONS, ["San", "Aisyah", "Joel"]);
  assert.deepStrictEqual(M.BOUGHT_OPTIONS, ["San", "KW Liang"]);
});
t("loose date parsing (receipt formats)", () => {
  assert.strictEqual(M.parseDateLoose("2026-11-07"), "2026-11-07");
  assert.strictEqual(M.parseDateLoose("07-11-2026 14:15"), "2026-11-07");
  assert.strictEqual(M.parseDateLoose("7/11/2026"), "2026-11-07");
  assert.strictEqual(M.parseDateLoose("24 October 2026, 12:17"), "2026-10-24");
  assert.strictEqual(M.parseDateLoose("8 November 2026, 16:45"), "2026-11-08");
  assert.strictEqual(M.parseDateLoose("7 Nov 2026"), "2026-11-07");
  assert.strictEqual(M.parseDateLoose("31-02-2026"), "");
  assert.strictEqual(M.parseDateLoose("7 Nov"), "");     // no year -> never guess
  assert.strictEqual(M.parseDateLoose(""), "");
});
t("date arithmetic across month/year ends", () => {
  assert.strictEqual(M.addDays("2026-12-30", 5), "2027-01-04");
  assert.strictEqual(M.diffDays("2026-11-08", "2026-11-15"), 7);
  assert.strictEqual(M.diffDays("2026-11-08", "2026-11-01"), -7);
  assert.strictEqual(M.todayISO(new Date(2026, 10, 8)), "2026-11-08");
});
t("sanitize removes receiver, validates buyer/dates/reorder", () => {
  const p = { id: 1, receiver: "GOH PAU SAN", boughtBy: "kwl", ordered: "24 October 2026", delivered: "garbage", reorderDays: "30", for: "San" };
  assert.strictEqual(M.sanitizeParcel(p), true);
  assert.ok(!("receiver" in p));
  assert.strictEqual(p.boughtBy, "KW Liang");
  assert.strictEqual(p.ordered, "2026-10-24");
  assert.ok(!("delivered" in p));
  assert.strictEqual(p.reorderDays, 30);
  assert.strictEqual(M.sanitizeParcel(p), false, "idempotent");
});
t("estimate window is kept in order and collapsed when redundant", () => {
  const swap = { expected: "2026-11-18", expectedEnd: "2026-11-12" }; M.sanitizeParcel(swap);
  assert.deepStrictEqual([swap.expected, swap.expectedEnd], ["2026-11-12", "2026-11-18"]);
  const same = { expected: "2026-11-12", expectedEnd: "2026-11-12" }; M.sanitizeParcel(same);
  assert.ok(!("expectedEnd" in same));
  const onlyEnd = { expectedEnd: "2026-11-12" }; M.sanitizeParcel(onlyEnd);
  assert.strictEqual(onlyEnd.expected, "2026-11-12"); assert.ok(!("expectedEnd" in onlyEnd));
});
t("sanitize leaves clean parcels alone and does not invent a buyer", () => {
  const p = { id: 2, tracking: "T", platform: "Shopee", category: "Others", item: "x", remark: "", for: "Aisyah", pickupCode: "", status: "Pending", qty: 1, price: 5, nujCost: 0 };
  assert.strictEqual(M.sanitizeParcel(p), false);
  assert.ok(!("boughtBy" in p));
});
t("no personal data ships with the app; the sample parcels are clearly fake and clean", () => {
  const src = fs.readFileSync(__dirname + "/../js/seed.js", "utf8");
  assert.ok(/const INITIAL_PARCELS = \[\];/.test(src), "seed must be empty");
  assert.ok(!/"receiver"/.test(src) && !/GOH|AISYAH ARISSA|NUR |Goh Pau/i.test(src), "no real names");
  const demo = new Function("ParcelModel", src + "; return buildDemoParcels();")(M);
  assert.ok(demo.length >= 5);
  demo.forEach(p => { assert.ok(/^DEMO-/.test(p.tracking), p.tracking); assert.strictEqual(p.remark, "demo"); assert.ok(M.FOR_OPTIONS.includes(p.for)); assert.ok(!p.boughtBy || M.BOUGHT_OPTIONS.includes(p.boughtBy)); });
  assert.strictEqual(M.sanitizeParcels(demo.map(p => Object.assign({}, p))), demo.length, "only the placeholder ids (0) get assigned");
  // relative dates: an estimate window that makes sense, and a parcel waiting at a branch
  const win = demo.find(p => p.expectedEnd); assert.ok(win.expected < win.expectedEnd);
  assert.ok(demo.some(p => p.arrived && p.pickupCode));
});
t("esc neutralises HTML in text and quoted attributes", () => {
  assert.strictEqual(M.esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.strictEqual(M.esc('" onmouseover="x'), '&quot; onmouseover=&quot;x');
  assert.strictEqual(M.esc("'a'&b"), "&#39;a&#39;&amp;b"); assert.strictEqual(M.esc(null), ""); assert.strictEqual(M.esc(12.5), "12.5");
});
t("sanitize coerces hostile / malformed data into safe types and plain integer ids", () => {
  const list = [{ id: '1);alert(1);//', tracking: 123, item: { a: 1 }, price: "abc", qty: -4, nujCost: "x", noEta: "yes" }, { id: 7, tracking: "B", platform: "P", category: "", item: "ok", remark: "", for: "San", pickupCode: "", status: "Pending", price: 2, qty: 1, nujCost: 0 }, { id: 7, tracking: "C" }];
  M.sanitizeParcels(list);
  list.forEach(p => assert.ok(Number.isInteger(p.id) && p.id > 0, "id " + p.id));
  assert.strictEqual(list[0].tracking, "123"); assert.strictEqual(typeof list[0].item, "string");
  assert.deepStrictEqual([list[0].price, list[0].qty, list[0].nujCost], [0, 1, 0]); assert.ok(!("noEta" in list[0]));
  assert.strictEqual(list[1].id, 7);
  const long = { id: 9, item: "x".repeat(5000) }; M.sanitizeParcel(long); assert.strictEqual(long.item.length, 600);
});
console.log("\n" + n + " tests passed");
