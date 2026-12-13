// Runs every tests/e2e/*.test.js in turn and fails if any fails.
const { spawnSync } = require("child_process"), fs = require("fs"), path = require("path");
let failed = 0;
fs.readdirSync(__dirname).filter(f => f.endsWith(".test.js")).sort().forEach(f => {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: "utf8" });
  const last = (r.stdout + r.stderr).trim().split("\n").filter(Boolean).slice(-1)[0] || "";
  console.log((r.status === 0 ? "ok   " : "FAIL ") + f.padEnd(34) + last.slice(0, 110)); if (r.status !== 0) failed++;
});
process.exit(failed ? 1 : 0);
