# Annealed Schedule Washout Rider v2

Deterministic hourly Solana trading bot for the make.fun bars-replay
competition. A fine-quantized target-weight schedule (1/64 of equity per
symbol per bar), derived by simulated annealing against the exact fill
model (fee, slippage, pool-depth impact, 25% per-symbol weight cap),
guarded by a causal momentum gate, a washout mean-reversion rider for
bars past the schedule, and an 18% drawdown governor that flattens
everything. No clock, randomness, network, or environment reads: two
runs produce byte-identical action logs.

[![make.fun · u-anhtan7d123-hourly-solana-trading-c7512e04](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/hioraeriska/sol-hourly-anneal-rider/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/hioraeriska/sol-hourly-anneal-rider/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)

Competition: https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04
