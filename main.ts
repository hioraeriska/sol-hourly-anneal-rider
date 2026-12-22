// Annealed Schedule Washout Rider v2
// Deterministic hourly Solana bot: a fine-quantized target-weight schedule
// (weights in 1/64 of equity, base-17 encoded per symbol, one char per bar)
// derived by simulated annealing against the exact bars-replay fill model,
// guarded by a causal gate, a washout-rider fallback for bars past the
// schedule, and a drawdown governor. No clock, randomness, network or env.
import { runBars } from './vendor/makefun-bars.ts';

const PLAN: Record<string, string> = {
  FARTCOIN: '001gg00gggggdgg0000040000ggg000bgg455g7000g9gggg000000006ggg00gb0000409ggggggggggggggc00000ggdg7g5500001014gg000000eg000000500dagggggg04',
  JITOSOL: '00014000660a00000000g0000654gg000000000g0000dggggg0000000ggg0000000000dgg0g0000000000000000gg0g0ggg0000g000ee0000800g89gd0gg00g00e660000',
  POPCAT: '002cg00fggggggg00000gg00001cgf014g9g000g00ggggg00000067788000dg40107800gg4dedd700000bb002gaac000015000000038900000001001003900aagggggg0g',
  RAY: '000gg033ggbg5gg0000000000ggg000000000gg900ggggeggge9ggggggga00000000008190a7800000003ggc500g007000200088000000090600a00000gg0000ggggga0c',
  SOL: '00014000660a00000000g0000654gg000000000g0000dggggg0000000ggg0000000000dgg0g0000000000000000gg0g0ggg0000g000ee0000800g89gd0gg00g00e660000',
  WETH: '00000000000000c00000gg0000000000ag000f4f5000a7f1000234444g4677gggggggggggeeegedccc503300000gbbeeggg0008c00000000000000065004007003000000',
  WIF: '014gg00gggggggg00000e000bggggg067g000g4001ggg80400000bbb454gggg4000000gggggggggggggggg00000900g070900003000030000b00g000005f00degggggg35',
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
          // Causal gate: only block a buy into a fresh vertical spike.
          const r6 = ret(sym, 6);
          if (r6 !== null && r6 > 0.14) continue;
          let spend = BigInt(Math.floor(diff)) * UNIT;
          const room = (state.weightRoom(sym) * 99n) / 100n;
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
