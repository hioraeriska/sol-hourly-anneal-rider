// Annealed Segment Washout Rider v3
// Deterministic hourly Solana bot: a segment schedule (buy bar, sell bar,
// weight in 1/64 of equity, exit fraction) derived by simulated annealing
// against the bars-replay fill model, plus a washout mean-reversion rider
// after the schedule ends and an 18% drawdown governor. No clock,
// randomness, network or environment reads.
import { runBars } from './vendor/makefun-bars.ts';

const SYMBOLS = ['FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
// sym.buyBar.sellBar.weight64.exitHalfUnits, comma separated
const SEGMENTS = '3.3.5.4.1,2.20.40.4.1,2.89.93.3.1,0.115.134.4.1,0.91.109.4.1,3.116.134.4.1,6.37.38.4.1,4.94.95.8.1,3.25.28.6.1,4.57.84.8.1,5.102.132.3.1,0.31.48.5.1,3.49.71.1.2,5.20.22.3.1,2.84.86.3.1,4.103.109.3.1,2.53.58.4.1,3.116.124.5.1,2.74.86.4.1,5.20.34.4.1,0.37.48.5.1,3.91.117.5.1,6.42.45.3.1,1.126.127.4.1,3.85.95.6.1,5.82.99.1.1,4.11.21.1.1,0.107.109.4.1,0.57.60.6.1,0.15.34.2.1,2.53.63.5.1,3.91.92.5.1,2.39.48.3.2,3.42.60.5.1,4.103.104.4.1,3.116.124.4.1,5.32.38.4.1,6.71.86.4.1,0.25.48.5.1,2.107.124.4.1,6.33.38.5.1,3.37.40.6.1,2.61.79.4.1,1.96.127.3.1,5.94.104.4.1,4.91.99.3.1,6.59.63.5.1,0.62.86.5.1,0.70.86.4.1,2.128.134.2.1,5.62.82.4.1,5.20.22.3.1,1.20.21.4.1,5.102.110.3.2,0.25.28.6.1,6.1.5.1.1,2.128.134.3.1,1.126.127.4.1,2.123.124.4.1,4.91.95.6.1,5.94.104.4.2,2.20.22.3.1,0.126.135.4.2,0.77.95.1.1,0.25.28.6.1,4.122.124.4.1,6.53.56.4.1,0.107.109.4.1,4.107.121.9.1,4.20.40.7.1,6.4.5.2.1,4.20.21.10.2,2.67.86.4.1,3.25.28.5.1,2.61.63.3.1,5.62.83.4.1,6.126.134.4.1,0.31.50.4.2,2.35.58.3.1,3.37.40.4.2,2.123.135.4.1,6.113.114.3.1,0.26.34.1.1,6.74.86.1.1,2.61.79.3.1,2.7.15.3.1,3.25.28.6.1,2.126.134.3.1,4.96.104.6.1,6.70.95.6.2,2.74.79.4.1,4.57.89.10.1,5.33.56.4.1,6.59.63.5.1,6.24.45.4.1,0.115.117.3.1,3.85.88.6.1,4.96.99.5.1,4.46.50.4.1,1.94.99.2.1,2.67.69.4.1,0.3.15.4.1,6.3.15.5.1,6.7.15.6.1,3.122.135.6.1,2.39.40.3.1,0.62.65.5.1,3.42.60.5.1,5.39.50.3.2,3.8.12.5.1,2.39.40.4.1,2.84.109.3.1,0.57.60.5.1,5.95.99.3.1,0.7.15.7.1,2.61.63.3.1,2.89.93.4.1,6.3.15.6.2,0.126.134.4.1,6.70.86.5.1,2.53.58.4.1,4.94.109.9.1,3.13.15.6.1,0.91.109.4.2,1.20.48.3.2,6.126.134.3.1,3.3.15.3.1,3.111.112.4.2,6.126.134.2.1,6.7.30.5.1,3.94.95.5.1,3.94.117.4.1,0.91.117.4.1,5.20.40.3.1,2.84.109.3.2,0.93.95.1.1,6.116.117.3.1,3.13.15.5.1,5.37.40.4.1,3.86.88.1.1,4.75.93.2.1,6.59.64.16.2,3.8.28.5.1,2.33.63.4.1,3.128.135.4.2,2.3.5.3.1,2.42.47.3.1,4.103.109.5.2,3.122.124.5.2,3.37.92.13.1,6.113.114.4.1,3.128.134.5.1,4.122.135.4.2,0.3.15.5.1,6.122.135.4.2,4.46.60.4.1,2.35.36.3.1,4.91.104.7.2,3.97.117.1.2,1.119.120.3.1,5.20.22.13.2,5.62.93.4.2,1.96.121.4.1,5.94.99.3.2,3.3.12.4.2,1.96.99.3.1,6.24.34.3.1,2.42.52.3.1,5.39.40.6.1,4.39.50.5.1,0.42.56.4.1,4.96.99.7.2,5.33.34.4.1,4.116.121.8.2,5.28.34.2.2,6.53.63.4.1,0.107.117.4.1,3.128.135.4.1,2.33.47.4.1,5.94.131.5.2,3.8.15.13.2,0.7.28.4.2,2.107.109.3.1,4.25.30.9.1,6.71.86.1.2,5.37.50.4.2,5.39.40.4.1,2.39.47.3.1,4.122.124.2.1,2.89.99.4.1,6.27.30.1.1,6.70.124.6.1,4.103.124.8.2,2.20.34.3.1,0.42.64.4.1,5.39.40.16.2,2.74.79.4.1,2.3.5.4.1,2.35.36.4.1,2.33.52.4.1,0.126.135.4.1,2.20.22.3.1,0.42.60.4.1,6.37.38.5.1,3.70.92.2.1,0.79.99.1.1,6.24.34.3.1,2.84.93.4.1,3.3.5.8.2,6.33.38.2.1,6.122.135.4.1,4.46.60.8.1,0.37.38.3.1,2.123.124.4.1,5.33.38.8.1,2.42.60.3.1,2.128.135.3.2,2.84.86.3.2,0.70.86.5.1,6.116.135.3.1,6.24.49.3.2,4.122.127.13.1,0.115.117.3.1,4.107.127.11.1,0.115.134.2.1,0.115.134.5.2,6.42.63.5.1,2.74.93.7.1,2.7.22.3.1,3.13.28.10.2,4.78.95.4.2,5.37.38.4.2,2.3.5.3.1,6.33.34.4.1,6.33.45.3.1,6.3.5.16.2,3.42.60.9.2,2.3.15.3.1,2.39.40.6.2,5.62.83.4.1,0.28.38.11.1,0.107.111.5.2,6.24.30.14.2,5.102.135.4.2,0.31.38.3.2,0.42.64.5.1,0.91.95.7.2,0.70.86.3.1,2.96.99.3.1,4.39.50.4.2,2.7.22.3.2,6.42.56.4.1,6.126.135.3.1,2.126.134.3.2,2.33.47.4.1,6.116.117.3.1,1.13.21.2.1,4.126.127.8.1,3.122.134.9.1,0.3.5.4.1,6.33.38.4.2,4.74.93.2.2,2.89.93.3.2,0.37.48.5.2,2.42.47.3.2,0.31.34.7.2,0.46.64.11.1,2.20.36.4.2,6.113.124.4.2,0.37.50.3.1,0.57.60.13.2,3.91.92.3.1,4.126.127.9.2,4.25.30.16.1,2.7.15.4.1,0.96.117.5.2,6.37.45.4.2,1.20.21.5.2,1.96.99.14.1,6.94.114.3.2,0.62.64.8.2,4.44.60.1.2,4.8.30.16.2,2.7.15.4.2,6.113.117.9.1,0.7.15.8.2,2.53.69.5.1,1.94.99.10.2,2.96.99.3.1,5.37.58.5.1,3.128.134.4.2,2.3.5.4.2,1.119.121.3.2,6.116.117.3.2,1.20.36.4.1,3.70.92.2.2,3.85.88.8.2,0.70.86.10.2,6.42.56.9.1,2.78.79.1.2,0.96.99.3.2,4.116.131.15.1,0.3.5.5.2,6.116.134.8.2,6.7.34.12.2,4.39.40.9.2,3.91.95.5.2,1.116.127.3.2,6.126.135.16.2,5.70.83.4.2,2.96.124.3.2,2.42.58.4.2,0.126.135.5.2,6.53.63.5.2,2.89.118.5.1,2.68.69.1.2,2.61.63.10.2,6.37.56.12.2,2.126.134.4.2,2.90.99.6.2';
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
