"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import type { SignalDirection, SignalStatus } from "@prisma/client";
import {
  DEFAULT_TRADING_PAIR,
  TRADING_PAIRS,
  formatPairSymbolForUi,
} from "@/lib/trading-pairs";

type SignalView = {
  id: string;
  symbol: string;
  direction: SignalDirection;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  entryTime: string;
  expiryTime: string;
  createdAt?: string;
  status: SignalStatus;
  currentPrice: number;
  roi: number;
  realizedRoi?: number | null;
  timeRemainingSeconds: number;
};

type FormState = {
  symbol: string;
  direction: SignalDirection;
  entryPrice: string;
  stopLoss: string;
  targetPrice: string;
  entryDate: string;
  entryClock: string;
  expiryDate: string;
  expiryClock: string;
};

const INITIAL_FORM: FormState = {
  symbol: DEFAULT_TRADING_PAIR,
  direction: "BUY",
  entryPrice: "",
  stopLoss: "",
  targetPrice: "",
  entryDate: "",
  entryClock: "",
  expiryDate: "",
  expiryClock: "",
};

function formatUntilExpiry(seconds: number): string {
  if (seconds <= 0) return "Expired";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) {
    return `${days} day${days === 1 ? "" : "s"}, ${hours} hr left`;
  }
  if (hours > 0) {
    return `${hours} hr, ${mins} min left`;
  }
  if (mins > 0) {
    return `${mins} min left`;
  }
  return "Under a minute left";
}

function formatMarketPrice(n: number): string {
  return `$${n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: n >= 1 ? 4 : 8,
  })}`;
}

function formatRelativeToNow(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = Date.now();
  const diffMs = d.getTime() - now;
  const past = diffMs < 0;
  const abs = Math.abs(diffMs);
  const mins = Math.floor(abs / 60000);
  const hours = Math.floor(abs / 3600000);
  const days = Math.floor(abs / 86400000);
  if (days >= 1) {
    return past
      ? `${days} day${days === 1 ? "" : "s"} ago`
      : `in ${days} day${days === 1 ? "" : "s"}`;
  }
  if (hours >= 1) {
    return past
      ? `${hours} hour${hours === 1 ? "" : "s"} ago`
      : `in ${hours} hour${hours === 1 ? "" : "s"}`;
  }
  if (mins >= 1) {
    return past
      ? `${mins} minute${mins === 1 ? "" : "s"} ago`
      : `in ${mins} minute${mins === 1 ? "" : "s"}`;
  }
  return past ? "moments ago" : "soon";
}

function formatDateTimeReadable(iso: string): {
  line: string;
  relative: string;
} {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { line: iso, relative: "" };
  }
  const line = d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const relative = formatRelativeToNow(iso);
  return { line, relative };
}

function formatRoiHuman(s: SignalView): string {
  const locked =
    s.status === "TARGET_HIT" ||
    s.status === "STOPLOSS_HIT" ||
    s.status === "EXPIRED";
  const value = locked && s.realizedRoi != null ? s.realizedRoi : s.roi;
  const sign = value > 0 ? "+" : "";
  const tag = s.status === "OPEN" ? "live" : locked ? "at exit" : "";
  const suffix = tag ? ` (${tag})` : "";
  return `${sign}${value.toFixed(2)}%${suffix}`;
}

function shortSignalId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

