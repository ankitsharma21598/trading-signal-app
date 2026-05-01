export const TRADING_PAIRS = [
  { value: "BTCUSDT", label: "BTC / USDT" },
  { value: "ETHUSDT", label: "ETH / USDT" },
  { value: "BNBUSDT", label: "BNB / USDT" },
  { value: "SOLUSDT", label: "SOL / USDT" },
  { value: "XRPUSDT", label: "XRP / USDT" },
  { value: "ADAUSDT", label: "ADA / USDT" },
  { value: "DOGEUSDT", label: "DOGE / USDT" },
  { value: "DOTUSDT", label: "DOT / USDT" },
] as const;

export type TradingPairValue = (typeof TRADING_PAIRS)[number]["value"];

export const DEFAULT_TRADING_PAIR: TradingPairValue = TRADING_PAIRS[0].value;

const PAIR_LABEL_BY_VALUE: Record<string, string> = Object.fromEntries(
  TRADING_PAIRS.map((p) => [p.value, p.label])
);

/** Human-readable pair for dashboard copy (e.g. BTCUSDT → BTC / USDT). */
export function formatPairSymbolForUi(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  const fromList = PAIR_LABEL_BY_VALUE[upper];
  if (fromList) return fromList;
  if (upper.endsWith("USDT") && upper.length > 4) {
    return `${upper.slice(0, -4)} / USDT`;
  }
  return upper;
}
