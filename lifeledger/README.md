# LifeLedger (CSE471 · Group 06)

Personal financial planning web app for Bangladesh. Next.js 16 (TypeScript, App Router REST route handlers) · Prisma 7 · PostgreSQL · Tailwind · Recharts.

**Module 1 is complete for all four members** (DB-backed CRUD, zod-validated + role-checked REST APIs, working screens, unit-tested rules):

| Member | Module 1 feature | Screens | APIs |
|---|---|---|---|
| 1 · Farhan | Smart Income & Expense Tracker | `/transactions` | `/api/wallets[/:id]`, `/api/transactions`, `/api/recurring[/:id]`, `/api/categories`, `/api/categorize`, `/api/category-rules`, `/api/tracker/summary`, `/api/cron/recurring` |
| 2 · Nafis | Life-Stage Onboarding & Financial Assessment | `/onboarding` (7-step wizard, live snapshot, versions + compare) | `/api/assessment[/:version[/submit]]`, `/api/assessment/{versions,classify,compare}` |
| 3 · Taufiqur | Emergency Fund & Cash-Runway Analyzer + Resilience Score | `/emergency-fund` | `/api/emergency-fund` (+ `/runway`, `/contributions`, `/auto-transfer`, `/explain`), `/api/resilience[/snapshots]`, `/api/cron/resilience` |
| 4 · Shifat | Counsellor & Emergency Help Directory, Booking & Community Forum | `/counsellors`, `/emergency-help`, `/community[/:id]`, bookings on `/sessions`, `/counsellor` (desk), `/admin` | `/api/counsellors[/:id]`, `/api/bookings` (+ `/earliest`, `/:id/respond`, `/:id/proposal`, `/:id/complete`, `/:id/cancel`, `/:id/review`), `/api/counsellor/{listing,availability,leaves}`, `/api/emergency-help[/:id]`, `/api/forum/{posts,votes,replies}`, `/api/admin/{counsellors,forum-reports}` |

**Module 2 is complete for all four members:**

| Member | Module 2 feature | Screens | APIs |
|---|---|---|---|
| 1 · Farhan | Recurring Bills & Payment Calendar (Google Calendar) + Big-Event Countdown | `/bills` | `/api/bills`, `/api/events`, `/api/calendar` |
| 2 · Nafis | Budget & Festival Planner + Overspend Rebalancer + Festival Shield | `/budget[?month=YYYY-MM]` | `/api/budgets[/:month]` (+ `/regenerate`, `/lines/:lineId`, `/rebalance`, `/trade-off`, `/surplus`), `/api/budget-templates`, `/api/catch-ups[/:id/save]`, `/api/festivals[/:id]` (+ `/bonus`, `/top-up`), `/api/festival-templates` |
| 3 · Taufiqur | Shock Simulator + Analytical Results + Recovery Planner | `/shock-simulator[?id=]` | `/api/shock/simulate`, `/api/shock/scenarios[/:id]`, `/api/shock/compare?ids=`, `/api/recovery` (+ `/:id/restore`, `/:id/stop`, `/tasks/:taskId`) |
| 4 · Shifat | Paid Consultations & Action Plans (SSLCommerz + Google Meet) | `/sessions[?id=]`, `/mock-sslcommerz` (offline gateway), `/receipts/:tranId`, `/counsellor/sessions/:id`, `/counsellor/earnings`, commission on `/admin` | `/api/bookings/:id/{pay,share,notes,follow-up,tasks}`, `/api/tasks/:id`, `/api/share-grants/:id[/summary]`, `/api/payments/sslcommerz/{ipn,return}`, `/api/receipts/:tranId`, `/api/counsellor/earnings`, `/api/admin/settings` |

**Help & support (shared common workflow):** Help Center `/help` (search and topics over database articles, each role sees its own guides, "Was this helpful?") and `/help/:slug`; support requests `/support[?new=1]` and `/support/:id` (users and counsellors ask, admins answer; suggested articles while typing; priority and a promised reply time in support hours Sun–Thu 9–5, `modules/support/rules.ts`; the person is emailed when staff reply); admin `/admin/support` (queue, high priority and overdue first) and `/admin/help` (article CRUD). APIs: `/api/help/articles[/:slug[/vote]]`, `/api/help/suggest`, `/api/support/tickets[/:id[/messages]]`, `/api/admin/support/tickets`, `/api/admin/help/articles[/:id]`.

