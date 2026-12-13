# Street Signal

A personal watchlist and momentum-screener app for Indian stock market (NSE/BSE) tickers, built as a [Claude Artifact](https://claude.ai) — installable straight from Claude as a native Mac (or Windows/Linux) desktop app, no build step required.

## What it does

- **Watchlist** — add NSE/BSE symbols and see live price, day change %, day range, volume, 52-week range and a sparkline for each.
- **Momentum screener** — scans a universe of stocks (defaults to the Nifty 50) and ranks them by a transparent, rules-based momentum score: volume surge vs. 20-day average, RSI(14), moving-average trend, and new 20-day highs. This is a **heuristic technical signal, not a prediction** — every number behind the score is shown in the results table.
- Runs entirely client-side. Your API key and watchlist are stored only in `localStorage` on your own device — nothing is sent anywhere except directly to the data provider.

## Data source

Quotes and daily price history come from [Twelve Data](https://twelvedata.com/), which has NSE/BSE coverage on its free tier. You bring your own free API key (Settings tab) — it's never transmitted to anyone but Twelve Data.

The free tier is rate-limited (8 credits/minute by default); the app batches and paces its own requests to stay under whatever limit you set in Settings, so a full Nifty 50 scan can take a few minutes. That's expected.

## Installing it as a Mac app

This repo's `index.html` is published as a Claude Artifact. Open the artifact link in Claude and use **Install as app** (or the in-app "Install Mac app" button) to get it as a standalone desktop app with its own icon and window.

Live data fetches (`fetch()` to the Twelve Data API) only work once installed as a desktop app or opened in a regular browser tab — Claude's in-chat preview sandboxes outbound network requests, so you'll see a prompt to install if you try to refresh data there.

## Disclaimer

This is an educational tool. The momentum screener is a simple heuristic over recent price and volume action — it does not predict future returns and is not investment advice. Always do your own research (and consider consulting a SEBI-registered advisor) before trading.

## Tech

Single-file HTML/CSS/JS, no build step, no external JS dependencies. Fonts load from Google Fonts. See `index.html`.
