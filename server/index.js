import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());

const YAHOO_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const CACHE_MS = 20_000;
const cache = new Map(); // "ySymbol|range" -> { at, data }

/** "RELIANCE:NSE" -> "RELIANCE.NS", "RELIANCE:BSE" -> "RELIANCE.BO" */
function toYahooSymbol(key) {
  const [sym, exRaw] = String(key).split(':');
  const exchange = (exRaw || 'NSE').toUpperCase();
  const suffix = exchange === 'BSE' ? '.BO' : '.NS';
  return sym.toUpperCase() + suffix;
}

function rangeForOutputsize(n) {
  if (n <= 5) return '5d';
  if (n <= 22) return '1mo';
  if (n <= 65) return '3mo';
  if (n <= 130) return '6mo';
  if (n <= 260) return '1y';
  return '2y';
}

async function fetchChart(ySymbol, range) {
  const cacheKey = ySymbol + '|' + range;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  let lastErr = new Error('FETCH_FAILED');
  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(ySymbol)}?range=${range}&interval=1d`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
      if (!res.ok) { lastErr = new Error('UPSTREAM_HTTP_' + res.status); continue; }
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result) { lastErr = new Error(json?.chart?.error?.description || 'NO_DATA'); continue; }
      cache.set(cacheKey, { at: Date.now(), data: result });
      return result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

/** Shape a Yahoo chart result into a Twelve-Data-style /quote object. */
function toQuote(result, key) {
  const m = result.meta || {};
  const previousClose = m.chartPreviousClose ?? m.previousClose ?? null;
  const close = m.regularMarketPrice ?? null;
  const percentChange =
    m.regularMarketChangePercent ??
    (previousClose != null && close != null ? ((close - previousClose) / previousClose) * 100 : null);

  return {
    symbol: key.split(':')[0],
    name: m.longName || m.shortName || m.symbol || key,
    exchange: m.fullExchangeName || m.exchangeName || null,
    currency: m.currency || null,
    close: close != null ? String(close) : null,
    previous_close: previousClose != null ? String(previousClose) : null,
    percent_change: percentChange != null ? String(percentChange) : null,
    high: m.regularMarketDayHigh != null ? String(m.regularMarketDayHigh) : null,
    low: m.regularMarketDayLow != null ? String(m.regularMarketDayLow) : null,
    volume: m.regularMarketVolume != null ? String(m.regularMarketVolume) : null,
    fifty_two_week: {
      high: m.fiftyTwoWeekHigh != null ? String(m.fiftyTwoWeekHigh) : null,
      low: m.fiftyTwoWeekLow != null ? String(m.fiftyTwoWeekLow) : null,
    },
  };
}

/** Shape a Yahoo chart result into a Twelve-Data-style /time_series values array (newest first). */
function toSeriesValues(result, outputsize) {
  const timestamps = result.timestamp || [];
  const q = (result.indicators && result.indicators.quote && result.indicators.quote[0]) || {};
  const rows = timestamps
    .map((t, i) => ({
      datetime: new Date(t * 1000).toISOString().slice(0, 10),
      close: q.close ? q.close[i] : null,
      high: q.high ? q.high[i] : null,
      low: q.low ? q.low[i] : null,
      volume: q.volume ? q.volume[i] : null,
    }))
    .filter((r) => r.close != null);

  return rows
    .slice(-outputsize)
    .reverse()
    .map((r) => ({
      datetime: r.datetime,
      close: String(r.close),
      high: String(r.high ?? r.close),
      low: String(r.low ?? r.close),
      volume: String(r.volume ?? 0),
    }));
}

function parseSymbolKeys(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'street-signal-data-service',
    description: 'Twelve-Data-shaped quote/time_series endpoints backed by live Yahoo Finance data. No API key needed.',
    endpoints: ['/quote?symbol=RELIANCE:NSE,TCS:NSE', '/time_series?symbol=RELIANCE:NSE&interval=1day&outputsize=60'],
  });
});

app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/quote', async (req, res) => {
  const keys = parseSymbolKeys(req.query.symbol);
  if (!keys.length) return res.status(400).json({ status: 'error', message: 'symbol is required' });

  const out = {};
  const errors = {};
  await Promise.all(
    keys.map(async (key) => {
      try {
        const result = await fetchChart(toYahooSymbol(key), '5d');
        out[key] = toQuote(result, key);
      } catch (e) {
        errors[key] = String((e && e.message) || e);
      }
    })
  );

  if (keys.length === 1) {
    const only = keys[0];
    if (out[only]) return res.json(out[only]);
    return res.status(502).json({ status: 'error', message: errors[only] || 'FETCH_FAILED' });
  }
  for (const k of keys) if (!out[k]) out[k] = { status: 'error', message: errors[k] || 'FETCH_FAILED' };
  res.json(out);
});

app.get('/time_series', async (req, res) => {
  const keys = parseSymbolKeys(req.query.symbol);
  if (!keys.length) return res.status(400).json({ status: 'error', message: 'symbol is required' });
  const outputsize = Math.max(1, Math.min(500, parseInt(req.query.outputsize, 10) || 60));
  const range = rangeForOutputsize(outputsize);

  const out = {};
  const errors = {};
  await Promise.all(
    keys.map(async (key) => {
      try {
        const result = await fetchChart(toYahooSymbol(key), range);
        out[key] = { meta: { symbol: key.split(':')[0] }, values: toSeriesValues(result, outputsize), status: 'ok' };
      } catch (e) {
        errors[key] = String((e && e.message) || e);
      }
    })
  );

  if (keys.length === 1) {
    const only = keys[0];
    if (out[only]) return res.json(out[only]);
    return res.status(502).json({ status: 'error', message: errors[only] || 'FETCH_FAILED' });
  }
  for (const k of keys) if (!out[k]) out[k] = { status: 'error', message: errors[k] || 'FETCH_FAILED' };
  res.json(out);
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`street-signal-data-service listening on :${PORT}`));
