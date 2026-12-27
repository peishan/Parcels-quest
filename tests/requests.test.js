// node tests/requests.test.js
const assert = require("assert"); const R = require("../js/requests.js"); let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok - " + name); };
t("the remark decides: customer request vs upkeep (personal use, or a name you list such as a pet)", () => {
  const k = (remark, names) => { const c = R.classify({ remark }, names); return c.kind ? c.kind + ":" + c.label : ""; };
  assert.strictEqual(k("for customer"), "customer:Customer"); assert.strictEqual(k("For Customer, urgent"), "customer:Customer"); assert.strictEqual(k("Shopee - for client"), "customer:Customer");
  assert.strictEqual(k("for personal use"), "upkeep:Personal"); assert.strictEqual(k("For personal"), "upkeep:Personal"); assert.strictEqual(k("for me"), "upkeep:Personal"); assert.strictEqual(k("for myself"), "upkeep:Personal"); assert.strictEqual(k("skincare, personal use"), "upkeep:Personal");
  assert.strictEqual(k("for Soel", ["soel"]), "upkeep:Soel"); assert.strictEqual(k("for my soel", "Soel, Mimi"), "upkeep:Soel"); assert.strictEqual(k("for mimi!", "Soel, Mimi"), "upkeep:Mimi");
  assert.strictEqual(k("for Soel"), "", "a name only counts once it is in your list");
  ["for later", "for gift", "Shopee", "", "for alex", "format", "for melon", "for the kitchen"].forEach(r => assert.strictEqual(k(r, ["soel", "mel"]), "", JSON.stringify(r)));
  assert.strictEqual(k("for customer, for Soel", ["soel"]), "customer:Customer", "customer wins when both appear");
  assert.strictEqual(k("customer request"), "customer:Customer"); assert.strictEqual(k("Customer"), "customer:Customer"); assert.strictEqual(k("Customer's order"), "customer:Customer");
  assert.strictEqual(k("Soel litter", ["soel"]), "upkeep:Soel", "a remark that starts with a listed name"); assert.strictEqual(k("Soel"), "", "unlisted name still ignored");
  assert.strictEqual(k("personal"), "upkeep:Personal"); assert.strictEqual(k("customer service number"), "", "not a request");
  assert.deepStrictEqual(R.classify(null), { kind: "", label: "" });
  assert.deepStrictEqual(R.parseNames(" Soel, soel ;Mimi\n,"), ["soel", "mimi"]);
});
t("same product despite wording of size and quantity", () => {
  assert.strictEqual(R.itemKey("Ginkgo Coffee 30 sachets x2"), R.itemKey("ginkgo coffee, 30 sachets"));
  assert.strictEqual(R.itemKey("Sample serum 2 bottles 50ml"), "sample serum");
  assert.notStrictEqual(R.itemKey("Black coffee"), R.itemKey("Ginkgo coffee"));
});
const P = (id, o) => Object.assign({ id, item: "Item " + id, status: "Delivered", remark: "for personal use", price: 10, qty: 1, platform: "Shopee", category: "Others", ordered: "2026-10-01" }, o);
t("upkeep: groups repeat orders, works out the gap and when the next order is due", () => {
  const parcels = [
    P(1, { item: "Ginkgo coffee 30 sachets", ordered: "2026-09-01" }), P(2, { item: "Ginkgo Coffee, 30 sachets", ordered: "2026-10-01" }), P(3, { item: "ginkgo coffee 30 sachets x2", ordered: "2026-10-31", status: "Pending" }),
    P(4, { item: "Cat food", ordered: "2026-11-20", remark: "for Soel" }),                         // once only
    P(5, { item: "Not tracked", remark: "Shopee" }), P(7, { item: "Bag", remark: "for customer" }),
    P(6, { item: "Collagen", ordered: "2026-12-01", delivered: "2026-12-05", reorderDays: 30 })      // one order, but with a reorder period
  ];
  const r = R.build(parcels, "2026-11-25", "Soel").upkeep;
  assert.strictEqual(r.stats.total, 5); assert.strictEqual(r.requests[0].item, "Collagen", "newest first");
  const g = r.repeat.find(x => /ginkgo/i.test(x.item));
  assert.deepStrictEqual([g.n, g.gap, g.source, g.last, g.due, g.daysLeft, g.open], [3, 30, "history", "2026-10-31", "2026-11-30", 5, 1], "median gap 30 days, next due 30 Nov");
  const c = r.repeat.find(x => x.item === "Collagen");
  assert.deepStrictEqual([c.gap, c.source, c.due, c.daysLeft], [30, "reorder", "2027-01-04", 40], "reorder period counted from delivery");
  assert.deepStrictEqual(r.repeat.map(x => x.item.split(" ")[0].toLowerCase()), ["ginkgo", "collagen"], "soonest due first");
  assert.deepStrictEqual(r.oneOff.map(x => [x.item, x.labels]), [["Cat food", ["Soel"]]]);
  assert.deepStrictEqual([r.stats.waiting, r.stats.repeatItems, r.stats.dueSoon, r.stats.spent], [1, 2, 1, 50]);
  assert.deepStrictEqual([g.sample.price, g.sample.platform, g.sample.remark], [10, "Shopee", "for personal use"], "sample for 'order again'");
});
t("customer requests are a separate list from upkeep", () => {
  const parcels = [P(1, { item: "Bag", remark: "for customer", status: "Scheduled" }), P(2, { item: "Serum", remark: "for personal use" })];
  const b = R.build(parcels, "2026-11-25", "");
  assert.deepStrictEqual([b.customer.stats.total, b.customer.stats.waiting, b.upkeep.stats.total], [1, 1, 1]);
  assert.strictEqual(b.customer.requests[0].label, "Customer");
});
t("empty and messy input does not break", () => {
  assert.deepStrictEqual(R.build([], "2026-11-25").customer.stats, { total: 0, waiting: 0, repeatItems: 0, dueSoon: 0, spent: 0 });
  assert.strictEqual(R.build([{ id: 1, remark: "for customer" }], "2026-11-25").customer.oneOff.length, 1);
  assert.strictEqual(R.build(undefined).upkeep.requests.length, 0);
});
t("previous orders become templates: distinct, newest first, searchable", () => {
  const ps = [{ id: 1, item: "Face serum 30ml", ordered: "2026-01-01", price: 20 }, { id: 2, item: "Face serum 30ml", ordered: "2026-03-01", price: 22, remark: "for personal use" }, { id: 3, item: "Cat litter 5kg", ordered: "2026-02-01", price: 15 }, { id: 4, item: "New Item" }];
  const all = R.templates(ps, "", 6); assert.deepStrictEqual(all.map(x => x.item), ["Face serum 30ml", "Cat litter 5kg"]); assert.strictEqual(all[0].price, 22); assert.strictEqual(all[0].n, 2); assert.strictEqual(all[0].remark, "for personal use");
  assert.deepStrictEqual(R.templates(ps, "litter").map(x => x.item), ["Cat litter 5kg"]); assert.deepStrictEqual(R.templates([], "x"), []);
});
console.log("\n" + n + " tests passed");
