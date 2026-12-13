# street-signal-data-service

A tiny proxy API that fetches real NSE/BSE quotes and daily price history live
from Yahoo Finance and reshapes them to match the response shape Street Signal
already expects from Twelve Data. No API key, no sign-up, no per-minute credit
limit.

## Endpoints

- `GET /quote?symbol=RELIANCE:NSE,TCS:NSE` — current price, day range, volume,
  52-week range, previous close, for one or more `SYMBOL:EXCHANGE` keys
  (`EXCHANGE` is `NSE` or `BSE`, defaults to `NSE`).
- `GET /time_series?symbol=RELIANCE:NSE&interval=1day&outputsize=60` — daily
  OHLCV history, newest-first, for one or more symbols.
- `GET /health` — liveness check.

A single symbol returns the quote/series object directly; multiple
comma-separated symbols return an object keyed by `SYMBOL:EXCHANGE`.

## Running locally

```sh
npm install
npm start      # listens on PORT (default 8080)
```

## Deploying

Any Node 18+ host works. On Render: a Web Service with build command
`npm install` and start command `npm start`, root directory `server`.

## Notes

- Data comes from Yahoo Finance's public `v8/finance/chart` endpoint, which
  needs no auth. Results are cached in memory for 20 seconds per symbol/range
  to avoid hammering Yahoo on repeated requests.
- This is unofficial, best-effort access to Yahoo's data and may break if
  Yahoo changes its API. Treat it the same way as the rest of Street Signal:
  an educational tool, not a brokerage-grade feed.
