// Read-only: how many DISTINCT wallets ever paid the x402 gateway?
// The sales collector records amounts but not payers, so "consistent traffic" could be one
// test wallet looping. This answers that from the chain itself.
const RPCS = [
  "https://base-rpc.polkachu.com",
  "https://base.rpc.blxrbdn.com",
  "https://base.llamarpc.com",
  "https://base.drpc.org",
  "https://1rpc.io/base",
  "https://base.meowrpc.com",
  "https://mainnet.base.org",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const PAY_TO = "0x8E57BFDE053dBb6862991759c19affC5F383d5D0";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const pad = (a) => "0x" + "0".repeat(24) + a.slice(2).toLowerCase();

async function rpc(method, params) {
  let lastErr;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const j = await r.json();
      if (j.error) { lastErr = new Error(j.error.message); continue; }
      return j.result;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

const blockTs = async (n) =>
  parseInt((await rpc("eth_getBlockByNumber", ["0x" + n.toString(16), false])).timestamp, 16);

const tip = parseInt(await rpc("eth_blockNumber", []), 16);
const target = Math.floor(Date.parse("2026-09-18T00:00:00Z") / 1000);
let lo = Math.max(1, tip - 40000000), hi = tip;
while (lo < hi - 1) {
  const mid = Math.floor((lo + hi) / 2);
  if ((await blockTs(mid)) < target) lo = mid; else hi = mid;
}
const start = lo;
const startIso = new Date((await blockTs(start)) * 1000).toISOString();
console.log("tip", tip, "| 2026-09-18T00:00Z is about block", start, "ts", startIso);

// Base is running ~0.2s blocks (measured: 4,000,000 blocks spans ~9 days), so scan a 3-hour
// slice rather than a nominal "day" of 2s blocks. 3h at 0.2s = 54,000 blocks = 27 getLogs calls.
const DAY = 54000;
const senders = new Map();
let logs = 0, failed = 0;
for (let from = start; from < start + DAY; from += 1000) {
  const to = Math.min(from + 999, start + DAY);
  await sleep(1200);
  let res;
  try {
    res = await rpc("eth_getLogs", [{
      fromBlock: "0x" + from.toString(16),
      toBlock: "0x" + to.toString(16),
      address: USDC,
      topics: [TRANSFER, null, pad(PAY_TO)],
    }]);
  } catch (e) {
    failed++;
    if (failed <= 2) console.log("window", from, "-", to, "FAILED:", String(e.message).slice(0, 160));
    continue;
  }
  for (const l of res) {
    logs++;
    const sender = "0x" + l.topics[1].slice(26);
    const usd = parseInt(l.data, 16) / 1e6;
    const cur = senders.get(sender) || { n: 0, usd: 0 };
    cur.n++; cur.usd += usd;
    senders.set(sender, cur);
  }
}
console.log("");
console.log("=== 2026-09-18 UTC: USDC transfers INTO the x402 payout wallet ===");
console.log("windows failed:", failed, "| transfers found:", logs, "| DISTINCT PAYERS:", senders.size);
const rows = [...senders.entries()].sort((a, b) => b[1].n - a[1].n);
for (const [addr, v] of rows) {
  console.log("  " + addr + "  " + String(v.n).padStart(4) + " payments  $" + v.usd.toFixed(4));
}
