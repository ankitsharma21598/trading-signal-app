import type { Signal, SignalDirection, SignalStatus } from "@prisma/client";

export type CreateSignalInput = {
  symbol: string;
  direction: SignalDirection;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  entryTime: Date;
  expiryTime: Date;
};

export type SignalView = {
  id: string;
  symbol: string;
  direction: SignalDirection;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  entryTime: string;
  expiryTime: string;
  createdAt: string;
  status: SignalStatus;
  currentPrice: number;
  roi: number;
  realizedRoi: number | null;
  timeRemainingSeconds: number;
};

export type SignalLike = Pick<
  Signal,
  | "status"
  | "direction"
  | "entryPrice"
  | "targetPrice"
  | "stopLoss"
  | "expiryTime"
  | "realizedRoi"
>;
