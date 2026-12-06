// Run: node tests/sync.test.js  — simulated devices syncing through a shared "Gist"
const assert = require("assert");
const M = require("../js/model.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

let clock = 1000;
const now = () => ++clock;
const P = (o) => Object.assign({ id: 0, tracking: "T", platform: "Shopee", category: "Others", item: "i", qty: 1, price: 10, status: "Pending", remark: "", for: "San", pickupCode: "", nujCost: 0 }, o);

class Device {
  constructor(name, remote, parcels) { this.name = name; this.remote = remote; this.parcels = (parcels || []).map((p, i) => Object.assign({}, p, { id: i + 1 })); this.tomb = {}; this.fp = {}; this.pushes = 0; M.stampParcels(this.parcels, this.fp, now(), false); }
  save() { M.stampParcels(this.parcels, this.fp, now(), true); M.reconcileTombstones(this.tomb, this.parcels, now()); }
  add(p) { this.parcels.push(Object.assign(P(p), { id: Math.max(0, ...this.parcels.map(x => x.id)) + 1 })); this.save(); }
  edit(tracking, patch) { Object.assign(this.parcels.find(p => p.tracking === tracking), patch); this.save(); }
  del(tracking) { const i = this.parcels.findIndex(p => p.tracking === tracking); const [gone] = this.parcels.splice(i, 1);
    const have = new Set(this.parcels.map(M.deletionKey)); if (!have.has(M.deletionKey(gone))) M.recordDeletion(this.tomb, gone, now()); this.save(); }
  sync() {                                   // mirrors js/sync.js: pull -> merge -> push if different
    const r = this.remote;
    if (r.data) {
      this.tomb = M.mergeTombstones(this.tomb, r.data.deleted); M.applyTombstones(this.parcels, this.tomb);
      M.mergeParcels(this.parcels, JSON.parse(JSON.stringify(r.data.parcels)), { sync: true, tombstones: this.tomb });
      M.stampParcels(this.parcels, this.fp, now(), false);
    }
    const same = r.data && M.canonList(r.data.parcels, r.data.deleted) === M.canonList(this.parcels, this.tomb);
    if (!same) { r.data = { parcels: JSON.parse(JSON.stringify(this.parcels)), deleted: JSON.parse(JSON.stringify(this.tomb)) }; this.pushes++; r.version++; return true; }
    return false;
  }
}
// run sync rounds until nobody pushes; fails if it doesn't settle (ping-pong)
function settle(devs, max = 8) { for (let round = 1; round <= max; round++) { let pushed = false; devs.forEach(d => { if (d.sync()) pushed = true; }); if (!pushed) return round; } throw new Error("did not converge: devices keep uploading"); }
const view = (d) => d.parcels.map(p => p.tracking + ":" + p.price + ":" + p.status).sort().join("|");

t("a new parcel on A reaches B, then everything is quiet", () => {
  const remote = { data: null, version: 0 }; const A = new Device("A", remote), B = new Device("B", remote);
  A.add({ tracking: "N1" }); settle([A, B]);
  assert.strictEqual(view(A), view(B)); assert.strictEqual(B.parcels.length, 1);
});
t("concurrent edits to the same parcel: the later edit wins on both devices and syncing settles", () => {
  const remote = { data: null, version: 0 }; const A = new Device("A", remote, [P({ tracking: "E", price: 10 })]), B = new Device("B", remote, [P({ tracking: "E", price: 10 })]);
  settle([A, B]);
  A.edit("E", { price: 20 }); B.edit("E", { price: 30 });          // B edits later
  settle([A, B]); assert.strictEqual(view(A), view(B)); assert.strictEqual(A.parcels[0].price, 30, "later edit wins");
});
t("an edit on A is not overwritten by a stale B (the 'lost update' ping-pong)", () => {
  const remote = { data: null, version: 0 }; const A = new Device("A", remote, [P({ tracking: "E", price: 10 })]), B = new Device("B", remote, [P({ tracking: "E", price: 10 })]);
  settle([A, B]); A.edit("E", { price: 99 }); A.sync();               // A uploads; B has not synced yet
  const rounds = settle([B, A]); assert.strictEqual(B.parcels[0].price, 99); assert.ok(rounds <= 3, "rounds " + rounds);
});
t("a delete on A is applied on B and a stale B cannot bring it back", () => {
  const remote = { data: null, version: 0 }; const seed = [P({ tracking: "D" }), P({ tracking: "K" })];
  const A = new Device("A", remote, seed), B = new Device("B", remote, seed); settle([A, B]);
  A.del("D"); A.sync(); settle([B, A]);
  assert.deepStrictEqual(B.parcels.map(p => p.tracking), ["K"]); assert.deepStrictEqual(remote.data.parcels.map(p => p.tracking), ["K"]);
});
t("delete then add it back on A: it survives on B (restore record beats the delete)", () => {
  const remote = { data: null, version: 0 }; const seed = [P({ tracking: "R" })]; const A = new Device("A", remote, seed), B = new Device("B", remote, seed); settle([A, B]);
  A.del("R"); settle([A, B]); assert.strictEqual(B.parcels.length, 0);
  A.add({ tracking: "R" }); settle([A, B]); assert.strictEqual(A.parcels.length, 1); assert.strictEqual(B.parcels.length, 1);
});
t("legacy data without edit stamps that differs between devices converges deterministically", () => {
  const remote = { data: null, version: 0 };
  const A = new Device("A", remote, [P({ tracking: "L", price: 11, status: "Pending" })]), B = new Device("B", remote, [P({ tracking: "L", price: 12, status: "Pending" })]);
  A.parcels.forEach(p => delete p.u); B.parcels.forEach(p => delete p.u);
  settle([A, B]); assert.strictEqual(view(A), view(B));
});
t("status only moves forward when stamps tie: Delivered on one device beats Pending on the other", () => {
  const remote = { data: null, version: 0 }; const A = new Device("A", remote, [P({ tracking: "S", status: "Delivered" })]), B = new Device("B", remote, [P({ tracking: "S", status: "Pending" })]);
  A.parcels.forEach(p => delete p.u); B.parcels.forEach(p => delete p.u);
  settle([A, B]); assert.strictEqual(A.parcels[0].status, "Delivered"); assert.strictEqual(B.parcels[0].status, "Delivered");
});
t("three devices, adds + edits + a delete, all at once: everyone converges", () => {
  const remote = { data: null, version: 0 }; const seed = [P({ tracking: "S1", price: 1 }), P({ tracking: "S2", price: 2 })];
  const A = new Device("A", remote, seed), B = new Device("B", remote, seed), C = new Device("C", remote, seed); settle([A, B, C]);
  A.add({ tracking: "A1" }); B.edit("S1", { price: 50 }); C.del("S2"); C.add({ tracking: "C1" });
  settle([A, B, C]); assert.strictEqual(view(A), view(B)); assert.strictEqual(view(B), view(C));
  assert.deepStrictEqual(A.parcels.map(p => p.tracking).sort(), ["A1", "C1", "S1"]); assert.strictEqual(A.parcels.find(p => p.tracking === "S1").price, 50);
});
t("comparison ignores order, local ids and edit stamps (so identical data is never re-uploaded)", () => {
  const a = [P({ tracking: "1", id: 1, u: 5 }), P({ tracking: "2", id: 2, u: 6 })], b = [P({ tracking: "2", id: 9, u: 100 }), P({ tracking: "1", id: 3 })];
  assert.strictEqual(M.canonList(a, {}), M.canonList(b, {}));
  assert.notStrictEqual(M.canonList(a, {}), M.canonList([P({ tracking: "1" })], {}));
});
t("stampParcels stamps new and edited parcels only", () => {
  const fp = {}; const list = [P({ tracking: "X" }), P({ tracking: "Y" })];
  assert.strictEqual(M.stampParcels(list, fp, 10, false), 0, "baseline does not stamp");
  list[0].price = 77; list.push(P({ tracking: "Z" }));
  assert.strictEqual(M.stampParcels(list, fp, 20, true), 2); assert.deepStrictEqual(list.map(p => p.u), [20, undefined, 20]);
  assert.strictEqual(M.stampParcels(list, fp, 30, true), 0, "nothing changed");
  const arrived = [P({ tracking: "W", u: 5 })]; assert.strictEqual(M.stampParcels(arrived, {}, 99, true), 0, "a parcel that arrived with a stamp keeps it"); assert.strictEqual(arrived[0].u, 5);
});
console.log("\n" + n + " tests passed");
