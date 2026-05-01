import { prisma } from "@/lib/db";
import { fetchLivePrice } from "@/lib/binance";
import { applySignalStatusUpdate, toSignalView } from "@/lib/signal-logic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const signal = await prisma.signal.findUnique({ where: { id } });
    if (!signal) {
      return Response.json({ error: "Signal not found" }, { status: 404 });
    }

    const currentPrice = await fetchLivePrice(signal.symbol);
    const updated = await applySignalStatusUpdate(signal, currentPrice);

    return Response.json(toSignalView(updated, currentPrice));
  } catch {
    return Response.json({ error: "Failed to fetch status" }, { status: 500 });
  }
}
