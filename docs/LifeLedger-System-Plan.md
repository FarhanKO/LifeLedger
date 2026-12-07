# LifeLedger: System Plan

**CSE471 · Group 06 · Lab Section 09 · Fall 2026**
Personal Financial Planning & Resilience Platform

| # | ID | Member |
|---|---|---|
| 1 | 22301430 | MD Farhan |
| 2 | 23101444 | Nafis Imtiaz Fuad |
| 3 | 23101373 | Taufiqur Rahman |
| 4 | 21201213 | Shifat Sharif |

Sources: *CSE471 Project G6.pdf* (the brief) and *LifeLedger – Functional Requirements.pdf* (submitted 11/02/2026). The architecture follows **KhataPilot**'s pattern (`Downloads/KhataPilot/docs/ARCHITECTURE.md`), adapted to the stack the requirements document fixes: Next.js + TypeScript + Prisma + PostgreSQL.

---

## 1. What we are building

LifeLedger is a financial co-pilot for people in Bangladesh, from a first-time earner on ৳35,000 a month to a family that supports children and parents. It works in five stages:

1. It learns the person's life (onboarding).
2. It tracks their money flow.
3. It builds a personal plan.
4. It runs emergencies before they happen.
5. It re-plans when life changes.

There are three roles: **User**, **Financial Counsellor** (verified, and the only source of personal advice) and **Admin**.

---

## 2. Feature analysis

### 2.1 Who owns what

Each member owns one feature in Module 1, one in Module 2 and two in Module 3. The **first two** features (Module 1 + Module 2) are the ones designed in Figma for the first task.

| Member | Module 1 | Module 2 | Module 3 (a) | Module 3 (b) |
|---|---|---|---|---|
| **1 · MD Farhan** | Smart Income & Expense Tracker | Recurring Bills & Payment Calendar (Google Calendar) + Big-Event Countdown | Debt Manager & Dhar-Dena (IOU) Ledger + Lending Trust Score | Cash-Flow Analysis & Financial Health Dashboard |
| **2 · Nafis Imtiaz Fuad** | Life-Stage Onboarding & Financial Assessment | Personalized Budget & Festival Planner + Overspend Rebalancer + Festival Shield | Savings Goal Planner | AI Money Assistant (Gemini) |
| **3 · Taufiqur Rahman** | Emergency Fund & Cash-Runway Analyzer + Resilience Score | Financial Shock Simulator + Analytical Results + Recovery Planner | Tax Rebate & Investment Planner + Grow Your Money + Where to Invest | Financial Risk Alerts (Resend + Web Push) |
| **4 · Shifat Sharif** | Counsellor & Emergency Help Directory, Booking & Community Forum | Paid Consultations & Action Plans (SSLCommerz + Google Meet) | Household Collaboration & Remittance Tracker | Life-Event Financial Planner & Adaptive Re-Planning |
| **Shared (all)** | Registration & Login · Account Profile & Settings · Admin RBAC & reference data · **Insights Engine** (Safe to Spend, Things to Know, Suggestions, Claude explanation layer, News & Reads) | | | |

### 2.2 How the features feed each other

The **tracker is the hub**: almost every feature writes money through it or reads from it. **Onboarding sets the context** (life stage) that the other modules use as their defaults. The **Insights Engine sits on top** and turns everything into cards.

```mermaid
flowchart LR
  ONB[Onboarding<br/>life stage + snapshot] -->|defaults| BUD[Budget & Festival]
  ONB -->|dependents, income type| EF[Emergency Fund<br/>& Runway]
  ONB -->|defaults| SHK[Shock Simulator]
  ONB -->|starter questions| AI[AI Assistant]

  BILL[Bills & Calendar] -->|mark paid| TRK[(Income & Expense<br/>Tracker)]
  DEBT[Debt & IOU] -->|payment| TRK
  DEBT -->|installments| BILL
  GOAL[Savings Goals] -->|contribution| TRK
  HH[Household & Remittance] -->|my share / inflow| TRK

  TRK -->|actuals| BUD
  TRK -->|essentials| EF
  TRK --> CF[Cash-Flow Dashboard]
  TRK -->|real-time check| ALR[Risk Alerts]

  EF -->|target = first goal| GOAL
  EF -->|resilience| CF
  DEBT -->|DTI| EF
  SHK -->|recovery plan| HELP[Emergency Help Directory]
  DIR[Counsellor Directory & Booking] -->|accepted booking| PAY[Paid Consultations]
  LIFE[Life-Event Planner] -->|event confirmed| ONB

  CF --- ENG{{Insights Engine}}
  ENG -->|snapshot| AI
```

