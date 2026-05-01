-- CreateEnum
CREATE TYPE "SignalDirection" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "SignalStatus" AS ENUM ('OPEN', 'TARGET_HIT', 'STOPLOSS_HIT', 'EXPIRED');

-- CreateTable
CREATE TABLE "signals" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "direction" "SignalDirection" NOT NULL,
    "entry_price" DECIMAL(18,8) NOT NULL,
    "stop_loss" DECIMAL(18,8) NOT NULL,
    "target_price" DECIMAL(18,8) NOT NULL,
    "entry_time" TIMESTAMP(3) NOT NULL,
    "expiry_time" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "SignalStatus" NOT NULL DEFAULT 'OPEN',
    "realized_roi" DECIMAL(10,2),

    CONSTRAINT "signals_pkey" PRIMARY KEY ("id")
);
