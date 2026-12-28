// node tests/images.test.js
const assert = require("assert"); const I = require("../js/images.js"); let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok - " + name); };
const OK = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
t("same product, different wording, same key", () => { assert.strictEqual(I.keyOf("Face serum 30ml"), I.keyOf("face SERUM 50ml x2")); assert.notStrictEqual(I.keyOf("Face serum"), I.keyOf("Cat litter")); assert(I.keyOf("") === ""); });
t("only small JPEG data URLs are accepted", () => {
  assert(I.validThumb(OK)); assert(!I.validThumb("javascript:alert(1)")); assert(!I.validThumb('data:image/jpeg;base64,AA" onerror="x')); assert(!I.validThumb("data:image/svg+xml;base64,AAAA")); assert(!I.validThumb(OK + "A".repeat(40000))); assert(!I.validThumb(null));
  assert.deepStrictEqual(Object.keys(I.clean({ a: OK, b: "bad", "": OK, c: 5 })), ["a"]);
});
t("merge only adds: local pictures are never replaced, bad ones are ignored", () => {
  const local = { a: OK }, other = "data:image/jpeg;base64,/9j/AAAA";
  assert.strictEqual(I.merge(local, { a: other, b: other, c: "nope" }), 1); assert.strictEqual(local.a, OK); assert.strictEqual(local.b, other); assert(!("c" in local));
  assert.strictEqual(I.merge(local, null), 0);
});
t("signature changes when a picture is added", () => { assert.notStrictEqual(I.signature({ a: OK }), I.signature({ a: OK, b: OK })); assert.strictEqual(I.signature({ a: OK }), I.signature({ a: "data:image/jpeg;base64,/9j/BBBB" })); });
console.log(n + " tests passed");
