# Trading Signal App

Full-stack app to **create**, **store**, and **track** crypto trading signals against **live Binance spot prices**. Signals move through explicit states (`OPEN` → target / stop-loss / expiry), with **terminal states** persisted so history stays consistent.

---

## Prerequisites

| Requirement    | Notes                                                     |
| -------------- | --------------------------------------------------------- |
| **Node.js**    | **20.9+** (matches Next.js 16)                            |
| **PostgreSQL** | 14+ recommended; any host reachable via TCP               |
| **npm**        | Ships with Node; `pnpm`/`yarn` work if you adapt commands |

Optional: [Docker](https://docs.docker.com/) to run PostgreSQL locally without a manual install.

---

## Setup instructions

1. **Clone and install**

   ```bash
   git clone https://github.com/ankitsharma21598/trading-signal-app.git
   cd trading-signal-app
   npm install
   ```

2. **Environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and set a valid PostgreSQL connection string (see [Database setup](#database-setup) below).

3. **Generate Prisma Client** (required after install or schema changes)

   ```bash
   npx prisma generate
   ```

4. **Apply database schema** — pick one:
   - **Migrations (recommended for teams / production-style workflow)**
     ```bash
     npx prisma migrate dev
     ```
   - **Prototype / quick local DB** (no migration history required)
     ```bash
     npx prisma db push
     ```

5. **Run the app**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

6. **Production build (smoke test)**

   ```bash
   npm run build
   npm run start
   ```

**Lint / types**

```bash
npm run lint
npx tsc --noEmit
```

---

## Database setup

### Connection URL

This project uses **Prisma 7**. The database URL is configured in **`prisma.config.ts`** (loaded from `DATABASE_URL` in `.env`), not in `schema.prisma`’s `datasource` block.

Example `.env`:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE_NAME?schema=public"
```

### Runtime: Prisma + `pg` adapter

`lib/db.ts` instantiates **`PrismaClient` with `@prisma/adapter-pg`** and the `pg` driver. Ensure:

- `DATABASE_URL` is set before the server handles any request that touches the DB.
- The database user can **CREATE** tables (for `migrate dev` / first deploy) or that you run migrations with a privileged user.

### Create an empty database

**Local PostgreSQL**

```bash
createdb trading_signal_app
# or use psql / a GUI to CREATE DATABASE trading_signal_app;
```

**Docker (example)**

```bash
docker run --name trading-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=trading_signal_app -p 5432:5432 -d postgres:16
```

Then set:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/trading_signal_app?schema=public"
```

### Sync schema

| Command                     | Use when                                                                    |
| --------------------------- | --------------------------------------------------------------------------- |
| `npx prisma migrate dev`    | You want versioned migrations under `prisma/migrations/` during development |
| `npx prisma migrate deploy` | CI / production applies existing migrations                                 |
| `npx prisma db push`        | Quick prototype; pushes schema without migration files                      |

After schema changes, always run **`npx prisma generate`** so TypeScript matches the DB.

---

## API documentation

Base URL when running locally: `http://localhost:3000`

All JSON bodies should use **`Content-Type: application/json`**.

Unless noted, errors look like `{ "error": "message" }` with **4xx/5xx** status codes.

### `POST /api/signals`

Creates a signal. Validates direction-specific price rules, expiry vs entry, and **rejects past entry times** (see `lib/signal-validation.ts`).

**Request body**

| Field         | Type                | Description                          |
| ------------- | ------------------- | ------------------------------------ |
| `symbol`      | string              | Binance-style pair, e.g. `"BTCUSDT"` |
| `direction`   | `"BUY"` \| `"SELL"` | Trade side                           |
| `entryPrice`  | number              | Planned entry                        |
| `stopLoss`    | number              | Stop price                           |
| `targetPrice` | number              | Profit target                        |
| `entryTime`   | string (ISO 8601)   | Planned entry datetime               |
| `expiryTime`  | string (ISO 8601)   | Signal expires after this            |

**Validation rules (summary)**

- **BUY:** `stopLoss < entryPrice < targetPrice`
- **SELL:** `targetPrice < entryPrice < stopLoss`
- **Time:** `expiryTime > entryTime`, entry not in the past

**Response**

- **`201`** — `{ "id": "<uuid>" }`
- **`400`** — validation / bad input
- **`500`** — unexpected server error

**Example**

```bash
curl -sS -X POST http://localhost:3000/api/signals \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "BTCUSDT",
    "direction": "BUY",
    "entryPrice": 95000,
    "stopLoss": 90000,
    "targetPrice": 102000,
    "entryTime": "2026-05-02T14:00:00.000Z",
    "expiryTime": "2026-05-10T14:00:00.000Z"
  }'
```

---

### `GET /api/signals`

Returns **all signals** enriched for the UI: batches Binance prices by unique symbol, **re-evaluates and persists** status transitions when rules apply, newest first.

**Response**

- **`200`** — array of **signal view** objects (see shape below)
- **`500`** — e.g. DB or Binance failure

**Signal view shape (JSON)**

Typical fields: `id`, `symbol`, `direction`, `entryPrice`, `stopLoss`, `targetPrice`, `entryTime`, `expiryTime`, `createdAt`, `status`, `realizedRoi`, `currentPrice`, `roi`, `timeRemainingSeconds` (ISO strings for dates, numbers for prices / ROI).

---

### `GET /api/signals/:id`

Loads one signal by UUID, applies **live price + status persistence** logic, returns a single signal view object.

**Response**

- **`200`** — signal view
- **`404`** — `{ "error": "Signal not found" }`
- **`500`** — server error

---

### `DELETE /api/signals/:id`

Deletes a signal row.

**Response**

- **`204`** — empty body on success
- **`404`** — `{ "error": "Signal not found" }`
- **`500`** — server error

---

### `GET /api/signals/:id/status`

Same enrichment as **`GET /api/signals/:id`**: refreshes Binance price, runs **status evaluation**, persists terminal outcomes. Provided as a lightweight “polling status” endpoint for clients that only care about evaluation.

**Response**

- **`200`** — signal view
- **`404`** / **`500`** — same spirit as `:id`

---

### `GET /api/price?symbol=BTCUSDT`

Reads **current spot price** for one symbol via Binance’s public API (proxied server-side).

**Response**

- **`200`** — `{ "symbol": "BTCUSDT", "price": <number> }`
- **`400`** — missing `symbol`
- **`502`** — Binance unreachable or invalid payload

---

## Architecture (overview)

### High-level layers

This app follows a **thin route handler + domain library** split so business rules stay testable and out of HTTP glue code.

```
Browser (React client in app/page.tsx)
    │  fetch(JSON)
    ▼
Next.js App Router Route Handlers  (app/api/**/route.ts)
    │  parse request, map errors to HTTP
    ▼
Services / domain modules  (lib/)
    ├── signal-validation.ts   — input rules & normalization
    ├── signal-logic.ts          — ROI, expiry, target/stop evaluation, persistence of terminal state
    ├── binance.ts               — HTTP client for ticker price
    ├── trading-pairs.ts          — curated UI symbols & display helpers
    └── db.ts                    — Prisma singleton (driver adapter pattern)
         │
         ▼
PostgreSQL  (signals table via Prisma)
```

**Route handlers** stay small: validate or load entities, delegate to **`lib`** functions, return `Response.json`. There is **no separate “controllers” folder** by name, but `app/api` plays that thin role.

### Data and persistence

- **Schema** (`prisma/schema.prisma`): `Signal` maps to table `signals` with snake_case columns and enums for **`SignalDirection`** and **`SignalStatus`**.
- **Prisma Client** uses the **`pg` adapter** (`@prisma/adapter-pg`) as required by Prisma 7’s client initialization in this repo.
- **Connection** URL is centralized in **`prisma.config.ts`** for CLI operations; **`lib/db.ts`** reads `DATABASE_URL` at runtime.

### External integration

- **Binance Spot REST**, e.g. `GET /api/v3/ticker/price?symbol=...`, no API key.
- Implemented in **`lib/binance.ts`**, reused by list/detail/status routes and by **`GET /api/price`** for the create-signal UI quote strip.

### Core business behaviors (conceptual model)

When a route needs a fresh picture of the market:

1. **Load** signal row(s) from PostgreSQL.
2. **Fetch** current price(s) per distinct `symbol`.
3. **Evaluate** lifecycle in **`lib/signal-logic.ts`**:
   - Respect **already-final** statuses (`TARGET_HIT`, `STOPLOSS_HIT`, `EXPIRED`) — no regression.
   - For `OPEN`: apply **buy/sell ladder** vs live price for target vs stop-loss; separately apply **hard expiry**: if clock is past **`expiryTime`** without a prior outcome, **`EXPIRED`** wins without later flipping to hit states.
   - Persist **`realizedRoi`** once a terminal transition occurs (frozen performance vs entry at closure time semantics used in-app).
4. **Project** enriched **view DTO** (includes `currentPrice`, `roi`, countdown fields) via **`toSignalView`**.

This gives **deterministic**, **replayable** status behavior and avoids “fighting” the evaluator on every poll.

### Frontend posture

The main page (`app/page.tsx`) is intentionally **interaction-heavy**:

- Uses **React client components** to submit forms and poll dashboards (e.g. **15s** list refresh).
- Optionally calls granular endpoints (`/:id`, `/:id/status`, `DELETE`) for row actions / modal workflows.
- **Display-only transformations** (pair labels, chips, localized dates, money formatting) live next to presentation to avoid over-coupling the API contract to typography.

Together, these choices keep **HTTP contracts stable**, isolate **financial rules**, and make it obvious where to extend (e.g. auth, alerting, websocket prices) without rewriting the evaluator.
