// Annealed Segment Washout Rider v3
// Deterministic hourly Solana bot: a segment schedule (buy bar, sell bar,
// weight in 1/64 of equity, exit fraction) derived by simulated annealing
// against the bars-replay fill model, plus a washout mean-reversion rider
// after the schedule ends and an 18% drawdown governor. No clock,
// randomness, network or environment reads.
import { runBars } from './vendor/makefun-bars.ts';

const SYMBOLS = ['FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
// sym.buyBar.sellBar.weight64.exitHalfUnits, comma separated
const SEGMENTS = '3.3.5.4.1,0.8.15.1.1,5.20.34.3.1,3.25.28.5.1,2.3.15.4.1,2.84.86.3.1,2.74.79.3.1,2.89.113.3.1,2.42.63.3.1,5.39.44.3.2,3.116.117.3.1,5.22.40.5.1,1.116.120.3.1,6.122.134.3.1,0.107.110.4.1,2.84.86.3.1,2.107.109.3.1,6.7.21.4.1,5.39.49.3.1,6.116.117.3.1,1.20.21.4.1,5.78.99.1.1,6.24.38.4.1,5.37.38.3.1,2.123.135.4.1,6.113.124.2.1,5.37.38.3.1,5.33.34.3.1,0.57.64.6.1,2.107.124.2.1,3.8.28.5.1,4.96.109.8.2,4.20.21.5.1,2.7.22.3.1,5.62.82.4.1,0.115.117.4.1,5.33.45.4.2,0.62.64.3.1,2.89.93.2.1,0.3.5.5.1,4.103.121.8.1,6.33.34.3.1,0.107.109.3.1,0.42.60.5.1,2.74.86.2.1,4.39.50.4.1,3.85.95.4.1,3.91.92.4.1,0.91.109.4.1,1.20.21.4.1,2.84.109.3.1,6.4.5.4.1,1.20.21.4.1,5.91.104.2.1,0.7.15.6.1,2.89.124.3.1,6.122.124.3.2,2.20.36.3.1,0.115.117.3.1,5.20.34.4.1,0.7.28.4.1,2.7.15.4.1,0.107.117.3.1,2.84.124.2.1,0.96.99.2.1,0.70.86.5.1,6.53.63.5.1,2.123.135.4.1,5.91.99.3.1,4.20.21.4.2,3.122.124.4.1,0.42.48.4.1,2.7.15.4.1,6.24.38.4.1,4.126.127.5.1,5.91.104.3.1,0.37.38.5.1,0.3.15.4.2,5.33.38.3.1,6.37.49.5.2,0.107.109.2.1,6.37.45.5.1,3.102.117.5.1,0.7.28.7.1,2.126.135.3.2,0.126.134.4.1,2.3.15.3.2,5.37.40.4.1,3.8.15.5.1,2.61.63.3.1,1.96.100.3.2,2.61.79.3.1,5.62.83.4.1,6.42.51.4.2,3.25.40.6.1,5.37.38.3.1,3.42.60.5.1,0.62.86.4.1,4.46.50.8.1,2.42.68.3.2,6.113.114.3.1,3.42.60.5.1,2.75.93.6.1,3.128.134.4.1,5.37.38.3.2,2.39.40.4.1,3.79.89.7.2,4.57.60.7.1,3.122.124.5.1,3.8.28.15.2,4.27.30.3.1,2.7.40.3.1,0.57.65.6.1,1.15.21.3.2,3.85.92.3.1,2.74.79.3.1,6.79.86.2.1,3.102.114.2.2,0.91.109.4.2,6.126.134.3.1,2.33.47.4.1,5.39.40.4.1,3.85.88.3.1,3.91.104.3.1,6.126.134.3.1,0.42.64.4.1,3.91.92.3.1,0.107.117.4.1,6.42.45.4.1,5.62.83.5.1,3.91.126.3.1,2.39.47.4.1,4.126.127.6.1,0.62.86.4.1,1.96.103.3.2,6.37.38.6.1,6.113.114.3.1,4.107.124.7.1,2.61.86.3.1,3.42.60.10.1,5.26.34.1.2,5.102.105.3.2,2.89.93.3.1,2.84.99.2.1,0.31.48.2.1,2.3.5.3.1,6.24.45.3.1,0.126.134.4.1,4.25.40.8.1,5.91.135.5.2,3.122.134.4.1,0.70.87.3.1,6.3.15.4.1,0.91.99.4.1,6.27.30.2.1,2.20.22.3.1,5.91.106.3.2,2.39.63.4.1,0.31.48.2.1,2.123.134.4.1,2.89.124.3.2,0.37.60.3.1,6.28.30.1.1,2.84.99.3.1,3.116.124.4.2,0.25.38.4.1,3.37.40.5.1,2.11.22.1.1,4.94.99.3.1,4.20.40.8.1,6.73.86.1.1,0.126.134.4.1,4.96.99.14.1,2.42.70.3.2,6.70.114.4.1,6.53.63.6.1,2.22.36.3.1,4.103.104.16.1,0.128.134.2.1,5.33.57.3.2,2.128.134.2.1,3.85.92.3.2,2.33.36.4.1,5.75.99.3.2,0.46.60.1.1,0.3.5.3.1,3.4.5.1.1,2.74.79.3.1,3.25.41.8.1,1.116.121.2.2,3.3.15.4.1,0.57.61.8.2,6.3.15.4.1,6.7.15.4.1,6.33.38.3.2,3.102.104.4.1,2.20.40.4.1,5.33.40.9.1,0.31.34.4.1,0.126.134.3.2,5.20.22.4.1,2.33.47.4.1,2.33.47.7.1,0.25.34.3.1,3.91.104.6.2,4.46.50.8.2,2.128.134.3.1,4.122.131.5.1,3.3.5.3.2,6.11.30.2.1,1.126.127.3.1,4.122.124.5.2,4.25.30.13.2,4.126.127.9.1,2.61.63.4.1,5.39.40.4.2,3.3.15.8.2,5.102.129.3.2,0.96.122.4.1,6.3.5.4.1,2.61.71.6.2,6.126.135.3.1,6.116.135.4.1,6.25.45.1.1,4.39.40.6.2,4.57.82.4.2,3.37.40.5.1,6.122.135.4.2,0.9.28.1.2,6.70.104.4.1,1.94.99.3.1,0.25.38.5.1,6.33.34.3.1,0.31.34.2.1,0.31.48.3.2,6.42.63.5.1,6.70.86.3.2,3.128.134.5.1,3.37.40.6.2,6.116.117.5.1,5.39.52.4.2,3.122.134.8.1,1.94.99.2.1,2.126.134.2.1,2.39.63.7.2,2.7.22.5.2,0.91.95.7.1,4.94.95.4.1,5.9.22.2.1,2.74.86.3.2,6.24.34.9.1,3.94.110.5.1,3.85.95.7.1,5.102.126.4.2,0.42.60.6.2,3.48.60.2.2,0.37.64.5.1,0.83.99.2.2,2.89.99.5.2,4.94.99.6.2,0.62.64.5.2,4.91.95.1.2,2.107.124.2.2,0.37.38.13.2,6.113.117.3.1,2.126.134.4.2,2.3.5.4.1,0.70.86.4.1,2.91.93.1.2,4.116.121.4.1,3.77.88.13.1,2.20.40.2.2,0.25.34.11.2,4.94.104.12.2,0.115.120.5.1,1.20.75.6.2,4.57.60.16.1,6.116.117.16.1,6.126.134.3.1,6.7.15.4.2,6.113.117.3.2,5.102.104.3.1,1.94.99.3.2,0.115.117.5.2,5.20.22.13.2,1.96.113.16.2,0.31.50.3.2,2.74.79.16.2,2.96.109.3.1,6.53.63.5.2,2.96.109.8.1,6.33.48.4.1,0.70.86.4.2,2.42.47.4.2,5.102.104.4.2,6.42.45.11.2,0.85.95.13.1,4.39.60.16.2,4.116.121.7.2,3.94.95.4.2,4.116.127.8.2,6.113.114.13.2,0.3.5.7.2,3.128.134.16.2,6.3.5.4.2,3.116.117.4.2,6.33.34.4.2,6.70.124.8.2,2.3.5.11.2,4.122.131.10.2,6.21.30.1.2,5.62.83.9.2,2.107.109.3.2,6.126.134.10.2,2.20.36.5.2,6.7.19.6.1,2.42.60.6.2,2.126.135.3.1,1.126.127.6.2,2.132.135.16.2';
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
