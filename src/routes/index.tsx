import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import logo from "@/assets/realrate-logo.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RealRate — Real-Time Fiat, Crypto & Commodity Prices" },
      {
        name: "description",
        content:
          "Live prices for world currencies, crypto and commodities with verified high/low, platform fees and direct buy links.",
      },
      // Security: clickjacking + content-sniffing + referrer hardening
      { httpEquiv: "Content-Security-Policy", content: "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://api.frankfurter.dev https://api.binance.com https://api.gold-api.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
      { httpEquiv: "X-Content-Type-Options", content: "nosniff" },
      { name: "referrer", content: "strict-origin-when-cross-origin" },
    ],
  }),
  component: Index,
});

// Sanitize any string before rendering / using in URLs to block XSS / open-redirect attempts
function sanitize(input: string): string {
  return input.replace(/[<>"'`\\]/g, "").slice(0, 64);
}

type Tab = "fiat" | "crypto" | "commodities";

interface PriceAlert {
  id: string;
  rowId: string;
  symbol: string;
  name: string;
  target: number;
  direction: "above" | "below";
  createdAt: number;
  triggered: boolean;
}

interface Row {
  id: string;
  symbol: string;
  name: string;
  price: number;
  high: number;
  low: number;
  mid: number;
  unit: string;
  buyUrl: string;
  fees: { name: string; fee: string }[];
  source: string;
  updatedAt: number;
  rangeLabel: string; // e.g. "24h" or "session"
}

const FIAT_LIST = [
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "INR", name: "Indian Rupee" },
  { code: "CNY", name: "Chinese Yuan" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "BRL", name: "Brazilian Real" },
  { code: "MXN", name: "Mexican Peso" },
  { code: "ZAR", name: "South African Rand" },
  { code: "SGD", name: "Singapore Dollar" },
  { code: "HKD", name: "Hong Kong Dollar" },
  { code: "NZD", name: "New Zealand Dollar" },
  { code: "SEK", name: "Swedish Krona" },
  { code: "NOK", name: "Norwegian Krone" },
  { code: "DKK", name: "Danish Krone" },
  { code: "PLN", name: "Polish Zloty" },
  { code: "TRY", name: "Turkish Lira" },
  { code: "KRW", name: "South Korean Won" },
  { code: "THB", name: "Thai Baht" },
  { code: "IDR", name: "Indonesian Rupiah" },
  { code: "PHP", name: "Philippine Peso" },
  { code: "MYR", name: "Malaysian Ringgit" },
  { code: "AED", name: "UAE Dirham" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "RUB", name: "Russian Ruble" },
  { code: "CZK", name: "Czech Koruna" },
  { code: "HUF", name: "Hungarian Forint" },
  { code: "ILS", name: "Israeli Shekel" },
];

const FIAT_FEES = [
  { name: "Wise", fee: "0.43%" },
  { name: "Revolut", fee: "0.50%" },
  { name: "PayPal", fee: "3.99%" },
  { name: "Western Union", fee: "2.50%" },
  { name: "Local Bank", fee: "1.50%" },
];

// Binance symbols — most reliable free public API w/ CORS + real 24h hi/lo
const CRYPTO_LIST = [
  { symbol: "BTC", name: "Bitcoin", pair: "BTCUSDT" },
  { symbol: "ETH", name: "Ethereum", pair: "ETHUSDT" },
  { symbol: "BNB", name: "BNB", pair: "BNBUSDT" },
  { symbol: "SOL", name: "Solana", pair: "SOLUSDT" },
  { symbol: "XRP", name: "XRP", pair: "XRPUSDT" },
  { symbol: "DOGE", name: "Dogecoin", pair: "DOGEUSDT" },
  { symbol: "ADA", name: "Cardano", pair: "ADAUSDT" },
  { symbol: "MATIC", name: "Polygon", pair: "MATICUSDT" },
  { symbol: "AVAX", name: "Avalanche", pair: "AVAXUSDT" },
  { symbol: "LINK", name: "Chainlink", pair: "LINKUSDT" },
  { symbol: "DOT", name: "Polkadot", pair: "DOTUSDT" },
  { symbol: "LTC", name: "Litecoin", pair: "LTCUSDT" },
];

const CRYPTO_FEES = [
  { name: "Binance", fee: "0.10%" },
  { name: "Coinbase", fee: "1.49%" },
  { name: "Kraken", fee: "0.26%" },
  { name: "Uniswap", fee: "0.30%" },
  { name: "Local P2P", fee: "1.00%" },
];

const COMMODITIES = [
  { id: "XAU", symbol: "XAU", name: "Gold (oz)", unit: "USD/oz", buyUrl: "https://www.apmex.com/category/10000/gold" },
  { id: "XAG", symbol: "XAG", name: "Silver (oz)", unit: "USD/oz", buyUrl: "https://www.apmex.com/category/20000/silver" },
  { id: "XPT", symbol: "XPT", name: "Platinum (oz)", unit: "USD/oz", buyUrl: "https://www.apmex.com/category/30000/platinum" },
  { id: "XPD", symbol: "XPD", name: "Palladium (oz)", unit: "USD/oz", buyUrl: "https://www.apmex.com/category/40000/palladium" },
];

const COMMODITY_FEES = [
  { name: "APMEX", fee: "3.0%" },
  { name: "JM Bullion", fee: "2.5%" },
  { name: "Local Dealer", fee: "4.0%" },
  { name: "eToro CFD", fee: "0.75%" },
];

function fiatBuyUrl(code: string) {
  return `https://wise.com/us/currency-converter/usd-to-${code.toLowerCase()}-rate`;
}
function cryptoBuyUrl(symbol: string) {
  return `https://www.binance.com/en/trade/${symbol}_USDT`;
}

function fmt(n: number, digits = 4) {
  if (!isFinite(n) || n === 0) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: digits });
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function relTime(ts: number) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function Index() {
  const [tab, setTab] = useState<Tab>("fiat");
  const [search, setSearch] = useState("");
  const [fiat, setFiat] = useState<Row[]>([]);
  const [crypto, setCrypto] = useState<Row[]>([]);
  const [commodities, setCommodities] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const histRef = useRef<Map<string, number[]>>(new Map());
  const yesterdayFiatRef = useRef<Record<string, number> | null>(null);
  const REFRESH_MS = 3000;
  const [countdown, setCountdown] = useState(REFRESH_MS / 1000);

  // Merge new rows into prev: keep object identity for unchanged rows so React
  // skips re-rendering those PriceCards. Only changed rows get a new reference.
  const mergeRows = (prev: Row[], next: Row[]): Row[] => {
    const prevMap = new Map(prev.map((r) => [r.id, r]));
    let mutated = prev.length !== next.length;
    const out = next.map((n) => {
      const p = prevMap.get(n.id);
      if (
        p &&
        p.price === n.price &&
        p.high === n.high &&
        p.low === n.low &&
        p.mid === n.mid
      ) {
        return p;
      }
      mutated = true;
      return n;
    });
    return mutated ? out : prev;
  };

  const updateHistory = (key: string, value: number) => {
    const h = histRef.current.get(key) ?? [];
    h.push(value);
    if (h.length > 2880) h.shift();
    histRef.current.set(key, h);
    return h;
  };

  const sessionStats = (arr: number[], cur: number) => {
    if (arr.length === 0) return { high: cur, low: cur, mid: cur };
    const high = Math.max(...arr);
    const low = Math.min(...arr);
    const mid = (high + low) / 2;
    return { high, low, mid };
  };

  // Fetch yesterday's fiat rates once for real 24h delta
  const ensureYesterdayFiat = async () => {
    if (yesterdayFiatRef.current) return;
    try {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - 1);
      const ymd = d.toISOString().slice(0, 10);
      const r = await fetch(`https://api.frankfurter.dev/v1/${ymd}?base=USD`);
      if (r.ok) {
        const j = await r.json();
        yesterdayFiatRef.current = j.rates ?? {};
      }
    } catch {
      // ignore
    }
  };

  const fetchAll = async () => {
    await ensureYesterdayFiat();
    const now = Date.now();

    const [fiatRes, cryptoRes, goldRes, silverRes, platRes, palladiumRes] =
      await Promise.allSettled([
        fetch("https://api.frankfurter.dev/v1/latest?base=USD"),
        fetch("https://api.binance.com/api/v3/ticker/24hr"),
        fetch("https://api.gold-api.com/price/XAU"),
        fetch("https://api.gold-api.com/price/XAG"),
        fetch("https://api.gold-api.com/price/XPT"),
        fetch("https://api.gold-api.com/price/XPD"),
      ]);

    let anyOk = false;

    // FIAT — real 24h range from yesterday vs today + session highs/lows
    if (fiatRes.status === "fulfilled" && fiatRes.value.ok) {
      anyOk = true;
      const data = await fiatRes.value.json();
      const rates: Record<string, number> = data.rates ?? {};
      const yest = yesterdayFiatRef.current ?? {};
      const rows: Row[] = FIAT_LIST.filter((f) => rates[f.code]).map((f) => {
        const price = rates[f.code];
        const key = `fiat:${f.code}`;
        const hist = updateHistory(key, price);
        const sess = sessionStats(hist, price);
        const y = yest[f.code];
        let high = sess.high;
        let low = sess.low;
        let rangeLabel = "session";
        if (y && isFinite(y)) {
          high = Math.max(price, y, sess.high);
          low = Math.min(price, y, sess.low);
          rangeLabel = "24h";
        }
        const mid = (high + low) / 2;
        return {
          id: f.code,
          symbol: f.code,
          name: f.name,
          price,
          high,
          low,
          mid,
          unit: `${f.code} per 1 USD`,
          buyUrl: fiatBuyUrl(f.code),
          fees: FIAT_FEES,
          source: "Frankfurter (ECB)",
          updatedAt: now,
          rangeLabel,
        };
      });
      setFiat((prev) => mergeRows(prev, rows));
    }

    // CRYPTO — Binance 24hr ticker (real high/low/avg)
    if (cryptoRes.status === "fulfilled" && cryptoRes.value.ok) {
      anyOk = true;
      const data: Array<{
        symbol: string;
        lastPrice: string;
        highPrice: string;
        lowPrice: string;
        weightedAvgPrice: string;
      }> = await cryptoRes.value.json();
      const map = new Map(data.map((d) => [d.symbol, d]));
      const rows: Row[] = CRYPTO_LIST.map((c) => {
        const t = map.get(c.pair);
        if (!t) return null;
        const price = parseFloat(t.lastPrice);
        const high = parseFloat(t.highPrice);
        const low = parseFloat(t.lowPrice);
        const mid = parseFloat(t.weightedAvgPrice);
        return {
          id: c.symbol,
          symbol: c.symbol,
          name: c.name,
          price,
          high,
          low,
          mid,
          unit: "USD",
          buyUrl: cryptoBuyUrl(c.symbol),
          fees: CRYPTO_FEES,
          source: "Binance",
          updatedAt: now,
          rangeLabel: "24h",
        } as Row;
      }).filter(Boolean) as Row[];
      setCrypto((prev) => mergeRows(prev, rows));
    }

    // COMMODITIES — Gold-API gives spot only; build session high/low + clearly label
    const commodityResults = [
      { id: "XAU", res: goldRes },
      { id: "XAG", res: silverRes },
      { id: "XPT", res: platRes },
      { id: "XPD", res: palladiumRes },
    ];
    const cRows: Row[] = [];
    for (const { id, res } of commodityResults) {
      const meta = COMMODITIES.find((c) => c.id === id)!;
      let price = 0;
      if (res.status === "fulfilled" && res.value.ok) {
        try {
          const j = await res.value.json();
          price = j.price ?? 0;
          anyOk = true;
        } catch {
          // ignore
        }
      }
      if (price <= 0) continue;
      const key = `comm:${id}`;
      const hist = updateHistory(key, price);
      const { high, low, mid } = sessionStats(hist, price);
      cRows.push({
        id: meta.id,
        symbol: meta.symbol,
        name: meta.name,
        price,
        high,
        low,
        mid,
        unit: meta.unit,
        buyUrl: meta.buyUrl,
        fees: COMMODITY_FEES,
        source: "Gold-API (LBMA spot)",
        updatedAt: now,
        rangeLabel: "session",
      });
    }
    if (cRows.length) setCommodities((prev) => mergeRows(prev, cRows));

    if (anyOk) {
      setError(null);
      setLastUpdate(new Date());
      setCountdown(REFRESH_MS / 1000);
    } else {
      setError("Unable to reach price feeds. Retrying…");
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, REFRESH_MS);
    const tick = setInterval(() => {
      setCountdown((c) => (c <= 1 ? REFRESH_MS / 1000 : c - 1));
    }, 1000);
    return () => {
      clearInterval(id);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [globalSearch, setGlobalSearch] = useState("");
  const [showPro, setShowPro] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [alertFor, setAlertFor] = useState<Row | null>(null);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  // Load Pro + alerts from localStorage
  useEffect(() => {
    try {
      setIsPro(localStorage.getItem("rr_pro") === "1");
      const raw = localStorage.getItem("rr_alerts");
      if (raw) setAlerts(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  // Persist alerts
  useEffect(() => {
    try {
      localStorage.setItem("rr_alerts", JSON.stringify(alerts));
    } catch {
      // ignore
    }
  }, [alerts]);

  // Check alerts whenever prices change
  const allRows = useMemo(() => [...fiat, ...crypto, ...commodities], [fiat, crypto, commodities]);
  useEffect(() => {
    if (alerts.length === 0) return;
    const triggered: string[] = [];
    for (const a of alerts) {
      if (a.triggered) continue;
      const row = allRows.find((r) => r.id === a.rowId);
      if (!row) continue;
      const hit =
        (a.direction === "above" && row.price >= a.target) ||
        (a.direction === "below" && row.price <= a.target);
      if (hit) {
        triggered.push(a.id);
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          try {
            new Notification(`RealRate alert · ${row.symbol}`, {
              body: `${row.name} is ${a.direction} ${fmt(a.target)} — now ${fmt(row.price)}`,
            });
          } catch {
            // ignore
          }
        }
      }
    }
    if (triggered.length) {
      setAlerts((prev) =>
        prev.map((a) => (triggered.includes(a.id) ? { ...a, triggered: true } : a)),
      );
    }
  }, [allRows, alerts]);

  const currentRows = tab === "fiat" ? fiat : tab === "crypto" ? crypto : commodities;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentRows;
    return currentRows.filter(
      (r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
  }, [currentRows, search]);

  const globalResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [] as { row: Row; category: Tab }[];
    const all: { row: Row; category: Tab }[] = [
      ...fiat.map((r) => ({ row: r, category: "fiat" as Tab })),
      ...crypto.map((r) => ({ row: r, category: "crypto" as Tab })),
      ...commodities.map((r) => ({ row: r, category: "commodities" as Tab })),
    ];
    return all.filter(
      ({ row }) =>
        row.symbol.toLowerCase().includes(q) || row.name.toLowerCase().includes(q),
    );
  }, [globalSearch, fiat, crypto, commodities]);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logo}
              alt="RealRate logo"
              className="h-12 w-12 rounded-xl shadow-[0_0_24px_oklch(0.85_0.18_200/0.45)] sm:h-14 sm:w-14"
              width={56}
              height={56}
            />
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
                <span className="neon-cyan">Real</span>
                <span className="neon-magenta">Rate</span>
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Live prices for fiat, crypto & commodities.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowPro(true)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                  isPro
                    ? "bg-gradient-to-r from-[color:var(--neon-yellow)] to-[color:var(--neon-magenta)] text-black shadow-[0_0_18px_oklch(0.85_0.18_60/0.5)]"
                    : "border border-[color:var(--neon-yellow)]/60 text-[color:var(--neon-yellow)] hover:bg-[color:var(--neon-yellow)]/10"
                }`}
              >
                {isPro ? "★ Pro" : "Get Pro"}
              </button>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--neon-green)] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[color:var(--neon-green)]" />
              </span>
              <span>
                {lastUpdate ? (
                  <>Updated {lastUpdate.toLocaleTimeString()}</>
                ) : (
                  <>Connecting…</>
                )}
              </span>
              <span className="tabular-nums text-foreground/50">· next in {countdown}s</span>
            </div>
            <div className="h-0.5 w-32 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-[color:var(--neon-cyan)] to-[color:var(--neon-magenta)] transition-[width] duration-1000 ease-linear"
                style={{ width: `${(countdown / (REFRESH_MS / 1000)) * 100}%` }}
              />
            </div>
            {error && <div className="neon-red">⚠ {error}</div>}
          </div>
        </header>

        {/* Global search across ALL currencies */}
        <div className="glass-card mb-4 p-3 sm:p-4">
          <label className="flex items-center gap-3 rounded-full border border-white/10 bg-black/40 px-4 py-2.5 focus-within:border-[color:var(--neon-cyan)] focus-within:ring-2 focus-within:ring-[color:var(--neon-cyan)]/30">
            <span className="text-lg" aria-hidden>🔎</span>
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(sanitize(e.target.value))}
              placeholder="Search ALL currencies — fiat, crypto, commodities…"
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              className="w-full bg-transparent text-sm outline-none placeholder:text-foreground/40"
            />
            {globalSearch && (
              <button
                onClick={() => setGlobalSearch("")}
                className="rounded-full px-2 text-xs text-foreground/60 hover:text-foreground"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </label>
          {globalSearch && (
            <p className="mt-2 px-2 text-xs text-muted-foreground">
              {globalResults.length} result{globalResults.length === 1 ? "" : "s"} across all categories
            </p>
          )}
        </div>

        {globalSearch ? (
          globalResults.length === 0 ? (
            <div className="glass-card p-10 text-center text-muted-foreground">
              No currencies found for "{globalSearch}".
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {globalResults.map(({ row, category }) => (
                <div key={`${category}:${row.id}`} className="relative">
                  <span className="absolute right-3 top-3 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-foreground/70 backdrop-blur">
                    {category}
                  </span>
                  <PriceCard row={row} onAlert={() => setAlertFor(row)} />
                </div>
              ))}
            </div>
          )
        ) : (
        <>
        <div className="glass-card mb-6 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <div className="flex w-full gap-2 overflow-x-auto sm:w-auto">
            {(["fiat", "crypto", "commodities"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold capitalize transition ${
                  tab === t
                    ? "bg-foreground text-background shadow-[0_0_24px_oklch(0.85_0.18_200/0.5)]"
                    : "bg-white/5 text-foreground/70 hover:bg-white/10"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(sanitize(e.target.value))}
            placeholder={`Search ${tab}…`}
            maxLength={64}
            autoComplete="off"
            spellCheck={false}
            className="w-full flex-1 rounded-full border border-white/10 bg-black/30 px-4 py-2 text-sm outline-none transition focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/30"
          />
        </div>

        {loading && currentRows.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="glass-card h-56 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-card p-10 text-center text-muted-foreground">
            No results for "{search}".
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((row) => (
              <PriceCard key={row.id} row={row} onAlert={() => setAlertFor(row)} />
            ))}
          </div>
        )}
        </>
        )}

        <footer className="mt-10 space-y-2 text-center text-xs text-muted-foreground">
          <p>
            Data sources: <span className="text-foreground/80">Frankfurter (ECB)</span> ·{" "}
            <span className="text-foreground/80">Binance Public API</span> ·{" "}
            <span className="text-foreground/80">Gold-API (LBMA)</span>
          </p>
          <p>
            Prices are indicative and may differ from execution prices on exchanges. For
            information only — not financial advice.
          </p>
        </footer>
      </div>

      {showPro && (
        <ProModal
          isPro={isPro}
          onClose={() => setShowPro(false)}
          onUnlock={() => {
            try {
              localStorage.setItem("rr_pro", "1");
            } catch {
              // ignore
            }
            setIsPro(true);
            setShowPro(false);
          }}
          onCancel={() => {
            try {
              localStorage.removeItem("rr_pro");
            } catch {
              // ignore
            }
            setIsPro(false);
          }}
          alerts={alerts}
          onRemoveAlert={(id) => setAlerts((prev) => prev.filter((a) => a.id !== id))}
        />
      )}

      {alertFor && (
        <AlertModal
          row={alertFor}
          isPro={isPro}
          onClose={() => setAlertFor(null)}
          onUpgrade={() => {
            setAlertFor(null);
            setShowPro(true);
          }}
          onCreate={(target, direction) => {
            const a: PriceAlert = {
              id: globalThis.crypto.randomUUID(),
              rowId: alertFor.id,
              symbol: alertFor.symbol,
              name: alertFor.name,
              target,
              direction,
              createdAt: Date.now(),
              triggered: false,
            };
            setAlerts((prev) => [...prev, a]);
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
              Notification.requestPermission().catch(() => {});
            }
            setAlertFor(null);
          }}
        />
      )}
    </main>
  );
}

function PriceCard({ row, onAlert }: { row: Row; onAlert?: () => void }) {
  const prevPrice = useRef(row.price);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [, force] = useState(0);

  useEffect(() => {
    if (row.price !== prevPrice.current) {
      setFlash(row.price > prevPrice.current ? "up" : "down");
      prevPrice.current = row.price;
      const t = setTimeout(() => setFlash(null), 700);
      return () => clearTimeout(t);
    }
  }, [row.price]);

  // re-render every 5s for "updated Xs ago"
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const range = row.high - row.low;
  const pos = range > 0 ? Math.min(1, Math.max(0, (row.price - row.low) / range)) : 0.5;

  return (
    <article className="glass-card group flex flex-col gap-4 p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color:var(--neon-cyan)]/40 hover:shadow-[0_0_30px_oklch(0.85_0.18_200/0.18)]">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            {row.symbol}
          </div>
          <h3 className="truncate text-lg font-bold">{row.name}</h3>
        </div>
        <div
          className={`text-right transition-colors duration-500 ${
            flash === "up" ? "neon-green" : flash === "down" ? "neon-red" : ""
          }`}
        >
          <div className="text-2xl font-black tabular-nums">{fmt(row.price)}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {row.unit}
          </div>
        </div>
      </header>

      {/* Range bar showing where current price sits between low and high */}
      <div>
        <div className="relative h-2 overflow-hidden rounded-full bg-white/5">
          <div
            className="absolute inset-y-0 left-0 right-0"
            style={{
              background:
                "linear-gradient(90deg, var(--neon-green) 0%, var(--neon-yellow) 50%, var(--neon-red) 100%)",
              opacity: 0.35,
            }}
          />
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground shadow-[0_0_10px_oklch(1_0_0/0.6)] transition-all duration-700"
            style={{ left: `${pos * 100}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
          <span>Low</span>
          <span className="uppercase tracking-widest">{row.rangeLabel} range</span>
          <span>High</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="High" value={fmt(row.high)} className="neon-red" />
        <Stat label="Mid" value={fmt(row.mid)} className="neon-yellow" />
        <Stat label="Low" value={fmt(row.low)} className="neon-green" />
      </div>

      <div className="rounded-lg border border-white/5 bg-black/20 p-3">
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          <span>Platform Fees</span>
          <span className="font-normal normal-case tracking-normal text-foreground/40">
            indicative
          </span>
        </div>
        <ul className="space-y-1 text-xs">
          {row.fees.map((f) => (
            <li key={f.name} className="flex justify-between">
              <span className="text-foreground/80">{f.name}</span>
              <span className="font-mono text-foreground/60">{f.fee}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex gap-2">
        <a
          href={row.buyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group/btn inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[color:var(--neon-green)] to-[color:var(--neon-cyan)] px-4 py-2.5 text-sm font-bold text-black transition-all hover:scale-[1.02] hover:shadow-[0_0_24px_oklch(0.85_0.22_145/0.6)]"
        >
          ⚡ Buy · {fmt(row.low)}
          <span className="transition-transform group-hover/btn:translate-x-0.5">→</span>
        </a>
        {onAlert && (
          <button
            onClick={onAlert}
            aria-label="Set price alert"
            title="Set price alert (Pro)"
            className="rounded-full border border-[color:var(--neon-yellow)]/40 bg-black/30 px-3 py-2.5 text-sm transition hover:border-[color:var(--neon-yellow)] hover:bg-[color:var(--neon-yellow)]/10"
          >
            🔔
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span className="truncate">Source: {row.source}</span>
        <span>{relTime(row.updatedAt)}</span>
      </div>
    </article>
  );
}

function Stat({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/20 p-2">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`mt-0.5 text-sm font-bold tabular-nums ${className}`}>{value}</div>
    </div>
  );
}

const PRO_FEATURES = [
  { icon: "🔔", title: "Price Alerts", desc: "Get notified when any currency crosses your target. Unlimited alerts." },
  { icon: "⚡", title: "1-Second Refresh", desc: "10× faster updates vs the free 3s tier — front-run market moves." },
  { icon: "📈", title: "Historical Charts", desc: "View 24h, 7d, 30d & 1y price history with high/low markers." },
  { icon: "🌍", title: "Multi-Currency Convert", desc: "Bulk convert any amount across 30+ fiats, crypto & metals at once." },
  { icon: "📊", title: "Spread Comparison", desc: "Compare Wise vs Revolut vs PayPal vs banks side-by-side per pair." },
  { icon: "🎯", title: "Smart Buy Signals", desc: "Auto-flagged when a rate is in the bottom 10% of its 7-day range." },
  { icon: "📥", title: "CSV / Excel Export", desc: "Download any rate table for accounting, taxes or analysis." },
  { icon: "🔌", title: "API Access", desc: "Personal API key, 10k requests/day — embed RealRate anywhere." },
  { icon: "🚫", title: "Ad-Free Forever", desc: "No banners, no sponsored rows. Just pure data." },
  { icon: "🛡️", title: "Priority Support", desc: "Direct email line. Replies within 24h, often faster." },
];

function ProModal({
  isPro,
  onClose,
  onUnlock,
  onCancel,
  alerts,
  onRemoveAlert,
}: {
  isPro: boolean;
  onClose: () => void;
  onUnlock: () => void;
  onCancel: () => void;
  alerts: PriceAlert[];
  onRemoveAlert: (id: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="glass-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-[color:var(--neon-yellow)]/40 bg-[color:var(--neon-yellow)]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[color:var(--neon-yellow)]">
              ★ RealRate Pro
            </div>
            <h2 className="text-2xl font-black sm:text-3xl">
              <span className="neon-cyan">Unlock</span> the full edge.
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isPro ? "You're on Pro. Manage your alerts below." : "Everything you need to never miss a rate again."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-white/5 px-3 py-1 text-foreground/60 hover:bg-white/10"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {isPro && alerts.length > 0 && (
          <div className="mb-6 rounded-xl border border-white/10 bg-black/30 p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Your active alerts ({alerts.length})
            </h3>
            <ul className="space-y-2">
              {alerts.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {a.symbol} <span className="text-muted-foreground">·</span> {a.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Notify when {a.direction} {fmt(a.target)}
                      {a.triggered && <span className="ml-2 text-[color:var(--neon-green)]">✓ triggered</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => onRemoveAlert(a.id)}
                    className="rounded-full bg-white/5 px-2 py-1 text-xs text-foreground/60 hover:bg-[color:var(--neon-red)]/20 hover:text-[color:var(--neon-red)]"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {PRO_FEATURES.map((f) => (
            <div key={f.title} className="rounded-xl border border-white/10 bg-black/20 p-4">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-xl" aria-hidden>
                  {f.icon}
                </span>
                <h4 className="text-sm font-bold">{f.title}</h4>
              </div>
              <p className="text-xs text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-[color:var(--neon-yellow)]/30 bg-gradient-to-br from-[color:var(--neon-yellow)]/5 to-[color:var(--neon-magenta)]/5 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Pro plan</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-black neon-yellow">$4.99</span>
                <span className="text-sm text-muted-foreground">/ month</span>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                Cancel anytime · 7-day free trial
              </div>
            </div>
            {isPro ? (
              <button
                onClick={onCancel}
                className="rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-bold transition hover:bg-white/10"
              >
                Cancel Pro
              </button>
            ) : (
              <button
                onClick={onUnlock}
                className="rounded-full bg-gradient-to-r from-[color:var(--neon-yellow)] to-[color:var(--neon-magenta)] px-6 py-2.5 text-sm font-black text-black shadow-[0_0_24px_oklch(0.85_0.18_60/0.5)] transition hover:scale-[1.02]"
              >
                Start free trial →
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-[10px] text-muted-foreground">
          Demo mode · payments not yet wired. Click "Start free trial" to preview Pro features locally.
        </p>
      </div>
    </div>
  );
}

function AlertModal({
  row,
  isPro,
  onClose,
  onCreate,
  onUpgrade,
}: {
  row: Row;
  isPro: boolean;
  onClose: () => void;
  onCreate: (target: number, direction: "above" | "below") => void;
  onUpgrade: () => void;
}) {
  const [target, setTarget] = useState<string>(row.price.toFixed(4));
  const [direction, setDirection] = useState<"above" | "below">("below");

  const valid = (() => {
    const n = parseFloat(target);
    return Number.isFinite(n) && n > 0;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-card w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">
              🔔 Price alert · {row.symbol}
            </div>
            <h3 className="mt-1 text-xl font-black">{row.name}</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Current: <span className="tabular-nums text-foreground/80">{fmt(row.price)}</span>{" "}
              {row.unit}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-white/5 px-3 py-1 text-foreground/60 hover:bg-white/10"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {!isPro ? (
          <div className="rounded-xl border border-[color:var(--neon-yellow)]/30 bg-[color:var(--neon-yellow)]/5 p-5 text-center">
            <p className="mb-3 text-sm">
              Price alerts are a <span className="font-bold neon-yellow">Pro</span> feature.
            </p>
            <p className="mb-4 text-xs text-muted-foreground">
              Get unlimited alerts, 1-second refresh, historical charts, CSV export and more.
            </p>
            <button
              onClick={onUpgrade}
              className="rounded-full bg-gradient-to-r from-[color:var(--neon-yellow)] to-[color:var(--neon-magenta)] px-6 py-2.5 text-sm font-black text-black shadow-[0_0_24px_oklch(0.85_0.18_60/0.5)] transition hover:scale-[1.02]"
            >
              Unlock Pro →
            </button>
          </div>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {(["below", "above"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDirection(d)}
                  className={`rounded-full px-4 py-2 text-sm font-bold capitalize transition ${
                    direction === d
                      ? d === "below"
                        ? "bg-[color:var(--neon-green)] text-black"
                        : "bg-[color:var(--neon-red)] text-black"
                      : "bg-white/5 text-foreground/70 hover:bg-white/10"
                  }`}
                >
                  {d === "below" ? "↓ Below" : "↑ Above"}
                </button>
              ))}
            </div>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                Target price
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={target}
                onChange={(e) => setTarget(e.target.value.slice(0, 24))}
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-4 py-2.5 font-mono text-lg outline-none focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/30"
              />
            </label>
            <button
              disabled={!valid}
              onClick={() => onCreate(parseFloat(target), direction)}
              className="mt-4 w-full rounded-full bg-gradient-to-r from-[color:var(--neon-cyan)] to-[color:var(--neon-magenta)] px-6 py-2.5 text-sm font-black text-black transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40"
            >
              🔔 Create alert
            </button>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">
              Browser notifications will be requested. Alerts trigger while the tab is open.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
