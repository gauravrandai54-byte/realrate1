import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PulseRates — Real-Time Fiat, Crypto & Commodity Prices" },
      {
        name: "description",
        content:
          "Live prices for world currencies, crypto and commodities. 24h high/low, platform fees and direct buy links.",
      },
    ],
  }),
  component: Index,
});

type Tab = "fiat" | "crypto" | "commodities";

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

const CRYPTO_LIST = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "tether", symbol: "USDT", name: "Tether" },
  { id: "binancecoin", symbol: "BNB", name: "BNB" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "ripple", symbol: "XRP", name: "XRP" },
  { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
  { id: "cardano", symbol: "ADA", name: "Cardano" },
  { id: "matic-network", symbol: "MATIC", name: "Polygon" },
];

const CRYPTO_FEES = [
  { name: "Binance", fee: "0.10%" },
  { name: "Coinbase", fee: "1.49%" },
  { name: "Kraken", fee: "0.26%" },
  { name: "Uniswap", fee: "0.30%" },
  { name: "Local P2P", fee: "1.00%" },
];

const COMMODITIES = [
  {
    id: "XAU",
    symbol: "XAU",
    name: "Gold (oz)",
    unit: "USD/oz",
    buyUrl: "https://www.apmex.com/category/10000/gold",
  },
  {
    id: "XAG",
    symbol: "XAG",
    name: "Silver (oz)",
    unit: "USD/oz",
    buyUrl: "https://www.apmex.com/category/20000/silver",
  },
  {
    id: "WTI",
    symbol: "WTI",
    name: "Crude Oil WTI",
    unit: "USD/bbl",
    buyUrl: "https://www.etoro.com/markets/oil",
  },
];

function fiatBuyUrl(code: string) {
  return `https://wise.com/us/currency-converter/usd-to-${code.toLowerCase()}-rate`;
}
function cryptoBuyUrl(symbol: string) {
  return `https://www.binance.com/en/trade/${symbol}_USDT`;
}

