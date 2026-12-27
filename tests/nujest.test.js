// node tests/nujest.test.js
const assert = require("assert"); const E = require("../js/nujest.js"); let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok - " + name); };
t("quantity and keywords are read from a line", () => {
  let q = E.parseLine("5 packs kopi chelims"); assert.strictEqual(q.qty, 5); assert.deepStrictEqual(q.terms, [["kopi"], ["chelims"]]);
  q = E.parseLine("10pcs glad2glow/ g2g grip primer"); assert.strictEqual(q.qty, 10); assert.deepStrictEqual(q.terms, [["glad2glow", "g2g"], ["grip"], ["primer"]]);
  assert.strictEqual(E.parseLine("kopi chelims x3").qty, 3); assert.strictEqual(E.parseLine("kopi chelims 4 pcs").qty, 4); assert.strictEqual(E.parseLine("serum").qty, 1);
  assert.strictEqual(E.parseLine("2x serum").qty, 2);
});
t("aliases work both ways", () => {
  const a = E.parseAliases("g2g = glad2glow"); assert.deepStrictEqual(E.parseLine("3 g2g primer", a).terms[0], ["g2g", "glad2glow"]);
  assert(E.matches(E.parseLine("3 g2g primer", a).terms, "Glad2Glow Grip Primer 30ml"));
});
t("matching needs every keyword", () => {
  const q = E.parseLine("kopi chelims").terms; assert(E.matches(q, "Kopi Chelims Original 10 sachets")); assert(!E.matches(q, "Kopi O")); assert(!E.matches([], "x"));
});
t("history sets the item's weight; no history uses the general curve", () => {
  const parcels = [{ item: "Kopi Chelims 5 packs", qty: 5, nujCost: 6 }, { item: "Kopi Chelims", qty: 5, nujCost: 6 }, { item: "Lipstick", qty: 5, nujCost: 3 }];
  const r = E.estimateLine("10 packs kopi chelims", parcels); assert.strictEqual(r.source, "history"); assert.strictEqual(r.matched, 2);
  assert.strictEqual(r.base, 9); assert.strictEqual(r.fee, 10.8, "fee 6 for 5 items is 1.2x the usual 5, so 9 x 1.2");
  const g = E.estimateLine("10 serum", parcels); assert.strictEqual(g.source, "general"); assert.strictEqual(g.fee, 9);
});
t("several lines add up", () => {
  const r = E.estimateAll("5 packs kopi chelims\n10pcs glad2glow/ g2g grip primer\n\n", [], ""); assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.qty, 15); assert.strictEqual(r.total, 5 + 9); assert.strictEqual(r.oneParcel, E.baseFee(15));
  assert.deepStrictEqual(E.estimateAll("", [], ""), { rows: [], qty: 0, total: 0, oneParcel: 0 });
});
t("a bare number after the name is the quantity; a line with no name is flagged", () => {
  const q = E.parseLine("kopi chelims 5"); assert.strictEqual(q.qty, 5); assert.deepStrictEqual(q.terms, [["kopi"], ["chelims"]]);
  assert.strictEqual(E.parseLine("g2g primer 30ml").qty, 1);
  assert.strictEqual(E.estimateLine("10 pcs", []).source, "nokeyword");
});
t("an absurd quantity is capped", () => {
  assert.strictEqual(E.parseLine("99999 kopi").qty, E.MAX_QTY); assert.strictEqual(E.baseFee(99999), E.baseFee(E.MAX_QTY)); assert(E.estimateLine("99999 kopi", []).fee < 200);
  assert.strictEqual(E.parseLine("0 kopi").qty, 1);
});
console.log(n + " tests passed");
