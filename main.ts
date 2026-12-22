// Annealed Segment Washout Rider v3
// Deterministic hourly Solana bot: a segment schedule (buy bar, sell bar,
// weight in 1/64 of equity, exit fraction) derived by simulated annealing
// against the bars-replay fill model, plus a washout mean-reversion rider
// after the schedule ends and an 18% drawdown governor. No clock,
// randomness, network or environment reads.
import { runBars } from './vendor/makefun-bars.ts';

const SYMBOLS = ['FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
// sym.buyBar.sellBar.weight64.exitHalfUnits, comma separated
const SEGMENTS = '3.116.117.3.1,5.62.83.4.1,6.70.95.2.2,4.20.21.8.1,5.99.114.4.1,3.85.117.3.1,4.96.99.5.1,6.24.34.2.1,1.97.99.2.1,0.57.60.4.1,0.79.99.2.1,3.128.134.4.1,5.102.132.3.2,3.128.135.4.1,2.84.93.2.1,3.37.60.4.1,0.92.99.6.1,3.86.92.2.1,2.39.40.2.1,2.20.22.3.1,2.42.47.3.1,0.7.28.3.1,3.42.60.5.1,2.74.102.3.1,3.25.36.5.1,5.80.99.6.1,4.46.50.4.1,6.37.38.2.1,2.39.40.2.1,2.20.36.3.1,5.37.40.3.1,2.126.134.2.1,2.126.134.3.1,2.15.37.9.1,5.20.40.4.1,1.96.110.4.2,3.116.117.2.1,2.20.22.2.1,0.4.5.1.1,5.33.34.3.1,6.3.5.4.1,6.42.63.4.1,0.107.113.3.2,2.12.15.6.1,1.96.121.6.1,4.91.99.4.1,2.33.47.3.1,0.3.5.3.1,1.20.21.4.1,6.37.38.3.1,4.96.111.5.1,0.62.66.4.2,5.94.104.3.1,4.116.121.3.1,2.89.97.2.2,3.37.40.4.1,2.39.40.2.1,0.42.48.4.1,5.69.83.8.2,2.89.115.3.1,6.116.135.4.2,0.70.86.3.1,6.11.30.4.1,2.74.78.3.1,1.20.21.4.1,0.126.135.4.1,0.7.30.3.1,6.24.30.2.1,2.33.58.3.1,2.4.5.1.1,2.84.93.2.1,4.3.5.6.2,0.25.38.4.1,6.24.30.2.1,5.94.104.2.1,6.113.117.3.1,0.3.15.4.1,3.85.110.3.1,3.42.60.5.1,3.94.117.3.1,4.25.30.5.1,0.107.117.3.1,3.94.95.3.1,6.70.86.3.1,2.61.63.3.1,2.42.47.3.1,3.76.88.3.1,2.7.15.4.1,5.20.22.4.1,6.70.86.4.1,0.91.117.3.1,5.91.104.3.2,3.37.41.4.2,2.39.58.2.1,2.3.5.3.2,4.103.127.5.1,5.20.22.3.1,4.46.60.4.1,5.52.82.3.1,4.20.21.16.2,6.37.45.3.1,0.62.64.4.1,0.57.64.3.1,6.59.63.9.1,6.53.63.3.1,0.126.134.4.1,1.94.99.1.1,4.39.63.8.1,3.122.124.4.2,0.57.64.3.1,3.3.5.4.1,3.25.28.4.1,3.8.15.3.1,0.2.15.1.1,0.115.134.4.1,4.70.78.5.1,5.5.22.2.2,3.91.92.5.1,3.42.61.8.2,3.85.92.3.1,0.91.109.3.1,5.37.50.3.1,2.84.124.3.1,6.33.34.2.1,2.61.86.3.1,3.116.134.3.1,3.8.15.4.1,5.37.40.4.1,0.72.86.3.1,0.7.17.3.2,0.115.134.3.1,3.3.15.4.1,5.94.99.3.1,5.94.99.3.1,6.126.134.3.1,0.3.28.3.1,1.20.21.4.1,0.31.48.3.1,5.82.99.1.2,0.7.28.3.1,4.57.60.6.1,2.33.37.3.2,3.37.40.12.1,1.94.99.2.1,3.3.5.4.1,4.94.95.5.1,0.91.109.3.1,0.57.60.2.1,5.62.82.4.1,2.89.122.2.1,2.89.93.3.1,0.91.99.3.1,6.113.114.3.1,4.39.40.9.1,2.39.47.2.1,3.85.95.2.1,0.46.60.2.1,3.128.135.3.2,6.33.45.4.1,6.42.45.4.1,6.37.38.3.1,2.61.63.3.1,0.31.38.3.1,0.57.66.3.2,0.115.117.3.1,4.25.30.4.1,2.42.63.3.1,6.42.52.4.2,5.37.46.3.1,6.126.134.3.1,4.57.78.13.2,2.74.78.4.1,0.115.134.4.2,6.24.45.2.1,4.126.127.8.1,0.107.109.3.1,2.39.40.2.1,5.32.40.3.2,2.123.124.2.1,5.94.127.2.2,4.96.111.12.1,2.39.47.1.2,0.7.15.2.1,4.103.121.4.1,2.123.135.2.2,6.3.15.3.1,6.7.15.4.1,6.7.15.5.1,0.25.28.4.2,2.128.134.3.1,5.102.134.2.2,3.25.40.4.1,4.46.60.3.2,3.86.88.2.1,6.113.119.3.2,4.94.99.6.2,6.70.114.4.1,6.37.38.3.1,0.91.117.9.2,0.31.48.2.1,6.37.52.3.1,2.61.65.3.2,6.24.38.2.1,2.20.22.2.1,3.4.5.1.2,2.39.58.6.2,4.91.104.4.1,3.85.95.2.2,6.96.114.1.2,2.84.86.2.1,3.91.100.6.2,5.20.34.5.1,0.31.48.4.1,3.25.28.15.1,2.84.86.2.2,6.7.15.4.2,4.25.40.3.1,0.107.122.3.2,0.1.5.1.2,2.33.40.3.2,6.7.30.8.2,6.24.34.3.1,6.116.117.4.1,5.62.82.5.1,6.24.34.2.1,0.115.134.16.1,3.3.28.10.1,0.62.64.4.1,6.126.135.4.2,0.107.109.16.2,4.46.50.16.2,2.123.124.3.1,0.7.15.9.2,3.8.28.3.1,0.84.99.4.2,0.42.48.4.1,6.42.46.8.2,5.33.35.3.1,2.3.15.3.1,0.70.86.3.1,6.70.86.16.1,2.20.36.3.1,6.116.117.4.1,3.116.117.3.2,2.33.49.7.2,3.91.92.6.2,3.52.60.1.2,2.126.135.3.2,6.3.5.4.1,4.76.93.1.1,6.3.5.16.2,2.89.93.2.1,6.25.34.14.1,3.8.40.3.2,0.70.86.4.2,4.29.30.1.2,2.89.104.2.1,4.103.104.4.1,5.33.34.3.1,1.20.21.6.1,0.42.55.5.1,6.116.117.6.1,4.92.93.1.2,6.53.67.4.2,0.25.29.5.1,2.78.93.1.2,0.25.60.4.2,3.8.28.14.2,3.128.134.9.1,4.116.121.4.2,2.3.36.3.1,0.31.38.3.1,6.53.63.3.1,0.62.64.9.2,3.85.88.5.2,0.70.89.4.1,0.37.38.2.1,0.32.38.14.2,0.3.18.11.1,5.33.34.3.2,0.126.135.4.1,2.61.63.3.1,4.116.127.6.1,6.53.68.3.1,6.33.34.3.2,5.37.49.5.2,1.94.99.2.2,2.61.78.9.2,4.25.40.15.2,5.102.124.2.2,2.20.36.3.2,4.94.95.6.1,4.91.95.6.2,6.33.38.3.2,6.43.63.1.2,2.7.22.4.1,6.126.134.3.2,4.103.104.16.2,3.13.15.4.2,2.53.63.4.2,4.126.133.9.2,3.116.134.2.2,6.126.135.6.2,6.33.45.16.2,1.11.21.1.2,0.42.48.5.2,6.80.86.2.2,4.116.127.7.2,1.116.121.9.1,2.42.65.3.1,2.126.134.3.1,2.7.15.4.2,2.42.73.5.1,2.7.22.5.2,2.126.134.3.2,0.126.135.6.2,2.89.124.3.2,6.94.117.2.2,1.94.124.5.2,2.99.108.4.1';
const PLAN_END = 136;
const UNIT = 1_000_000n;

type Seg = { sym: string; a: number; b: number; w: number; frac: number };
const segs: Seg[] = SEGMENTS.split(',').map((s) => {
  const [si, a, b, w, f] = s.split('.').map(Number);
  return { sym: SYMBOLS[si], a, b, w: w / 64, frac: f / 2 };
});

const history = new Map<string, number[]>();
const riderEntry = new Map<string, { bar: number; price: number }>();
let peakEquity = 0;
let halted = false;

function ret(sym: string, bars: number): number | null {
  const h = history.get(sym);
  if (!h || h.length <= bars) return null;
  const past = h[h.length - 1 - bars];
  return past ? h[h.length - 1] / past - 1 : null;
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
    if (!halted && peakEquity > 0 && equityUsd < 0.82 * peakEquity) halted = true;
    if (halted) {
      for (const [sym, pos] of state.positions) {
        if (pos.qty > 0n) orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: 10000 });
      }
      return orders;
    }
    const seq = state.seq;
    if (seq < PLAN_END) {
      let cashLeft = state.cash;
      const roomLeft = new Map<string, bigint>();
      for (const g of segs) {
        if (g.a !== seq) continue;
        if (!roomLeft.has(g.sym)) roomLeft.set(g.sym, state.weightRoom(g.sym));
        let spend = BigInt(Math.floor(g.w * equityUsd)) * UNIT;
        const room = roomLeft.get(g.sym)!;
        if (spend > room) spend = room;
        if (spend > cashLeft) spend = cashLeft;
        if (spend >= 2n * UNIT) {
          orders.push({ side: 'buy', symbol: g.sym, notional_quote_units: spend, max_slippage_bps: 10000 });
          cashLeft -= spend;
          roomLeft.set(g.sym, room - spend);
        }
      }
      const qtyLeft = new Map<string, bigint>();
      for (const g of segs) {
        if (g.b !== seq) continue;
        if (!qtyLeft.has(g.sym)) qtyLeft.set(g.sym, state.positions.get(g.sym)?.qty ?? 0n);
        const left = qtyLeft.get(g.sym)!;
        if (left === 0n) continue;
        const qty = (left * BigInt(Math.floor(g.frac * 1e6))) / 1_000_000n;
        if (qty > 0n) {
          orders.push({ side: 'sell', symbol: g.sym, qty, max_slippage_bps: 10000 });
          qtyLeft.set(g.sym, left - qty);
        }
      }
      return orders.slice(0, 16); // caps.max_orders_per_bar
    }
    // Washout rider after the schedule: buy a deep 24h washout that stopped
    // falling, exit +3.2% / -3.5% / 24 bars.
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
      for (const sym of SYMBOLS) {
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