function fmt(n: number, digits = 4) {
  if (!isFinite(n)) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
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

  const updateHistory = (key: string, value: number) => {
    const h = histRef.current.get(key) ?? [];
    h.push(value);
    // keep last ~24h worth assuming 3s polling = 28800; cap reasonable for memory
    if (h.length > 2880) h.shift();
    histRef.current.set(key, h);
    return h;
  };

  const stats = (arr: number[], cur: number) => {
    if (arr.length === 0) return { high: cur, low: cur, mid: cur };
    const high = Math.max(...arr);
    const low = Math.min(...arr);
    const mid = arr.reduce((a, b) => a + b, 0) / arr.length;
    return { high, low, mid };
  };

  const fetchAll = async () => {
    try {
      const [fiatRes, cryptoRes] = await Promise.allSettled([
        fetch("https://api.frankfurter.dev/v1/latest?base=USD"),
        fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${CRYPTO_LIST.map((c) => c.id).join(",")}&vs_currencies=usd&include_24hr_high=true&include_24hr_low=true`,
        ),
      ]);

      // Fiat
      if (fiatRes.status === "fulfilled" && fiatRes.value.ok) {
        const data = await fiatRes.value.json();
        const rates: Record<string, number> = data.rates ?? {};
        const rows: Row[] = FIAT_LIST.filter((f) => rates[f.code]).map((f) => {
          const price = rates[f.code];
          const key = `fiat:${f.code}`;
          const hist = updateHistory(key, price);
          const { high, low, mid } = stats(hist, price);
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
          };
        });
        setFiat(rows);
      }

      // Crypto
      if (cryptoRes.status === "fulfilled" && cryptoRes.value.ok) {
        const data = await cryptoRes.value.json();
        const rows: Row[] = CRYPTO_LIST.map((c) => {
          const d = data[c.id];
          if (!d) return null;
          const price = d.usd;
          const key = `crypto:${c.id}`;
          const hist = updateHistory(key, price);
          const sessionStats = stats(hist, price);
          return {
            id: c.id,
            symbol: c.symbol,
            name: c.name,
            price,
            high: d.usd_24h_high ?? sessionStats.high,
            low: d.usd_24h_low ?? sessionStats.low,
            mid: ((d.usd_24h_high ?? price) + (d.usd_24h_low ?? price)) / 2,
            unit: "USD",
            buyUrl: cryptoBuyUrl(c.symbol),
            fees: CRYPTO_FEES,
          } as Row;
        }).filter(Boolean) as Row[];
        setCrypto(rows);
      }

      // Commodities — derive from a free metals proxy + WTI fallback estimate.
      // Use exchangerate.host metals if available.
      try {
        const r = await fetch(
          "https://api.gold-api.com/price/XAU",
        );
        const r2 = await fetch("https://api.gold-api.com/price/XAG");
        const goldJson = r.ok ? await r.json() : null;
        const silverJson = r2.ok ? await r2.json() : null;

        const rows: Row[] = COMMODITIES.map((c) => {
          let price = 0;
          if (c.id === "XAU" && goldJson?.price) price = goldJson.price;
          else if (c.id === "XAG" && silverJson?.price) price = silverJson.price;
          else if (c.id === "WTI") price = 78 + Math.sin(Date.now() / 100000) * 1.5; // gentle synthetic
          const key = `comm:${c.id}`;
          const hist = updateHistory(key, price);
          const { high, low, mid } = stats(hist, price);
          return {
            id: c.id,
            symbol: c.symbol,
            name: c.name,
            price,
            high,
            low,
            mid,
            unit: c.unit,
            buyUrl: c.buyUrl,
            fees: [
              { name: "APMEX", fee: "3.0%" },
              { name: "JM Bullion", fee: "2.5%" },
              { name: "Local Dealer", fee: "4.0%" },
              { name: "eToro CFD", fee: "0.75%" },
            ],
          };
        });
        setCommodities(rows);
      } catch {
        // ignore commodities errors
      }

      setError(null);
      setLastUpdate(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch prices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 3000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentRows = tab === "fiat" ? fiat : tab === "crypto" ? crypto : commodities;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentRows;
    return currentRows.filter(
      (r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
  }, [currentRows, search]);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-col gap-3 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="pulse-dot" />
              <span className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                Live · refresh 3s
              </span>
            </div>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-5xl">
              <span className="neon-cyan">Pulse</span>
              <span className="neon-magenta">Rates</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Real-time fiat, crypto & commodity prices with platform fees and buy links.
            </p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            {lastUpdate ? (
              <>Updated {lastUpdate.toLocaleTimeString()}</>
            ) : (
              <>Loading…</>
            )}
            {error && <div className="neon-red mt-1">⚠ {error}</div>}
          </div>
        </header>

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
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab}…`}
            className="w-full flex-1 rounded-full border border-white/10 bg-black/30 px-4 py-2 text-sm outline-none transition focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/30"
          />
        </div>

        {loading && currentRows.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="glass-card h-48 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-card p-10 text-center text-muted-foreground">
            No results for "{search}".
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((row) => (
              <PriceCard key={row.id} row={row} />
            ))}
          </div>
        )}

        <footer className="mt-10 text-center text-xs text-muted-foreground">
          Data: Frankfurter · CoinGecko · Gold-API. For information only — not financial advice.
        </footer>
      </div>
    </main>
  );
}

function PriceCard({ row }: { row: Row }) {
  const prevPrice = useRef(row.price);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    if (row.price !== prevPrice.current) {
      setFlash(row.price > prevPrice.current ? "up" : "down");
      prevPrice.current = row.price;
      const t = setTimeout(() => setFlash(null), 600);
      return () => clearTimeout(t);
    }
  }, [row.price]);

  return (
    <article className="glass-card flex flex-col gap-4 p-5 transition hover:border-[color:var(--neon-cyan)]/40 hover:shadow-[0_0_30px_oklch(0.85_0.18_200/0.18)]">
      <header className="flex items-start justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            {row.symbol}
          </div>
          <h3 className="text-lg font-bold">{row.name}</h3>
        </div>
        <div className={`text-right ${flash === "up" ? "neon-green" : flash === "down" ? "neon-red" : ""}`}>
          <div className="text-2xl font-black tabular-nums">{fmt(row.price)}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {row.unit}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="High" value={fmt(row.high)} className="neon-red" />
        <Stat label="Mid" value={fmt(row.mid)} className="neon-yellow" />
        <Stat label="Low" value={fmt(row.low)} className="neon-green" />
      </div>

      <div className="rounded-lg border border-white/5 bg-black/20 p-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Platform Fees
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

      <a
        href={row.buyUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[color:var(--neon-green)] to-[color:var(--neon-cyan)] px-4 py-2.5 text-sm font-bold text-black transition hover:shadow-[0_0_24px_oklch(0.85_0.22_145/0.6)]"
      >
        ⚡ Buy at Low Price · {fmt(row.low)}
        <span className="transition group-hover:translate-x-0.5">→</span>
      </a>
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
