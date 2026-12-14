# LifeLedger

**A personal financial planning and resilience web app for Bangladesh: a financial co-pilot that learns your life stage, tracks your money, builds a personal plan, simulates emergencies and re-plans when life changes.** Every figure comes from the app's own rules and models; AI only explains them, and the whole app works with AI switched off.

CSE471 (System Analysis and Design) · Group 06 · Lab Section 09 · Fall 2026

## Team

| Member | Module 1 | Module 2 | Module 3 |
|---|---|---|---|
| MD Farhan · 22301430 | Smart Income & Expense Tracker | Recurring Bills & Payment Calendar (Google Calendar) + Big-Event Countdown | Debt Manager & Dhar-Dena IOU Ledger + Lending Trust Score · Cash-Flow Analysis & Financial Health Dashboard (with ML forecasting) |
| Nafis Imtiaz Fuad · 23101444 | Life-Stage Onboarding & Assessment | Budget & Festival Planner + Overspend Rebalancer + Festival Shield | Savings Goal Planner · AI Money Assistant (Gemini) |
| Taufiqur Rahman · 23101373 | Emergency Fund & Cash-Runway Analyzer + Resilience Score | Shock Simulator + Analytical Results + Recovery Planner | Tax Rebate & Investment Planner · Financial Risk Alerts (Resend + Web Push) |
| Shifat Sharif · 21201213 | Counsellor & Emergency Help Directory, Booking & Community Forum | Paid Consultations & Action Plans (SSLCommerz + Google Meet) | Household Collaboration & Remittance Tracker (ExchangeRate API) · Life-Event Planner & Adaptive Re-Planning |

Shared by everyone: registration and login, profile and settings, admin with role-based access and reference data, and the **Insights Engine** (Safe to Spend, Things to Know, ranked Suggestions, "Explain this", News & reads).

Three roles: **User**, **Financial Counsellor** (verified by an admin; the only source of personal advice) and **Admin**.

## Highlights

- **The tracker is the hub.** Bills, debts, goals and household money all record through it, so every screen reads the same numbers.
- **Explain this.** Rules analyse the user's last six months (average, trend, same-day-of-month projection); an AI layer may reword those facts, but any amount or percentage it invents is rejected and the rule-based text is shown instead.
- **Machine learning on the dashboard.** 1,200 synthetic Bangladeshi households × 24 months (28,800 rows), calibrated to the BBS Household Income and Expenditure Survey 2022, train three small models: a ridge-regression spending forecast (9.5% error on unseen households vs 15.7% for a plain 3-month average), a logistic-regression overspend risk (AUC 0.76) and a k-nearest-neighbours "households like you" comparison.
- **Every external API has an offline twin**, picked by an environment variable, so the app runs fully without keys.
- **Money is exact:** integer paisa everywhere, shown as ৳ with lakh grouping (৳2,00,000). Dates are stored in UTC and shown in Asia/Dhaka.

## External APIs

| API | Used for | Switch |
|---|---|---|
| Google Calendar + Meet | Bill reminders, consultation links | `CALENDAR_MODE` = mock / google |
| Google sign-in (OpenID Connect) | "Continue with Google" on log-in and sign-up | `SSO_MODE` = mock / google |
| SSLCommerz (sandbox) | Paid consultations | `PAYMENT_MODE` = mock / sandbox |
| Gemini | AI Money Assistant (read-only snapshot) | `AI_MODE` = mock / live |
| Resend | Alert and digest emails | `EMAIL_MODE` = mock / resend |
| ExchangeRate API | Remittance conversion | `FX_MODE` = fixture / live |
| NewsData.io | News & reads on the dashboard | `NEWS_MODE` = mock / live |
| Claude API | Wording for "Explain this" | `CLAUDE_MODE` = mock / live |

## Repository layout

| Folder | What is in it |
|---|---|
| [`lifeledger/`](lifeledger) | The web app: Next.js 16 (TypeScript, App Router, REST route handlers), Prisma 7 + PostgreSQL, Tailwind CSS, Recharts, Vitest. Its own [README](lifeledger/README.md) lists every screen and endpoint. |
| [`docs/`](docs) | Functional requirements, system plan, Figma screen renders, course brief and rubric, the Assignment 03 API documents for each member and the Postman collections. |

## Run it

Requirements: Node 24, npm and PostgreSQL (or Docker).

```bash
cd lifeledger
npm install
docker run -d --name lifeledger-db -e POSTGRES_USER=lifeledger -e POSTGRES_PASSWORD=lifeledger -e POSTGRES_DB=lifeledger -p 5433:5432 postgres:18
cp .env.example .env        # set DATABASE_URL; every *_MODE defaults to the offline twin
npm run db:migrate
npm run db:seed             # demo users, 1,200-household ML dataset, first training run
npm run dev                 # http://localhost:1430
```

Demo logins are listed at the top of `lifeledger/prisma/seed.ts` (main persona: Rafi Ahmed, a Dhaka freelancer). `SIM_TIME` pins "today" to Mon 9 Nov 2026 so the numbers match the Figma screens.

Checks: `npm test` (170 unit tests), `npm run typecheck`, `npm run lint`.

## Documents

- [Functional Requirements](docs/LifeLedger%20-%20Functional%20Requirements.pdf)
- [System Plan](docs/LifeLedger-System-Plan.md): architecture, modules, decisions and delivery plan
- [Figma screens](docs/Figma/SCREENS.md)
- [Assignment 03: API Postman documents](docs/API%20Postman%20Collection)
