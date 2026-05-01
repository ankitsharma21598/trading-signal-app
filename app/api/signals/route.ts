import { prisma } from "@/lib/db";
import { fetchLivePrice } from "@/lib/binance";
import { applySignalStatusUpdate, toSignalView } from "@/lib/signal-logic";
import { validateAndNormalizeSignalInput } from "@/lib/signal-validation";

function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400 });
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = validateAndNormalizeSignalInput(payload);

    const signal = await prisma.signal.create({
      data: {
        symbol: input.symbol,
        direction: input.direction,
        entryPrice: input.entryPrice,
        stopLoss: input.stopLoss,
        targetPrice: input.targetPrice,
        entryTime: input.entryTime,
        expiryTime: input.expiryTime,
      },
    });

    return Response.json({ id: signal.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      return badRequest(error.message);
    }
    return Response.json({ error: "Failed to create signal" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const signals = await prisma.signal.findMany({
      orderBy: { createdAt: "desc" },
    });

    const uniqueSymbols = [...new Set(signals.map((signal) => signal.symbol))];
    const priceEntries = await Promise.all(
      uniqueSymbols.map(async (symbol) => [symbol, await fetchLivePrice(symbol)] as const)
    );
    const priceBySymbol = new Map(priceEntries);

    const view = await Promise.all(
      signals.map(async (signal) => {
        const currentPrice = priceBySymbol.get(signal.symbol);
        if (currentPrice === undefined) {
          throw new Error(`Price missing for ${signal.symbol}`);
        }
        const updated = await applySignalStatusUpdate(signal, currentPrice);
        return toSignalView(updated, currentPrice);
      })
    );

    return Response.json(view);
  } catch {
    return Response.json({ error: "Failed to fetch signals" }, { status: 500 });
  }
}