### 2.3 Build these shared foundations first (Sprint 0)

Every feature depends on these pieces, so they are built together before Module 1:

- **Core:** money (`৳` with lakh grouping, integer paisa), Asia/Dhaka clock with a simulated "now" for demos, ids, masking.
- **Data and auth:** the Prisma base schema (User, Role, Wallet, Category, reference data), and Auth.js with email/password and Google, three role dashboards and RBAC middleware.
- **UI:** the app shell (sidebar, top bar, cards, chips, buttons, chart wrappers) built from the Figma file.
- **Plumbing:**
  - an in-process **event bus** (`transaction.recorded`, `bill.paid`, …);
  - the job runner (Vercel Cron routes);
  - **mock adapters** for every external API, so the app runs with no keys;
  - the Insights Engine skeleton: interfaces, plus Safe to Spend v0;
  - CI with the architecture test.

### 2.4 Decisions on points the requirements leave open

| Topic | Decision |
|---|---|
| Income entries and the five buckets | Buckets apply to outflows. Inflows carry an `Income` type with a source (salary, freelance, remittance, festival bonus…). |
| Money type | Integer **paisa** in `BigInt` columns, handled only through `core/money.ts`. No floats anywhere. |
| Peer (IOU) debt | Kept out of debt-to-income (DTI). Repayments still count in cash flow. Money lent out is a receivable, not liquid savings. |
| Who computes numbers | Only the rule engine and module `rules.ts` functions. Claude and Gemini receive finished numbers and only write text. |
| Counsellor data access | Read-only summaries of only the sections the user picked, through a time-boxed `ShareGrant`. Every view is logged. |
| Irregular income | The budget and the runway use a **safe baseline**: the lowest monthly income of the last 6 months. |
| Dates | Stored in UTC, shown in Asia/Dhaka. Weeks start on Sunday. Fiscal year runs July to June for tax. |

---

## 3. Architecture: a layered modular monolith with an engine in the middle (the KhataPilot pattern)

### 3.1 The rule everything else serves

> **The AI never invents numbers and never touches data.** Every figure, alert and suggestion comes from deterministic rules over the user's own records. Claude and Gemini only see a privacy-safe snapshot (no names, no account numbers) and only return text, which is schema-validated. If they are down, template text appears and the app keeps working.

In KhataPilot, the LLM proposes and the **guard** decides. In LifeLedger, the **Insights Engine & Policy** layer plays the guard's role: it computes the facts, decides what is shown, and enforces consent (counsellor share grants, household visibility).

### 3.2 Layers (dependencies only point down)

| Layer | KhataPilot | LifeLedger package | Owns | May import |
|---|---|---|---|---|
| L5 Interface | `app.interface` | `src/app/**` (pages, `api/**` route handlers, `api/cron/**`, `api/webhooks/**`) | Routes, auth session, RBAC check, zod input validation, server actions | the public `index.ts` of the layers below |
| L4 AI | `app.agent` | `src/server/ai` | Gemini assistant (threads, guardrails, daily cap, counsellor handoff), Claude explainer, prompts, output schemas, providers `live·mock` | `core` and **only `engine/api`** (snapshot DTOs) |
| L3 Engine & Policy | `app.guard` | `src/server/engine` | Insights: Safe to Spend, Things-to-Know detectors, suggestion rules, ranking + feedback weights, snapshot builder. Policy: RBAC, ShareGrant consent, household visibility. Audit | modules (services), infra, core |
| L2 Modules | `app.modules.*` | `src/server/modules/*` | Business logic and tables, one folder per feature | other modules' `service.ts` only, infra, core |
| L1 Infra | `app.infra` | `src/server/infra` | Prisma client, external clients + mock twins, event bus, job runner, push, file storage, hash-chained audit store | core |
| L0 Core | `app.core` | `src/server/core` | money, clock, ids, masking, errors, shared zod primitives | nothing |

`src/server/container.ts` is the **composition root**, the only file that imports across every layer. It wires the real or mock adapters and gives the engine its `Explainer` port, which Claude implements. That is the dependency inversion KhataPilot uses for its `GuardPort`.

