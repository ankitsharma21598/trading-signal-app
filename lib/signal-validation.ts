import type { SignalDirection } from "@prisma/client";
import type { CreateSignalInput } from "@/lib/signal-types";

const ALLOWED_DIRECTIONS = new Set<SignalDirection>(["BUY", "SELL"]);

function toNumber(value: unknown, fieldName: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${fieldName} must be a valid number`);
  }
  return parsed;
}

function toDate(value: unknown, fieldName: string): Date {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${fieldName} is required`);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${fieldName} must be a valid datetime`);
  }
  return date;
}

export function validateAndNormalizeSignalInput(raw: unknown): CreateSignalInput {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid request body");
  }

  const body = raw as Record<string, unknown>;
  const symbol = String(body.symbol ?? "").trim().toUpperCase();
  const direction = String(body.direction ?? "").toUpperCase() as SignalDirection;

  if (!symbol) {
    throw new Error("symbol is required");
  }
  if (!ALLOWED_DIRECTIONS.has(direction)) {
    throw new Error("direction must be BUY or SELL");
  }

  const entryPrice = toNumber(body.entryPrice, "entryPrice");
  const stopLoss = toNumber(body.stopLoss, "stopLoss");
  const targetPrice = toNumber(body.targetPrice, "targetPrice");
  const entryTime = toDate(body.entryTime, "entryTime");
  const expiryTime = toDate(body.expiryTime, "expiryTime");

  if (entryPrice <= 0 || stopLoss <= 0 || targetPrice <= 0) {
    throw new Error("entryPrice, stopLoss, and targetPrice must be greater than 0");
  }

  if (direction === "BUY") {
    if (stopLoss >= entryPrice) {
      throw new Error("For BUY, stopLoss must be less than entryPrice");
    }
    if (targetPrice <= entryPrice) {
      throw new Error("For BUY, targetPrice must be greater than entryPrice");
    }
  } else {
    if (stopLoss <= entryPrice) {
      throw new Error("For SELL, stopLoss must be greater than entryPrice");
    }
    if (targetPrice >= entryPrice) {
      throw new Error("For SELL, targetPrice must be less than entryPrice");
    }
  }

  if (expiryTime <= entryTime) {
    throw new Error("expiryTime must be after entryTime");
  }
  if (entryTime < new Date()) {
    throw new Error("entryTime cannot be in the past");
  }

  return {
    symbol,
    direction,
    entryPrice,
    stopLoss,
    targetPrice,
    entryTime,
    expiryTime,
  };
}
