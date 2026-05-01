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
    return Response.json({ error: "Failed to fetch signal" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const exists = await prisma.signal.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      return Response.json({ error: "Signal not found" }, { status: 404 });
    }

    await prisma.signal.delete({ where: { id } });
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ error: "Failed to delete signal" }, { status: 500 });
  }
}