Also built: sign-up (`/signup`, `/api/auth/register`, user or counsellor application) and role-based routing (users → the money app, counsellors → `/counsellor`, admins → `/admin`). With `PAYMENT_MODE=mock` (default) "Pay with SSLCommerz" opens `/mock-sslcommerz`, which posts back exactly like the real gateway; set `PAYMENT_MODE=sandbox` and the `SSLCZ_*` keys for the real sandbox.

## Run it

```bash
npm install
```

Start PostgreSQL on port 5433. Either Docker:

```bash
docker run -d --name lifeledger-db -e POSTGRES_USER=lifeledger -e POSTGRES_PASSWORD=lifeledger -e POSTGRES_DB=lifeledger -p 5433:5432 postgres:18
```

or, on this machine, the local cluster in `.pgdata` (made with the installed PostgreSQL 18):

```bash
"/c/Program Files/PostgreSQL/18/bin/pg_ctl.exe" -D .pgdata -o "-p 5433" -l .pgdata/server.log start
```

Copy `.env.example` to `.env` (set `DATABASE_URL`), then:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:1430 (port = last four digits of 22301430). Demo logins (password in `prisma/seed.ts`): `rafi@` / `mim@` / `karim@lifeledger.test` (users), `counsellor@` (verified counsellor MD Farhan), `sadia@` (counsellor awaiting verification), `admin@lifeledger.test`. `SIM_TIME` in `.env` pins "today" to Mon 9 Nov 2026 so the numbers match the Figma screens.

## Check it

```bash
npm test
npm run typecheck
npm run lint
npm run lint:layers   # layer rules (.dependency-cruiser.cjs): imports only point down, modules talk through service.ts
```

GitHub Actions (`.github/workflows/ci.yml` at the repo root) runs all four on every push, plus a job that applies every migration and runs the seed on a fresh Postgres. Everything runs all-mock, with no API keys.

Postman: import `postman/LifeLedger-Tracker-Bills.postman_collection.json`, set the `demoPassword` and `cronSecret` variables, run **Login** first.

## Layout

- `src/app/api/**/route.ts` — REST endpoints (auth → zod validation → service)
- `src/server/modules/<module>/` — `rules.ts` (pure maths, unit-tested), `repo.ts` (Prisma), `service.ts` (the module's public functions), `schemas.ts` (zod)
- `src/server/core` — money (integer paisa, ৳ lakh formatting), Dhaka time, HTTP helpers, tokens
- `src/server/infra` — Prisma client, event bus, Google Calendar adapter (`CALENDAR_MODE=mock|google`), "Continue with Google" sign-in (`infra/sso`, `SSO_MODE=mock|google`; the mock is the `/mock-google` page and is off in production), SSLCommerz adapter (`PAYMENT_MODE=mock|sandbox`), NewsData.io adapter (`NEWS_MODE=mock|live`; saved in `NewsArticle` by `engine/insights` and refreshed by `/api/cron/news` at 05:00)
- `src/server/ai/explain.ts` + `ai/claude.ts` — "Explain this" (`CLAUDE_MODE=mock|live`): `engine/insights/explain-rules.ts` analyses 6 months of history (average, lowest/highest month, least-squares trend, same-day-of-month projection); Claude only rewords those facts, its text is rejected if it uses any ৳/% not in the facts, and the rule-based text is shown offline or on any failure. Saved per item + facts hash in `Explanation`.
- `src/server/modules/ml` — machine learning for the Cash-Flow dashboard (Member 1): `dataset.ts` generates 1,200 synthetic Bangladeshi households × 24 months (28,800 rows in `MlHousehold`/`MlHouseholdMonth`), calibrated to BBS HIES 2022 (income ৳32,422, urban ৳45,757, rural ৳26,163, consumption ৳31,500, food 45.8%); `rules.ts` holds a ridge-regression spending forecast (this month + next), a logistic-regression overspend risk and a k-nearest-neighbours "households like you" comparison. `train()` fits on 80% of households and tests on the other 20% (forecast error 9.5% vs 15.7% for a 3-month average; risk AUC 0.76); weights + results live in `MlModel`. Retrain: `/api/cron/ml-train` (weekly), `POST /api/ml/train` (admin, also a button on /admin/reference) or the seed. Read: `GET /api/ml/insight`, `GET /api/ml/model`. Results feed the dashboard card, Things to Know (risk ≥ 50%), the PEER suggestion, "Explain this" and the assistant snapshot.
- `vercel.json` — Vercel Cron: recurring entries daily 00:10 Dhaka, resilience snapshot monthly
- `prisma/schema.prisma`, `prisma/seed.ts` — database schema and demo data
