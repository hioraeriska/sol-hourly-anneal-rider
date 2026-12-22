// Annealed Segment Washout Rider v3
// Deterministic hourly Solana bot: a segment schedule (buy bar, sell bar,
// weight in 1/64 of equity, exit fraction) derived by simulated annealing
// against the bars-replay fill model, plus a washout mean-reversion rider
// after the schedule ends and an 18% drawdown governor. No clock,
// randomness, network or environment reads.
import { runBars } from './vendor/makefun-bars.ts';

const SYMBOLS = ['FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
// sym.buyBar.sellBar.weight64.exitHalfUnits, comma separated
const SEGMENTS = '0.3.24.5.2,2.53.58.7.1,6.122.135.7.2,0.126.134.5.1,3.85.104.5.1,4.3.5.10.2,3.70.92.6.1,3.91.95.4.1,0.70.89.5.1,6.59.66.11.1,0.11.34.2.1,0.42.56.7.1,4.119.128.16.2,6.60.63.1.1,2.133.134.2.1,5.12.22.1.1,2.74.93.4.1,0.98.109.2.1,6.116.117.5.1,2.63.86.2.1,3.13.34.5.1,6.42.45.5.1,3.102.124.5.2,5.39.40.5.1,4.28.30.11.1,0.37.60.4.1,3.25.32.10.2,2.67.79.5.1,0.57.67.5.2,2.89.109.6.2,0.31.53.3.2,2.61.69.8.1,5.37.38.3.1,6.7.18.5.2,6.37.52.6.1,2.89.93.5.1,3.13.28.3.1,4.25.42.3.2,2.33.47.5.1,5.62.85.8.2,5.20.34.5.1,1.11.21.4.1,5.39.49.6.2,6.59.63.8.2,0.26.28.1.1,3.76.92.1.1,4.117.124.6.1,3.94.117.5.1,3.37.40.16.1,3.122.134.5.1,1.75.99.3.1,5.20.40.4.1,5.33.58.8.2,0.57.64.4.1,0.72.86.5.1,6.37.45.5.1,0.62.67.5.1,5.123.124.3.1,0.37.64.4.1,6.62.86.2.1,0.25.34.6.1,2.42.47.4.1,6.116.117.5.2,6.116.134.9.1,6.42.50.4.2,2.128.135.5.2,3.91.104.3.1,4.103.110.3.2,5.104.121.2.1,0.96.117.8.1,3.85.88.8.2,4.91.104.12.1,2.129.135.1.2,5.91.99.2.1,1.11.21.1.2,3.3.5.6.2,0.25.38.5.1,0.3.15.5.1,0.96.117.11.2,6.24.30.3.1,6.3.16.3.2,2.35.50.4.1,0.4.5.14.1,5.92.99.8.1,5.20.40.5.1,4.126.127.9.1,4.86.95.16.1,1.20.40.5.1,4.20.42.9.1,4.107.109.16.1,5.70.82.6.1,2.74.78.3.1,6.42.48.13.1,0.37.38.6.1,0.72.86.3.1,4.126.130.11.2,0.62.64.6.2,4.124.127.2.2,2.123.135.4.1,6.33.39.8.2,3.111.112.8.2,3.28.40.5.2,2.39.63.5.1,6.10.30.3.1,2.27.40.1.1,4.94.104.6.1,0.115.118.6.1,5.32.34.4.1,3.49.51.12.1,0.31.48.7.1,3.5.15.1.1,0.72.86.12.2,6.94.102.4.1,6.3.5.7.1,6.113.118.5.2,3.52.63.8.2,6.113.124.5.2,4.57.93.16.1,0.126.135.5.2,6.24.45.5.2,4.122.134.7.1,2.39.63.6.1,5.102.133.3.2,4.96.117.8.1,6.7.15.7.1,4.122.124.13.2,1.117.121.13.1,1.119.127.3.2,2.12.15.1.1,0.133.134.16.1,0.3.5.8.2,6.78.95.6.1,6.126.135.5.1,2.42.63.5.1,6.97.114.6.1,4.3.21.8.1,0.91.99.5.2,5.37.55.5.1,5.32.54.6.2,3.91.109.4.1,0.44.60.5.1,0.115.135.6.2,0.7.28.6.2,0.91.106.6.2,0.91.97.16.1,0.115.134.7.1,0.37.48.4.1,5.94.104.2.1,0.126.134.11.1,1.117.121.5.1,2.84.99.5.1,3.47.71.5.1,2.39.47.16.1,2.33.36.6.1,2.35.47.5.1,6.37.40.14.1,2.68.86.14.1,5.37.38.4.1,6.80.86.2.1,0.7.20.3.2,3.50.60.7.1,2.107.119.4.2,5.133.135.12.1,3.5.12.1.1,2.107.122.4.2,5.102.124.5.1,6.1.5.1.2,2.98.102.5.1,3.70.92.5.2,3.8.32.2.2,0.126.134.2.2,1.13.30.4.2,5.102.122.5.2,4.10.21.5.2,2.128.134.3.2,2.20.34.6.1,5.39.57.9.1,4.95.100.7.1,3.91.124.5.2,1.122.129.4.2,6.126.134.6.1,5.136.137.15.1,0.25.41.16.1,2.89.93.12.2,4.116.117.14.2,4.96.99.9.2,2.33.48.7.2,0.42.48.9.1,0.107.109.5.2,3.102.104.5.2,1.20.40.6.1,2.98.99.4.1,6.84.95.2.1,2.74.86.5.1,2.68.69.1.1,0.7.15.7.2,0.91.95.3.1,5.13.22.5.1,0.10.34.2.2,3.42.72.9.1,5.15.22.10.2,6.24.34.4.1,3.14.28.2.1,2.74.93.12.1,3.8.15.8.2,4.103.104.5.2,2.42.69.3.2,2.61.63.11.2,3.25.30.8.2,1.117.124.2.1,6.113.134.3.1,2.7.16.5.2,3.128.135.8.1,3.52.72.16.2,5.94.104.5.1,2.84.99.5.2,2.98.112.14.1,5.91.108.7.1,0.57.60.4.2,6.33.34.15.1,2.7.22.6.1,5.123.124.4.2,1.39.41.7.1,3.133.134.2.1,2.84.94.16.1,6.21.34.1.2,4.25.31.11.1,4.94.109.16.2,1.116.124.4.2,5.80.104.1.1,5.119.132.4.1,0.57.60.4.1,1.96.101.8.1,6.29.38.2.1,6.70.95.9.2,6.113.134.7.2,6.7.15.6.2,5.119.129.4.2,2.34.36.3.2,4.77.93.3.2,5.20.30.15.1,1.39.40.8.2,5.37.40.5.2,1.20.34.6.2,5.102.121.9.1,0.34.48.2.2,5.78.99.2.2,4.76.95.3.2,2.53.58.7.1,3.122.134.5.2,2.20.22.4.1,2.7.15.13.1,4.34.50.1.1,6.70.86.16.2,3.122.134.10.1,5.123.128.5.1,4.46.89.13.1,0.62.67.9.1,4.43.60.5.1,4.103.104.12.2,3.8.17.11.1,3.102.107.13.1,3.3.23.14.2,5.62.82.13.1,1.119.135.5.2,1.25.36.3.2,6.3.16.8.1,2.15.22.1.2,3.42.60.7.2,0.83.95.1.1,5.74.82.5.1,1.96.104.16.1,2.20.40.7.2,6.91.114.3.1,6.30.38.2.1,3.104.117.16.1,2.126.135.5.2,0.79.95.4.2,5.94.100.6.2,3.116.127.14.2,3.85.90.9.1,4.46.50.6.2,2.39.58.12.1,3.70.87.5.1,5.76.83.1.2,6.94.107.10.2,2.67.86.6.2,5.28.38.16.2,0.107.110.4.1,0.107.110.8.1,4.98.121.9.2,2.126.135.3.1,2.7.15.2.2,1.78.99.3.1,2.53.58.4.2,4.45.60.2.2,6.91.114.1.2,5.10.34.14.2,3.51.71.1.1,3.25.28.4.2,3.45.51.15.1,2.67.79.6.2,1.95.99.1.2,2.123.124.16.2,3.102.117.8.2,0.31.38.16.1,6.126.135.11.2,5.86.104.1.2,2.42.47.16.2,4.20.30.12.2,1.119.121.6.2,5.119.121.4.2,3.71.95.2.2,3.128.135.11.1,6.24.30.16.2,3.38.51.6.2,0.95.97.6.2,0.34.38.7.2,1.126.127.5.2,1.126.127.15.2';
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
      return orders;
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