function DetailField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="py-2.5 border-b border-zinc-100 dark:border-zinc-800 last:border-b-0">
      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </div>
      <div className="mt-0.5 text-sm text-zinc-900 dark:text-zinc-100 whitespace-normal break-words">
        {children}
      </div>
      {hint ? (
        <p className="mt-1 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function ReadableDateBlock({ iso }: { iso: string }) {
  const { line, relative } = formatDateTimeReadable(iso);
  return (
    <span className="block">
      <span className="font-medium tabular-nums">{line}</span>
      {relative ? (
        <span className="block text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          {relative}
        </span>
      ) : null}
    </span>
  );
}

function signalStatusLabel(status: SignalStatus): string {
  switch (status) {
    case "OPEN":
      return "Open";
    case "TARGET_HIT":
      return "Target hit";
    case "STOPLOSS_HIT":
      return "Stop loss hit";
    case "EXPIRED":
      return "Expired";
    default:
      return status;
  }
}

const STATUS_CHIP_STYLES: Record<SignalStatus, string> = {
  OPEN: "bg-sky-100 text-sky-900 dark:bg-sky-900/45 dark:text-sky-300 border border-sky-200/80 dark:border-sky-700/50",
  TARGET_HIT:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-700/50",
  STOPLOSS_HIT:
    "bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-300 border border-red-200/90 dark:border-red-700/50",
  EXPIRED:
    "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100 border border-zinc-300/80 dark:border-zinc-600/80",
};

function SignalStatusChip({ status }: { status: SignalStatus }) {
  const classes = STATUS_CHIP_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${classes}`}
    >
      {signalStatusLabel(status)}
    </span>
  );
}

function directionLabel(direction: SignalDirection): string {
  switch (direction) {
    case "BUY":
      return "Buy";
    case "SELL":
      return "Sell";
    default:
      return direction;
  }
}

const DIRECTION_CHIP_STYLES: Record<SignalDirection, string> = {
  BUY: "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60",
  SELL: "bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60",
};

function DirectionChip({ direction }: { direction: SignalDirection }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${DIRECTION_CHIP_STYLES[direction]}`}
    >
      {directionLabel(direction)}
    </span>
  );
}

function formatUsdPrice(price: number): string {
  return price.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: price >= 1 ? 4 : 8,
  });
}

