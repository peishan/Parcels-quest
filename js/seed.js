// No personal data ships with the app: a fresh install starts empty (your parcels live in this browser and, if you set it up, your private Gist).
const INITIAL_PARCELS = [];

// Clearly fake sample parcels for "Try sample data" on the welcome screen. Dates are relative to today so the reminders have something to show.
function buildDemoParcels() {
  var t = ParcelModel.todayISO(), d = function (n) { return ParcelModel.addDays(t, n); };
  function mk(o) { return Object.assign({ id: 0, nujCost: 0, pickupCode: "", remark: "demo", category: "Others", qty: 1 }, o); }
  return [
    mk({ tracking: "DEMO-SHP-0001", platform: "Shopee", item: "Sample serum, 2 bottles", category: "Beauty Care", price: 39.9, qty: 2, status: "Scheduled", for: "Aisyah", boughtBy: "San", ordered: d(-3), expected: d(1), expectedEnd: d(3) }),
    mk({ tracking: "DEMO-TTK-0002", platform: "TikTok", item: "Sample coffee, 30-day pack", category: "Health Care", price: 118, status: "Delivered", for: "San", boughtBy: "KW Liang", ordered: d(-27), delivered: d(-24), reorderDays: 30 }),
    mk({ tracking: "DEMO-LZD-0003", platform: "Lazada", item: "Sample power bank", category: "Elec. Appl.", price: 87.06, status: "Scheduled", for: "Aisyah", boughtBy: "San", pickupCode: "L-1001", ordered: d(-8), arrived: d(-4) }),
    mk({ tracking: "DEMO-SHP-0004", platform: "Shopee", item: "Sample tote bag, 12 pcs", category: "Fashion Acc", price: 718.8, qty: 12, status: "Pending", for: "San", boughtBy: "San", ordered: d(-20) }),
    mk({ tracking: "DEMO-TMU-0005", platform: "Temu", item: "Sample phone case", category: "Others", price: 12.5, status: "Pending", for: "Joel", boughtBy: "KW Liang", ordered: d(-2), expected: d(9), expectedEnd: d(16) }),
    mk({ tracking: "DEMO-SHP-0006", platform: "Shopee Direct", item: "Sample kitchen set", category: "Kitchen", price: 64, status: "Scheduled", for: "San", boughtBy: "San", pickupCode: "S-2002", ordered: d(-6), arrived: d(-1) })
  ];
}
