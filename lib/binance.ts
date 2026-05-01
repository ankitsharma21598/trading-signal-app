const BINANCE_BASE_URL = "https://api.binance.com/api/v3/ticker/price";

export async function fetchLivePrice(symbol: string): Promise<number> {
  const response = await fetch(`${BINANCE_BASE_URL}?symbol=${encodeURIComponent(symbol)}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch live price for ${symbol}`);
  }

  const payload = (await response.json()) as { price?: string };
  const parsed = Number(payload.price);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid price received for ${symbol}`);
  }

  return parsed;
}
