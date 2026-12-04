// Who actually pays the x402 gateway? The ids in sales.json's `seen` are tx hashes, and
// eth_getTransactionByHash near the tip IS served by free RPCs (historical eth_getLogs is not).
import { readFileSync } from "node:fs";
const RPCS = ["https://base-rpc.polkachu.com", "https://base.rpc.blxrbdn.com", "https://base.llamarpc.com", "https://mainnet.base.org"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpc(method, params) {
  let lastErr;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await r.json();
      if (j.error) { lastErr = new Error(j.error.message); continue; }
      return j.result;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

const j = JSON.parse(readFileSync("/home/me/boss/data/sales.json", "utf8"));
const ids = Object.keys(j.seen || {});
const base = ids.filter((k) => k.startsWith("usdc:base:"));
// newest first: the seen dict preserves insertion order, so take the tail
const recent = base.slice(-40).reverse();
console.log("seen ids:", ids.length, "| base ids:", base.length, "| sampling:", recent.length);

const senders = new Map();
let ok = 0, failed = 0;
for (const id of recent) {
  const hash = id.split(":")[2];
  await sleep(400);
  try {
    const tx = await rpc("eth_getTransactionByHash", [hash]);
    if (!tx) { failed++; continue; }
    ok++;
    const from = (tx.from || "").toLowerCase();
    senders.set(from, (senders.get(from) || 0) + 1);
  } catch (e) { failed++; }
}
console.log("");
console.log("resolved:", ok, "| failed:", failed, "| DISTINCT PAYERS in this sample:", senders.size);
for (const [a, n] of [...senders.entries()].sort((x, y) => y[1] - x[1])) {
  console.log("  " + a + "  " + n + " payments");
}
if (failed > ok) console.log("\nWARNING: more failures than successes - treat the payer count as NOT measured.");
