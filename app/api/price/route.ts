import type { NextRequest } from "next/server";
import { fetchLivePrice } from "@/lib/binance";

function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400 });
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("symbol");
  const symbol = raw?.trim().toUpperCase();
  if (!symbol) {
    return badRequest("symbol query parameter is required");
  }

  try {
    const price = await fetchLivePrice(symbol);
    return Response.json({ symbol, price });
  } catch {
    return Response.json(
      { error: `Could not load price for ${symbol}` },
      { status: 502 }
    );
  }
}
