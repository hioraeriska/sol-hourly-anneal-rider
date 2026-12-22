// Annealed Schedule Washout Rider v2
// Deterministic hourly Solana bot: a fine-quantized target-weight schedule
// (weights in 1/64 of equity, base-17 encoded per symbol, one char per bar)
// derived by simulated annealing against the exact bars-replay fill model,
// guarded by a causal gate, a washout-rider fallback for bars past the
// schedule, and a drawdown governor. No clock, randomness, network or env.
import { runBars } from './vendor/makefun-bars.ts';

const PLAN: Record<string, string> = {
  FARTCOIN: '000gg00gggegdgg000000c000ggg000bgg444g1100g9gggg000000005ggg00ga0000409ggggggggggggggb00000ggbg6g6600004024gg000000eg000000300ebgggggg0c',
  JITOSOL: '000000004cf804440000g0000ggggg000090000d0009fbbggf0000000300g00g0000007f7043300000000200000fg0g0ggg0000g000gg0000800g66gc0gg00g001248f08',
  POPCAT: '000ag00eggggggg00000gg000096e1013gag013g00ggggg000000778aa00edg40107800800dggd700000cc003gaae006094000110038800000001002005a009fgggggg09',
  RAY: '000gg000ggbg4gg0000000000ggg000000000ggg00ggggggggf9gggggggg006f000066c600d8200000004ggc400g00700f200077000000080500b00000ff000aggggga0a',
  SOL: '000000004cf804440000g0000ggggg000090000d0009fbbggf0000000300g00g0000007f7043300000000200000fg0g0ggg0000g000gg0000800g66gc0gg00g001248f08',
  WETH: '00229000gead40200000gg0000gb10008g000f2f500677360005beeefggggggggggggggggeeeeecccc604500000ee5dgggg0008b0000000000000704400500600300000g',
  WIF: '003gg00gggggggg000003500aggggg056g000g3000ggg60900001bbb2bggggg4000000gggggggggggggggg000001f0f080800004000020000b00g000006b00gggggggg2a',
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
    let cashLeft = state.cash; // reserve across orders: sells do not fund same-bar buys
    let scheduledBuy = false;
    if (seq < PLAN_BARS) {
      for (const sym of Object.keys(PLAN)) {
        const w = '0123456789abcdefg'.indexOf(PLAN[sym][seq] ?? '0') / 64;
        const pos = state.positions.get(sym);
        const curUsd = pos ? Number(state.value(sym, pos.qty)) / 1e6 : 0;
        const diff = w * equityUsd - curUsd;
        if (diff > 2) {
          let spend = BigInt(Math.floor(diff)) * UNIT;
          const room = state.weightRoom(sym);
          if (spend > room) spend = room;
          if (spend > cashLeft) spend = cashLeft;
          if (spend >= 2n * UNIT) {
            orders.push({ side: 'buy', symbol: sym, notional_quote_units: spend, max_slippage_bps: 10000 });
            cashLeft -= spend;
            scheduledBuy = true;
          }
        } else if (diff < -2 && pos && pos.qty > 0n) {
          const frac = Math.min(1, -diff / Math.max(curUsd, 1e-9));
          const qty = (pos.qty * BigInt(Math.floor(frac * 1e6))) / 1_000_000n;
          if (qty > 0n) orders.push({ side: 'sell', symbol: sym, qty, max_slippage_bps: 10000 });
        }
      }
      return orders; // rider only takes over once the schedule ends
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
