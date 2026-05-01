import type { Signal, SignalStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SignalLike, SignalView } from "@/lib/signal-types";

function roundTo2(value: number): number {
  return Number(value.toFixed(2));
}

function decimalToNumber(value: Signal["entryPrice"] | Signal["realizedRoi"]): number {
  return Number(value);
}

export function calculateRoi(direction: "BUY" | "SELL", entryPrice: number, currentPrice: number): number {
  const raw =
    direction === "BUY"
      ? ((currentPrice - entryPrice) / entryPrice) * 100
      : ((entryPrice - currentPrice) / entryPrice) * 100;
  return roundTo2(raw);
}

function getFinalStatus(signal: SignalLike, currentPrice: number, now: Date): SignalStatus {
  if (signal.status !== "OPEN") {
    return signal.status;
  }

  if (now > signal.expiryTime) {
    return "EXPIRED";
  }

  if (signal.direction === "BUY") {
    if (currentPrice >= decimalToNumber(signal.targetPrice)) {
      return "TARGET_HIT";
    }
    if (currentPrice <= decimalToNumber(signal.stopLoss)) {
      return "STOPLOSS_HIT";
    }
    return "OPEN";
  }

  if (currentPrice <= decimalToNumber(signal.targetPrice)) {
    return "TARGET_HIT";
  }
  if (currentPrice >= decimalToNumber(signal.stopLoss)) {
    return "STOPLOSS_HIT";
  }
  return "OPEN";
}

export async function applySignalStatusUpdate(signal: Signal, currentPrice: number): Promise<Signal> {
  if (signal.status !== "OPEN") {
    return signal;
  }

  const now = new Date();
  const nextStatus = getFinalStatus(signal, currentPrice, now);
  if (nextStatus === "OPEN") {
    return signal;
  }

  const nextRealizedRoi = calculateRoi(
    signal.direction,
    decimalToNumber(signal.entryPrice),
    currentPrice
  );

  return prisma.signal.update({
    where: { id: signal.id },
    data: {
      status: nextStatus,
      realizedRoi: nextRealizedRoi,
    },
  });
}

export function toSignalView(signal: Signal, currentPrice: number): SignalView {
  const entryPrice = decimalToNumber(signal.entryPrice);
  const stopLoss = decimalToNumber(signal.stopLoss);
  const targetPrice = decimalToNumber(signal.targetPrice);
  const realizedRoi = signal.realizedRoi === null ? null : decimalToNumber(signal.realizedRoi);

  const roi =
    signal.status === "OPEN" ? calculateRoi(signal.direction, entryPrice, currentPrice) : (realizedRoi ?? 0);

  const now = Date.now();
  const timeRemainingSeconds = Math.max(
    0,
    Math.floor((signal.expiryTime.getTime() - now) / 1000)
  );

  return {
    id: signal.id,
    symbol: signal.symbol,
    direction: signal.direction,
    entryPrice,
    stopLoss,
    targetPrice,
    entryTime: signal.entryTime.toISOString(),
    expiryTime: signal.expiryTime.toISOString(),
    createdAt: signal.createdAt.toISOString(),
    status: signal.status,
    currentPrice,
    roi,
    realizedRoi,
    timeRemainingSeconds,
  };
}