```mermaid
flowchart TB
  subgraph L5["L5 · Interface (src/app)"]
    pages["User / Counsellor / Admin pages"]
    api["REST route handlers /api/*"]
    cron["Cron routes /api/cron/*"]
    hooks["Webhooks: SSLCommerz IPN, Resend"]
  end
  subgraph L4["L4 · AI (src/server/ai)"]
    gem["Gemini Money Assistant"]
    cla["Claude Explainer"]
  end
  subgraph L3["L3 · Engine & Policy (src/server/engine)"]
    ins["Insights: Safe to Spend · Things to Know · Suggestions · ranking"]
    snap["Privacy-safe snapshot builder"]
    pol["Policy: RBAC · ShareGrant · household visibility"]
    aud["Audit writer"]
  end
  subgraph L2["L2 · Modules (src/server/modules)"]
    m1["tracker · bills · debt · cashflow"]
    m2["onboarding · budget · goals · assistant-data"]
    m3["emergency · shock · tax · alerts"]
    m4["counsellors · consultations · household · lifeevents"]
    adm["account · admin · refdata · news"]
  end
  subgraph L1["L1 · Infra (src/server/infra)"]
    db[("PostgreSQL (Neon) via Prisma")]
    ext["Clients: Claude · Gemini · GCal · SSLCommerz · Resend · NewsData · FX (+ mocks)"]
    bus["Event bus · jobs · web push"]
    log[("Hash-chained audit log")]
  end
  subgraph L0["L0 · Core (src/server/core)"]
    core["money · clock · ids · masking · errors"]
  end
  L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

### 3.3 Folder structure

```
lifeledger/
├─ prisma/            schema.prisma (one section per module), migrations/, seed.ts (demo personas)
├─ src/
│  ├─ app/            L5: (auth)/, (user)/, (counsellor)/, (admin)/, api/**, api/cron/**, api/webhooks/**
│  ├─ components/     UI kit from Figma: Sidebar, TopBar, Card, KpiTile, Chip, Button, ProgressBar, charts/
│  ├─ features/       client UI per feature (mirrors server modules): tracker/, bills/, budget/ …
│  └─ server/
│     ├─ core/        L0
│     ├─ infra/       L1: db.ts, bus.ts, jobs.ts, audit.ts, clients/{claude,gemini,gcal,sslcommerz,resend,newsdata,fx}/{live,mock}.ts
│     ├─ modules/     L2: <module>/{service.ts, rules.ts, repo.ts, schemas.ts, events.ts, *.test.ts}
│     ├─ engine/      L3: insights/, policy/, snapshot.ts, api.ts
│     ├─ ai/          L4: assistant/, explainer/, prompts/, schemas/, providers/
│     └─ container.ts composition root
├─ tests/  architecture/ (dependency-cruiser), e2e/ (Playwright), integration/
├─ evidence/          test, e2e and architecture reports exported for the demo (as in KhataPilot)
└─ docs/              ARCHITECTURE.md, DECISIONS.md, DEMO_SCRIPT.md, PROGRESS.md
```

Every module has the same shape:

- `rules.ts`: **pure** functions that do all the maths (EF target, runway, resilience, amortization, avalanche/snowball, trust score, tax slabs, splits, inflation). Unit-tested.
- `repo.ts`: Prisma access. Private to the module.
- `service.ts`: the module's only public door.
- `events.ts`: the events it emits and handles.

### 3.4 Rules enforced by tests (CI fails if broken)

`tests/architecture/.dependency-cruiser.cjs` enforces these rules, in the same spirit as KhataPilot's `test_layers.py`:

1. **No upward imports.** `core` imports nothing in the app, `infra` imports only `core`, and so on up the stack.
2. **The AI cannot act.** `server/ai/**` must not import `@prisma/client`, `infra/db`, any `modules/**`, or the engine except `engine/api.ts`.
3. **Modules own their data.** Another module's `repo.ts`, `schemas.ts` or Prisma models can't be imported. Only its `service.ts` can.
4. **Consent is the only path to shared data.** Counsellor-facing summaries are read only through `engine/policy/share.ts`, which checks a live `ShareGrant` and logs the view.
5. **Server code stays on the server.** `src/components` and `src/features` can't import `src/server/**`; the `server-only` package enforces this.

### 3.5 Modules

| Module | Owner | Main tables | Emits → consumed by |
|---|---|---|---|
| `tracker` | Farhan | Wallet, Transaction, Category, CategoryRule, RecurringRule, ImportBatch | `transaction.recorded` → budget, alerts, insights, cashflow |
| `bills` | Farhan | Bill, BillOccurrence, BigEvent, CalendarLink | `bill.paid` → tracker; installments from debt |
| `debt` | Farhan | Debt, Installment, IouEntry, Contact, TrustSnapshot | `debt.changed` → emergency (DTI), alerts |
| `cashflow` | Farhan | (read-only aggregator; caches MonthlyFlow) | — |
| `onboarding` | Nafis | Assessment, AssessmentVersion, Dependent, Asset, LifeStage | `lifestage.changed` → budget, emergency, shock, ai |
| `budget` | Nafis | Budget, BudgetLine, Rebalance, CatchUpPlan, FestivalVault, FestivalPlan | `budget.overrun` → alerts |
| `goals` | Nafis | Goal, Contribution, Milestone | `goal.behind` → alerts |
| `assistant` | Nafis | ChatThread, ChatMessage, UsageCounter | — |
| `emergency` | Taufiqur | EfTarget, RunwaySnapshot, ResilienceSnapshot | `ef.target_changed` → goals |
| `shock` | Taufiqur | Scenario, Shock, SimulationResult, RecoveryPlan, RecoveryChecklist | — |
| `tax` | Taufiqur | TaxProfile, TaxYearCalc, RiskProfile, Investment, Provider (ref) | — |
| `alerts` | Taufiqur | Alert, AlertPreference, PushSubscription, EmailDelivery | — |
| `counsellors` | Shifat | CounsellorProfile, Credential, Availability, Leave, Booking, Review, HelpEntry, ForumPost, Reply, Vote, Report | `booking.accepted` → consultations |
| `consultations` | Shifat | Payment, Refund, ShareGrant, AccessLog, SessionNote, ActionPlan, ActionTask, FollowUp | `payment.validated` → bills (Meet event) |
| `household` | Shifat | Household, Member, SharedExpense, Split, Settlement, SharedGoal, Remittance, ActivityItem | `share.recorded` → tracker |
| `lifeevents` | Shifat | LifeEventPlan, CostComponent, EventTemplate (ref) | `lifeevent.confirmed` → onboarding |
| `account` / `admin` / `refdata` / `news` | shared | User, Session, CounsellorApplication, reference tables, NewsItem | — |

### 3.6 The Insights Engine (the "guard" of LifeLedger)

**The pipeline**, run on a schedule and whenever an event arrives:

1. **Collect facts** from module services: income received, bills due before payday, planned savings, protected essentials, budgets, goals, debts, runway.
2. **Safe to Spend** = income received − fixed bills due before the next payday − planned savings and goal contributions − protected essentials budget.
3. **Things to Know detectors:**
   - a bill more than 25% above its 3-month average;
   - a large payment due within 7 days;
   - a goal falling behind;
   - a festival less than 30 days away;
   - news items matched to the user's profile tags.
4. **Suggestion rules.** Each one produces a candidate with an impact in ৳: trim an over-budget category, move idle cash above the emergency fund into an FDR, pay extra on the highest-interest loan, and so on.
5. **Rank** candidates by impact × urgency × feedback weight, and show the **top three**. Each one can be accepted, dismissed or questioned. Every response updates the weights.
6. **Explain.** The engine sends a privacy-safe summary to Claude, which returns **JSON validated against a fixed schema**. If the reply fails validation or Claude is down, template text is used. Every card is labelled *Educational*.
7. **Cache** the results per user, so the dashboard reads them and never recalculates.

### 3.7 Consent, privacy and audit

- **Counsellor access:** `ShareGrant { sections[], expiresAt, revokedAt }`. Each counsellor view writes an `AccessLog` row and an audit entry.
- **Household visibility:** personal items are private by default. Members choose exactly which items the household can see.
- **Audit log:** append-only and hash-chained, as in KhataPilot. Each entry stores the previous entry's hash. It covers consent grants and revocations, counsellor views, payments and refunds, admin approvals and suspensions, and life-stage changes. An admin page offers "Verify chain".
- **Data sent to the AI:** amounts and categories only; no names, phone numbers or account numbers. Masking lives in `core/masking.ts`.

### 3.8 External integrations (each has a mock twin)

| Integration | Used by | Env switch | Mock behaviour |
|---|---|---|---|
| Anthropic Claude | engine explainer | `AI_MODE=mock\|live` | Template text from the same structured input |
| Google Gemini | assistant | `AI_MODE` | Canned answers built from the snapshot |
| Google Calendar (+ Meet) | bills, debt installments, consultations | `CALENDAR_MODE=mock\|google` | Stores events locally, returns a fake event id and Meet link |
| SSLCommerz (sandbox) | consultations | `PAYMENT_MODE=mock\|sandbox` | Simulated success, failure and IPN callbacks |
| Resend + Web Push | alerts | `EMAIL_MODE=mock\|resend` | Writes to an outbox table; fake delivery webhooks |
| NewsData.io + RSS | news | `NEWS_MODE=fixture\|live` | Fixture articles |
| ExchangeRate API | remittance | `FX_MODE=fixture\|live` | Fixed daily rates |

CI and local tests run in **all-mock mode**: no keys and no network, as in KhataPilot's `LLM_MODE=mock`.

### 3.9 Three key request lifecycles

**Add an expense (Module 1, tracker):**

```mermaid
sequenceDiagram
  participant U as User
  participant R as /api/transactions
  participant T as tracker.service
  participant B as event bus
  participant A as alerts / budget / insights
  U->>R: POST {amount, wallet, note:"Pathao"}
  R->>T: record(cmd) (zod-validated, user from session)
  T->>T: categorize (CategoryRule "Pathao" → Transport), bucket = Essentials
  T->>T: update wallet balance (same DB transaction)
  T-->>B: transaction.recorded
  B-->>A: real-time risk check · budget actuals · recompute Safe to Spend
  R-->>U: 201 + updated wallet + any alert
```

**Pay a bill (Module 2, bills + Google Calendar):** `bills.markPaid` calls `tracker.record` (the expense and wallet balance update) and emits `bill.paid`. The calendar adapter then updates the stored event id; an edit updates the event and a delete removes it.

**Booking → payment → session → shared summary (Module 1 → 2, counsellors + consultations):**

1. **Pending:** the user requests a slot. The slot is locked by a unique `(counsellorId, start)` index, so it can't be double-booked.
2. **Awaiting Payment:** the counsellor accepts.
3. **Confirmed:**
   - The user pays through SSLCommerz.
   - The IPN and the validation API both confirm the payment. Only then does the booking become Confirmed.
   - The calendar adapter creates the event with Meet conference data.
4. **Before the session:** the user creates a ShareGrant. The counsellor sees a read-only summary.
5. **Completed:** the counsellor writes notes and an action plan, and may propose a follow-up.
6. **Cancellation:** a cancellation at least 12 hours before the session triggers the SSLCommerz refund API.

### 3.10 Scheduled jobs (Vercel Cron → `/api/cron/*`, protected by `CRON_SECRET`)

| Job | When | Does |
|---|---|---|
| `recurring` | daily 00:10 | Posts recurring income and expenses due today |
| `risk-scan` | daily 07:00 | Runs all alert detectors; emails critical alerts |
| `insights` | daily 06:30 | Rebuilds Safe to Spend, Things to Know and Suggestions |
| `news` | daily 05:00 | Fetches NewsData and RSS, tags items, matches them to profiles |
| `share-expiry` | hourly | Expires ShareGrants |
| `resilience` | 1st of month | Stores resilience and runway snapshots |
| `digest` | Friday 09:00 | Sends the weekly email digest to users who opted in |

### 3.11 Demo and evidence (copied from KhataPilot)

- `SIM_TIME` env pins "today" (for example, 2026-11-09) so every demo shows the same numbers.
- `prisma/seed.ts` loads three personas:
  - **Rafi**, a freelancer who supports his parents;
  - **the Karim family**, with children and rent;
  - **Mim**, a student and first-time earner.
- `scripts/demo-run.ts` plays each module's demo journey through the real API and writes `evidence/`.

---

## 4. UI/UX system (from the reference file, adjusted for LifeLedger)

**Kept from the reference** ("Personal finance Dashboard UI"):

- the calm periwinkle surfaces on white;
- large rounded cards (radius 32 outer, 20 inner);
- black line charts with light dashed guides;
- a soft left sidebar with a pill for the active item;
- a rounded search bar;
- lots of whitespace.

**Changed, and why:**

| Change | Reason |
|---|---|
| Added semantic status colours: green on track, amber at risk, red critical, blue info | LifeLedger communicates risk; the reference is almost monochrome. |
| ৳ with lakh grouping (৳2,00,000) | The Bangladeshi convention. |
| Replaced the reference's credit-card hero with **wallet cards** (Cash, bKash, Nagad, Bank) | That is how money is actually held here. |
| Compact profile block with a **life-stage chip**; nav grouped by stage (Money, Prepare, Help) | Ten features need a clear way through the app. |
| AI text carries an *Educational* label and an "Explain this" link; counsellor answers carry a **Verified** badge | The requirement separates system suggestions from professional advice. |
| Onboarding is a focused wizard with no sidebar, and its live snapshot updates as the user answers | Fewer distractions while the user is filling in a long form. |

**Design tokens**

| Token | Value | Use |
|---|---|---|
| `bg/canvas` | `#FFFFFF` | page |
| `bg/sidebar` | `#F1F4FA` | sidebar |
| `surface/card` | `#F1F4FA` | outer cards |
| `surface/raised` | `#FFFFFF` | inner cards, inputs |
| `surface/active` | `#DCE6FA` | active nav item, selected tab |
| `surface/hero` | `#D6E2FB → #E8EFFD` | highlight card gradient |
| `text/primary` | `#1A1D29` | headings, numbers |
| `text/secondary` | `#7C8295` | labels |
| `text/muted` | `#A5ABBD` | hints, axis labels |
| `border` | `#E3E8F2` | dividers |
| `ink` | `#14161F` | primary buttons, chart lines, progress |
| `green / green-bg` | `#16A34A / #DCF5E5` | on track, income |
| `amber / amber-bg` | `#D97706 / #FDF0D5` | at risk, due soon |
| `red / red-bg` | `#E5484D / #FDE4E4` | critical, overdue, expense |
| `blue / blue-bg` | `#3B6FE0 / #DCE6FA` | info, links |

- **Type:** Plus Jakarta Sans. Display 40 Bold · H1 28 Bold · H2 20 SemiBold · H3 16 SemiBold · Body 14 Regular/Medium · Small 12 · Caption 11 Medium caps.
- **Layout:** desktop 1440 wide; sidebar 296; content 1048 with 48 px gutters; 24 px grid gap. Mobile-first in Tailwind: below 1024 px the sidebar becomes a bottom tab bar and the right-hand columns stack.
- **Components** (in the Figma file as reusable components): Sidebar (one variant per active page), TopBar, Button (Primary, Secondary, Ghost), Chip (Neutral, Green, Amber, Red, Blue). Built in code as `src/components/*`.

---

## 5. Delivery plan

| Phase | Farhan | Nafis | Taufiqur | Shifat |
|---|---|---|---|---|
| **Sprint 0 · Foundation** | repo, architecture + dependency-cruiser, core money/clock, CI, app shell | Auth.js (email + Google), account settings, role dashboards | Insights Engine skeleton, event bus, cron runner, mock adapters | admin RBAC, counsellor applications, reference-data CRUD, seed data |
| **Module 1** | Smart Income & Expense Tracker (wallets, CSV import, learning categorizer) | Life-Stage Onboarding & Assessment (versioned snapshots) | Emergency Fund, Runway & Resilience Score | Counsellor Directory, Booking, Emergency Help, Forum |
| **Module 2** | Bills & Payment Calendar + Google Calendar sync, Big-Event Countdown | Budget & Festival Planner, Overspend Rebalancer, Festival Shield | Shock Simulator, analytics, Recovery Planner | Paid Consultations (SSLCommerz), Meet, ShareGrant, Action Plans |
| **Module 3** | Debt & IOU Ledger, Trust Score · Cash-Flow & Health Dashboard | Savings Goals · AI Money Assistant (Gemini) | Tax Rebate & Investment Planner · Risk Alerts (Resend, Push) | Household & Remittance · Life-Event Planner & Re-planning |
| **Hardening** | dashboard integration, end-to-end tests, `evidence/` | Claude explainer copy (Bangla/English) | load, quiet hours and alert tuning | demo script, payment and refund edge cases |

**Way of working**

- **Jira:** one epic per feature, stories per sub-feature. Branches are named `feat/LL-<id>-<slug>`; merges go through a PR with one reviewer. CI runs lint, typecheck, Vitest, dependency-cruiser and the build.
- **Definition of done:**
  - the rules are unit-tested (every worked example in the requirements becomes a test case, e.g. 3 + 2 + 3 = 8 months = ৳2,00,000; the ৳60,000 card at 24% with +৳2,000/month);
  - the API is zod-validated and checked against RBAC;
  - the UI matches the Figma frame at 1440 and 375 widths;
  - empty, loading and error states exist;
  - the feature works in all-mock mode.

---

## 6. First task: 8 Figma frames (first two features per member)

Common workflows (login, sign-up, forgot password, profile management) are excluded, as the task requires. Each frame is 1440 × 1024 and uses the shared components.

| # | Member | Feature | What the frame shows |
|---|---|---|---|
| 1 | Farhan | Smart Income & Expense Tracker | Wallet balances (Cash/bKash/Nagad/Bank), the month's 5-bucket split, search + filters (date, category, bucket, wallet), transaction table with bucket chips and payment methods, recurring markers, a "learned rule" (Pathao → Transport), quick-add form, CSV import with column mapping and duplicate detection |
| 2 | Farhan | Recurring Bills & Payment Calendar | Month calendar with paid/due/overdue bills and a big event, Upcoming 30 Days list with *Mark paid*, bill-to-balance warning, Google Calendar sync status (popup 1 day before, email 3 days before), Big-Event Countdown with a weekly set-aside plan |
| 3 | Nafis | Life-Stage Onboarding & Financial Assessment | 7-step wizard (step 3: household & dependents), dependents counters, live Financial Snapshot (life stage re-evaluated, net worth, committed expenses, free cash flow, dependency load, top 3 priorities), snapshot versions |
| 4 | Nafis | Personalized Budget & Festival Planner | Budget built in priority order (fixed → essentials → emergency → debt → goals → discretionary) with budget-vs-actual bars and non-negotiable locks, Overspend Rebalancer (daily allowance, 3-month catch-up), trade-off slider, Festival Shield vault + hangover guardrail |
| 5 | Taufiqur | Emergency Fund & Cash-Runway Analyzer | Personal EF target formula (3 + dependents + irregular income), gap + monthly saving needed, runway under 3 income cases, Resilience Score gauge with weighted factors, trend, and the single best action |
| 6 | Taufiqur | Financial Shock Simulator & Recovery Planner | Combined shocks (job loss + hospital bill), KPI cards (cash-out month, lowest balance, runway, shortfall, goals delayed, score before/after), 12-month balance chart with safe-zone line, waterfall, sensitivity, Recovery Planner tiers + Recovery Mode |
| 7 | Shifat | Counsellor Directory, Booking & Forum | Filters (specialization, language, fee, rating, date), Smart Match, counsellor cards with credentials, ratings and fees, slot booking with unavailable slots and topic/note, emergency help strip, forum highlight with Verified Counsellor badge |
| 8 | Shifat | Paid Consultations & Action Plans | Booking status timeline, SSLCommerz payment (bKash/Nagad/Card) + receipt, Google Meet session, data-sharing consent with expiry, revoke and access log, counsellor action plan with progress, proposed paid follow-up |

**Figma file:** [LifeLedger — Feature Screens (CSE471 G6)](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH)

- **Design System** section: 23 colour variables, 14 text styles, 71 lucide icon components, and the Button, Chip, NavItem, TopBar and Sidebar components.
- **Member 1 · MD Farhan:** [01 Tracker](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-670) · [02 Bills & Calendar](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-671)
- **Member 2 · Nafis Imtiaz Fuad:** [03 Onboarding](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-675) · [04 Budget & Festival](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-676)
- **Member 3 · Taufiqur Rahman:** [05 Emergency Fund & Runway](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-680) · [06 Shock Simulator](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-681)
- **Member 4 · Shifat Sharif:** [07 Counsellor Directory](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-685) · [08 Paid Consultation](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH?node-id=1-686)

Each screen is its own top-level 1440 × 1024 frame, named after its member, with each member's two frames side by side. The file has one prototype flow per member (Present ▶ → choose the member's flow). A button in each frame opens the other frame, and the matching sidebar item does the same:

- 01 ⇄ 02: "Bills & calendar" / "Transactions"
- 03 → 04: "See the November budget this builds" (04 → 03: "Edit assessment")
- 05 ⇄ 06: "Test a shock" / "Emergency fund"
- 07 → 08: "My sessions" or "Request booking" (08 → 07: "Find counsellors")

All screens use one persona, **Rafi Ahmed**, a Dhaka freelancer who supports two parents, so the numbers agree across frames: ৳45,000 safe baseline, ৳25,000 essentials, EF target ৳2,00,000, ৳1,12,000 saved, Resilience 64.