export default function Home() {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [signals, setSignals] = useState<SignalView[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [detailPaneOpen, setDetailPaneOpen] = useState(false);
  const [modalSignal, setModalSignal] = useState<SignalView | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const [statusRefreshing, setStatusRefreshing] = useState(false);
  const [pairSpotPrice, setPairSpotPrice] = useState<number | null>(null);
  const [pairPriceLoading, setPairPriceLoading] = useState(true);
  const [pairPriceError, setPairPriceError] = useState("");

  async function loadSignals() {
    try {
      const response = await fetch("/api/signals", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Failed to load signals");
      }
      const data = (await response.json()) as SignalView[];
      setSignals(data);
      setError("");
    } catch {
      setError("Could not fetch live signals.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      void loadSignals();
    }, 0);
    const timer = setInterval(() => {
      void loadSignals();
    }, 15000);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const symbol = form.symbol;
    let cancelled = false;

    async function loadPairPrice() {
      setPairPriceLoading(true);
      setPairPriceError("");
      try {
        const response = await fetch(
          `/api/price?symbol=${encodeURIComponent(symbol)}`,
          { cache: "no-store" },
        );
        const payload = (await response.json()) as {
          symbol?: string;
          price?: number;
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to fetch price");
        }
        const next = typeof payload.price === "number" ? payload.price : null;
        if (!cancelled) {
          setPairSpotPrice(Number.isFinite(next) ? next : null);
          if (next === null || !Number.isFinite(next)) {
            setPairPriceError("Invalid price response");
          }
        }
      } catch {
        if (!cancelled) {
          setPairSpotPrice(null);
          setPairPriceError("Live price unavailable. Check symbol or network.");
        }
      } finally {
        if (!cancelled) {
          setPairPriceLoading(false);
        }
      }
    }

    void loadPairPrice();
    const timer = setInterval(() => {
      void loadPairPrice();
    }, 10000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [form.symbol]);

  function closeDetailModal() {
    setDetailPaneOpen(false);
    setModalSignal(null);
    setModalError("");
    setModalLoading(false);
    setStatusRefreshing(false);
  }

  useEffect(() => {
    if (!detailPaneOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeDetailModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailPaneOpen]);

  async function openDetail(id: string) {
    setDetailPaneOpen(true);
    setModalError("");
    setModalSignal(null);
    setModalLoading(true);
    try {
      const response = await fetch(`/api/signals/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as SignalView & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to load signal");
      }
      setModalSignal(payload);
    } catch (detailErr) {
      const message =
        detailErr instanceof Error
          ? detailErr.message
          : "Unable to load signal.";
      setModalError(message);
    } finally {
      setModalLoading(false);
    }
  }

  async function refreshDetailStatus(id: string) {
    setStatusRefreshing(true);
    setModalError("");
    try {
      const response = await fetch(
        `/api/signals/${encodeURIComponent(id)}/status`,
        { cache: "no-store" },
      );
      const payload = (await response.json()) as SignalView & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to refresh status");
      }
      setModalSignal(payload);
      setSignals((prev) =>
        prev.map((row) => (row.id === payload.id ? payload : row)),
      );
    } catch (statusErr) {
      const message =
        statusErr instanceof Error
          ? statusErr.message
          : "Unable to refresh status.";
      setModalError(message);
    } finally {
      setStatusRefreshing(false);
    }
  }

  async function deleteSignal(id: string, symbol: string) {
    const confirmed = window.confirm(
      `Delete signal ${symbol}? This cannot be undone.`,
    );
    if (!confirmed) return;
    try {
      const response = await fetch(`/api/signals/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (response.status === 404) {
        setError("Signal was already deleted.");
        await loadSignals();
        closeDetailModal();
        return;
      }
      if (response.status !== 204) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to delete signal");
      }
      await loadSignals();
      if (modalSignal?.id === id) {
        closeDetailModal();
      }
    } catch (deleteErr) {
      const message =
        deleteErr instanceof Error
          ? deleteErr.message
          : "Unable to delete signal.";
      setError(message);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/signals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: form.symbol,
          direction: form.direction,
          entryPrice: Number(form.entryPrice),
          stopLoss: Number(form.stopLoss),
          targetPrice: Number(form.targetPrice),
          entryTime: new Date(
            `${form.entryDate}T${form.entryClock}`,
          ).toISOString(),
          expiryTime: new Date(
            `${form.expiryDate}T${form.expiryClock}`,
          ).toISOString(),
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to create signal");
      }

      setForm(INITIAL_FORM);
      await loadSignals();
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Unable to create signal.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl p-6 md:p-10 text-sm">
      <h1 className="text-2xl font-semibold mb-6">Trading Signal Tracker</h1>

      <section className="rounded-lg border p-4 md:p-6 mb-8">
        <h2 className="text-lg font-medium mb-4">Create Signal</h2>
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          onSubmit={onSubmit}
        >
          <div className="flex flex-col gap-1.5 min-w-0 sm:col-span-2 lg:col-span-2 xl:col-span-2">
            <label
              htmlFor="symbol"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Trading pair
            </label>
            <select
              id="symbol"
              name="symbol"
              className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark w-full max-w-md"
              value={form.symbol}
              onChange={(e) =>
                setForm((s) => ({ ...s, symbol: e.target.value }))
              }
              required
            >
              {TRADING_PAIRS.map((pair) => (
                <option key={pair.value} value={pair.value}>
                  {pair.label}
                </option>
              ))}
            </select>
            <div className="rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 px-3 py-2 text-xs min-h-11">
              {pairPriceError ? (
                <p className="text-red-600 dark:text-red-400">
                  {pairPriceError}
                </p>
              ) : null}
              {pairSpotPrice !== null && !pairPriceError ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-zinc-800 dark:text-zinc-100">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Current price (Binance)&nbsp;
                    </span>
                    <span className="font-semibold tabular-nums">
                      ${formatUsdPrice(pairSpotPrice)} USDT
                    </span>
                  </p>
                  <button
                    type="button"
                    className="shrink-0 rounded-md border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-950 px-2 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    onClick={() =>
                      setForm((s) => ({
                        ...s,
                        entryPrice: String(pairSpotPrice),
                      }))
                    }
                  >
                    Use for entry price
                  </button>
                </div>
              ) : null}
              {pairPriceLoading && !pairPriceError ? (
                <p className="text-zinc-600 dark:text-zinc-400">
                  {pairSpotPrice !== null
                    ? `Refreshing quote… ($${formatUsdPrice(pairSpotPrice)} USDT)`
                    : "Loading live price…"}
                </p>
              ) : null}
              {!pairPriceLoading &&
              pairSpotPrice === null &&
              !pairPriceError ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  No price data.
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <label
              htmlFor="direction"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Direction
            </label>
            <select
              id="direction"
              name="direction"
              className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark"
              value={form.direction}
              onChange={(e) =>
                setForm((s) => ({
                  ...s,
                  direction: e.target.value as SignalDirection,
                }))
              }
            >
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <label
              htmlFor="entryPrice"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Entry price
            </label>
            <input
              id="entryPrice"
              name="entryPrice"
              className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark"
              type="number"
              step="any"
              min="0"
              placeholder="0.00"
              value={form.entryPrice}
              onChange={(e) =>
                setForm((s) => ({ ...s, entryPrice: e.target.value }))
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <label
              htmlFor="stopLoss"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Stop loss
            </label>
            <input
              id="stopLoss"
              name="stopLoss"
              className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark"
              type="number"
              step="any"
              min="0"
              placeholder="0.00"
              value={form.stopLoss}
              onChange={(e) =>
                setForm((s) => ({ ...s, stopLoss: e.target.value }))
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <label
              htmlFor="targetPrice"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Target price
            </label>
            <input
              id="targetPrice"
              name="targetPrice"
              className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark"
              type="number"
              step="any"
              min="0"
              placeholder="0.00"
              value={form.targetPrice}
              onChange={(e) =>
                setForm((s) => ({ ...s, targetPrice: e.target.value }))
              }
              required
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0 sm:col-span-2 xl:col-span-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Entry date &amp; time
            </span>
            <div className="flex flex-wrap gap-2">
              <div className="flex flex-col gap-1 flex-1 min-w-[140px]">
                <label htmlFor="entryDate" className="sr-only">
                  Entry date
                </label>
                <input
                  id="entryDate"
                  name="entryDate"
                  aria-label="Entry date — calendar picker"
                  className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark w-full"
                  type="date"
                  value={form.entryDate}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, entryDate: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="flex flex-col gap-1 flex-1 min-w-[120px]">
                <label htmlFor="entryClock" className="sr-only">
                  Entry time
                </label>
                <input
                  id="entryClock"
                  name="entryClock"
                  aria-label="Entry time — clock picker"
                  className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark w-full"
                  type="time"
                  step={60}
                  value={form.entryClock}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, entryClock: e.target.value }))
                  }
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 min-w-0 sm:col-span-2 xl:col-span-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Expiry date &amp; time
            </span>
            <div className="flex flex-wrap gap-2">
              <div className="flex flex-col gap-1 flex-1 min-w-[140px]">
                <label htmlFor="expiryDate" className="sr-only">
                  Expiry date
                </label>
                <input
                  id="expiryDate"
                  name="expiryDate"
                  aria-label="Expiry date — calendar picker"
                  className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark w-full"
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, expiryDate: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="flex flex-col gap-1 flex-1 min-w-[120px]">
                <label htmlFor="expiryClock" className="sr-only">
                  Expiry time
                </label>
                <input
                  id="expiryClock"
                  name="expiryClock"
                  aria-label="Expiry time — clock picker"
                  className="border border-zinc-300 dark:border-zinc-600 rounded-md px-3 py-2 bg-white dark:bg-zinc-950 scheme-light-dark w-full"
                  type="time"
                  step={60}
                  value={form.expiryClock}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, expiryClock: e.target.value }))
                  }
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-end pt-6 sm:pt-8 lg:pt-10 sm:col-span-2 lg:col-span-1">
            <button
              className="rounded-md bg-black text-white dark:bg-white dark:text-black px-4 py-2.5 font-medium disabled:opacity-60"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting…" : "Create signal"}
            </button>
          </div>
        </form>
        {error ? <p className="text-red-600 mt-3">{error}</p> : null}
      </section>

      <section className="rounded-lg border p-4 md:p-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Live dashboard</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Your open and closed signals refresh automatically about every 15
            seconds.
          </p>
        </div>
        {loading ? (
          <p className="text-zinc-600 dark:text-zinc-400">
            Loading your signals…
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-zinc-200 dark:border-zinc-700">
            <table className="w-max min-w-full border-collapse text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap [&_td]:align-middle [&_th]:align-middle">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-900/50">
                  <th
                    scope="col"
                    className="text-left px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Pair
                  </th>
                  <th
                    scope="col"
                    className="text-left px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Side
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Entry
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Target price
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Stop-loss price
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Live price
                  </th>
                  <th
                    scope="col"
                    className="text-left px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    ROI
                  </th>
                  <th
                    scope="col"
                    className="text-left px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Until expiry
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2.5 font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {signals.map((signal) => (
                  <tr
                    className="border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 last:border-b-0"
                    key={signal.id}
                  >
                    <td className="px-3 py-2.5">
                      <span className="font-medium" title={signal.symbol}>
                        {formatPairSymbolForUi(signal.symbol)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <DirectionChip direction={signal.direction} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-800 dark:text-zinc-100">
                      {formatMarketPrice(signal.entryPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-800 dark:text-zinc-100">
                      {formatMarketPrice(signal.targetPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-800 dark:text-zinc-100">
                      {formatMarketPrice(signal.stopLoss)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium text-zinc-900 dark:text-zinc-50">
                      {formatMarketPrice(signal.currentPrice)}
                    </td>
                    <td className="px-3 py-2.5">
                      <SignalStatusChip status={signal.status} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-800 dark:text-zinc-100">
                      {formatRoiHuman(signal)}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                      {formatUntilExpiry(signal.timeRemainingSeconds)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        className="text-zinc-700 dark:text-zinc-300 underline-offset-2 hover:underline mr-3"
                        onClick={() => {
                          void openDetail(signal.id);
                        }}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className="text-red-600 dark:text-red-400 underline-offset-2 hover:underline"
                        onClick={() => {
                          void deleteSignal(signal.id, signal.symbol);
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {signals.length === 0 ? (
                  <tr>
                    <td
                      className="p-6 text-center text-zinc-600 dark:text-zinc-400"
                      colSpan={10}
                    >
                      No signals yet. Create one above to track it here.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailPaneOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signal-detail-title"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close dialog"
            onClick={closeDetailModal}
          />
          <div className="relative z-10 flex w-full max-w-6xl flex-col rounded-md border border-zinc-300 dark:border-zinc-600 bg-white shadow-2xl dark:bg-zinc-950 dark:shadow-black/40 max-h-[min(92vh,760px)] min-h-[min(52vh,480px)] overflow-hidden">
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <div>
                <h3
                  id="signal-detail-title"
                  className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
                >
                  {modalSignal
                    ? `${formatPairSymbolForUi(modalSignal.symbol)} · ${directionLabel(modalSignal.direction)}`
                    : "Signal overview"}
                </h3>
                {modalSignal ? (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    Reference{" "}
                    <span
                      className="font-mono text-xs cursor-help"
                      title={modalSignal.id}
                    >
                      {shortSignalId(modalSignal.id)}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    Load a signal to see details.
                  </p>
                )}
              </div>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0"
                onClick={closeDetailModal}
              >
                Close
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pt-5 pb-4">
              {modalLoading ? (
                <p className="text-zinc-600 dark:text-zinc-400 py-12 text-center">
                  Loading signal…
                </p>
              ) : null}

              {modalError ? (
                <p className="text-red-600 dark:text-red-400 text-sm mb-4">
                  {modalError}
                </p>
              ) : null}

              {modalSignal ? (
                <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
                  <section className="min-w-0" aria-label="Trade setup">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                      Trade setup
                    </h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2">
                      Planned levels for this alert (USDT).
                    </p>
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-700 px-3">
                      <DetailField label="Trading pair">
                        <span title={modalSignal.symbol}>
                          {formatPairSymbolForUi(modalSignal.symbol)}
                        </span>
                      </DetailField>
                      <DetailField label="Side">
                        <DirectionChip direction={modalSignal.direction} />
                      </DetailField>
                      <DetailField
                        label="Entry price"
                        hint="Where you intend to enter the position."
                      >
                        {formatMarketPrice(modalSignal.entryPrice)}
                      </DetailField>
                      <DetailField
                        label="Take-profit target"
                        hint="Profit objective for this signal."
                      >
                        {formatMarketPrice(modalSignal.targetPrice)}
                      </DetailField>
                      <DetailField
                        label="Stop-loss price"
                        hint="Maximum adverse move before exiting."
                      >
                        {formatMarketPrice(modalSignal.stopLoss)}
                      </DetailField>
                    </div>
                  </section>

                  <section
                    className="min-w-0"
                    aria-label="Market and performance"
                  >
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                      Market &amp; performance
                    </h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2">
                      Live quote from Binance; return reflects your chosen side.
                    </p>
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-700 px-3">
                      <DetailField label="Current market price">
                        <span className="tabular-nums">
                          {formatMarketPrice(modalSignal.currentPrice)}
                        </span>
                      </DetailField>
                      <DetailField label="Signal status">
                        <SignalStatusChip status={modalSignal.status} />
                      </DetailField>
                      <DetailField
                        label="Return (ROI)"
                        hint={
                          modalSignal.status === "OPEN"
                            ? "Unsettled — moves with the live price."
                            : "Locked when the signal closed (target, stop, or expiry)."
                        }
                      >
                        <span className="tabular-nums">
                          {formatRoiHuman(modalSignal)}
                        </span>
                      </DetailField>
                    </div>
                  </section>

                  <section className="min-w-0" aria-label="Schedule">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                      Schedule
                    </h4>
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-700 px-3">
                      <DetailField
                        label="Planned entry time"
                        hint="When this idea was meant to activate."
                      >
                        <ReadableDateBlock iso={modalSignal.entryTime} />
                      </DetailField>
                      <DetailField
                        label="Expires"
                        hint="After this moment, unused signals expire if still open."
                      >
                        <ReadableDateBlock iso={modalSignal.expiryTime} />
                      </DetailField>
                      <DetailField label="Time left on this alert">
                        {formatUntilExpiry(modalSignal.timeRemainingSeconds)}
                      </DetailField>
                      {modalSignal.createdAt ? (
                        <DetailField label="Recorded in app">
                          <ReadableDateBlock iso={modalSignal.createdAt} />
                        </DetailField>
                      ) : null}
                    </div>
                  </section>
                </div>
              ) : null}
            </div>

            {modalSignal ? (
              <div className="flex shrink-0 flex-wrap gap-2 border-t border-zinc-200 bg-zinc-50/90 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <button
                  type="button"
                  className="rounded-md border border-zinc-300 dark:border-zinc-600 px-3 py-2 text-sm font-medium disabled:opacity-50"
                  disabled={statusRefreshing}
                  onClick={() => {
                    void refreshDetailStatus(modalSignal.id);
                  }}
                >
                  {statusRefreshing
                    ? "Refreshing from Binance…"
                    : "Refresh live quote & status"}
                </button>
                <button
                  type="button"
                  className="rounded-md bg-red-600 text-white px-3 py-2 text-sm font-medium"
                  onClick={() => {
                    void deleteSignal(modalSignal.id, modalSignal.symbol);
                  }}
                >
                  Delete this signal
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
