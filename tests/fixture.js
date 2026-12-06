// Deterministic, synthetic parcels for tests (no real data). Covers every tracking format the app parses.
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function makeParcels(n = 214, seed = 7) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)], digits = (k) => Array.from({ length: k }, () => Math.floor(r() * 10)).join("");
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const out = [];
  for (let i = 0; i < n; i++) {
    const platform = i % 10 < 6 ? "TikTok" : i % 10 < 9 ? "Shopee" : "Lazada";
    let tracking;
    if (platform === "TikTok") tracking = "680" + digits(12);
    else if (platform === "Shopee") tracking = i % 13 === 0 ? "SPXMY" + digits(12) : "MY26" + digits(10) + (r() < 0.5 ? pick(letters.split("")) : digits(1));
    else tracking = i % 11 === 0 ? "LAZCA" + digits(10) : i % 17 === 0 ? "NLMYA" + digits(8) : "649" + digits(9);
    const status = pick(["Delivered", "Delivered", "Delivered", "Pending", "Scheduled", "Cancelled"]);
    out.push({
      id: i + 1, tracking, platform, category: pick(["Beauty Care", "Health Care", "Fashion Acc", "Elec. Appl.", "Others"]),
      item: "Sample item " + (i + 1), qty: 1 + Math.floor(r() * 12), price: Math.round(r() * 50000) / 100, pickupCode: r() < 0.4 ? (r() < 0.5 ? "L-" : "S-") + digits(5) : "",
      nujCost: r() < 0.3 ? 3 : 0, status, remark: platform, for: r() < 0.8 ? "Aisyah" : "San",
    });
  }
  return out;
}
module.exports = { makeParcels };
