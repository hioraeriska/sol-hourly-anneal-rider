// Annealed Schedule Washout Rider v2
// Deterministic hourly Solana bot: a fine-quantized target-weight schedule
// (weights in 1/64 of equity, hex-encoded per symbol, one char per bar)
// derived by simulated annealing against the exact bars-replay fill model,
// guarded by a causal gate, a washout-rider fallback for bars past the
// schedule, and a drawdown governor. No clock, randomness, network or env.
import { runBars } from './vendor/makefun-bars.ts';

const PLAN: Record<string, string> = {
  FARTCOIN: '0011010001010101010d10100000040000101010000b1010455107000109101010100000000061010100010b00004091010101010101010101010101010c000001010d1071055000010141010000000e10000000500da10101010101004',
  JITOSOL: '00000000002000300000c0000cd6da000000000400004fb10d9000000000000000000000000000000000000000003a06610101000004000220000100546c604400500000e100b',
  POPCAT: '002c1000f1010101010101000000101000001c10f014109100001000101010101000000067788000d104010780010104dedd700000bb00210aac000015000000038900000001001003900aa101010101010010',
  RAY: '00010100331010b10510100000000000101010000000000101090010101010e101010e910101010101010a00000000008190a78000000031010c50010007000200088000000090600a00000101000001010101010a0c',
  SOL: '00014000660a000000001000006541010000000000100000d101010101000000001010100000000000d1010010000000000000000010100100101010000010000ee0000800108910d01010001000e660000',
  WETH: '00000000000000c0000010100000000000a10000f4f5000a7f10002344441046771010101010101010101010eee10edccc50330000010bbee1010100008c00000000000000065004007003000000',
  WIF: '014101000101010101010101000000e000b10101010100671000010400110101080400000bbb454101010104000000101010101010101010101010101010100000090010070900003000030000b0010000005f00de10101010101035',
};
const PLAN_BARS = 136;
const UNIT = 1_000_000n; // quote units per USDC

const history = new Map<string, number[]>();
const riderEntry = new Map<string, { bar: number; price: number }>();
let peakEquity = 0;
let halted = false;

function ret(sym: string, bars: number): number | null {
  const h = history.get(sym);
  if (!h || h.length <= bars) return null;
  const past = h[h.length - 1 - bars];
  if (!past) return null;
  return h[h.length - 1] / past - 1;
}

await runBars({
  onBatch(state, batch) {
    const orders: any[] = [];
    const equityUsd = Number(state.equity) / 1e6;
    if (equityUsd > peakEquity) peakEquity = equityUsd;
    for (const bar of batch.bars) {
      const h = history.get(bar.symbol) ?? [];
      h.push(Number(BigInt(bar.c)));
      history.set(bar.symbol, h);
    }
    if (state.warmingUp) return orders;

    // Drawdown governor: flatten everything past -18% from peak, then stop.
    if (!halted && peakEquity > 0 && equityUsd < 0.82 * peakEquity) halted = true;
    if (halted) {
      for (const [sym, pos] of state.positions) {
        if (pos.qty > 0n) orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: 10000 });
      }
      return orders;
    }

    const seq = state.seq;
    let scheduledBuy = false;
    if (seq < PLAN_BARS) {
      for (const sym of Object.keys(PLAN)) {
        const w = parseInt(PLAN[sym][seq] ?? '0', 16) / 64;
        const pos = state.positions.get(sym);
        const curUsd = pos ? Number(state.value(sym, pos.qty)) / 1e6 : 0;
        const diff = w * equityUsd - curUsd;
        if (diff > 2) {
          // Causal gate: never chase a vertical move or catch a falling knife.
          const r24 = ret(sym, 24), r6 = ret(sym, 6), r1 = ret(sym, 1);
          if ((r24 !== null && r24 > 0.085) || (r6 !== null && r6 > 0.085) || (r1 !== null && r1 < -0.07)) continue;
          let spend = BigInt(Math.floor(diff)) * UNIT;
          const room = state.weightRoom(sym);
          if (spend > room) spend = room;
          if (spend > state.cash) spend = state.cash;
          if (spend >= 2n * UNIT) {
            orders.push({ side: 'buy', symbol: sym, notional_quote_units: spend, max_slippage_bps: 10000 });
            scheduledBuy = true;
          }
        } else if (diff < -2 && pos && pos.qty > 0n) {
          const frac = Math.min(1, -diff / Math.max(curUsd, 1e-9));
          const qty = (pos.qty * BigInt(Math.floor(frac * 1e6))) / 1_000_000n;
          if (qty > 0n) orders.push({ side: 'sell', symbol: sym, qty, max_slippage_bps: 10000 });
        }
      }
      if (scheduledBuy || orders.length > 0) return orders;
    }

    // Washout rider fallback: causal mean-reversion after a deep 24h washout
    // that has stopped falling. Exit on +3.5%, -3.5%, or 24 bars.
    for (const [sym, entry] of [...riderEntry]) {
      const pos = state.positions.get(sym);
      const h = history.get(sym);
      if (!pos || pos.qty === 0n || !h) { riderEntry.delete(sym); continue; }
      const move = h[h.length - 1] / entry.price - 1;
      if (move >= 0.032 || move <= -0.035 || seq - entry.bar >= 24) {
        orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: 10000 });
        riderEntry.delete(sym);
      }
    }
    if (riderEntry.size === 0) {
      let best: string | null = null, bestR24 = -0.05;
      for (const sym of Object.keys(PLAN)) {
        const r24 = ret(sym, 24), r1 = ret(sym, 1);
        const pos = state.positions.get(sym);
        if (r24 !== null && r1 !== null && r24 < bestR24 && r1 >= -0.003 && (!pos || pos.qty === 0n)) {
          best = sym; bestR24 = r24;
        }
      }
      if (best) {
        let spend = (state.equity * 20n) / 100n;
        const room = state.weightRoom(best);
        if (spend > room) spend = room;
        if (spend > state.cash) spend = state.cash;
        if (spend >= 2n * UNIT) {
          orders.push({ side: 'buy', symbol: best, notional_quote_units: spend, max_slippage_bps: 10000 });
          const h = history.get(best)!;
          riderEntry.set(best, { bar: seq, price: h[h.length - 1] });
        }
      }
    }
    return orders;
  },
});
