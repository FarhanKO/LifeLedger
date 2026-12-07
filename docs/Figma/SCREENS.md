# LifeLedger — Figma screen reference

Source: [LifeLedger — Feature Screens (CSE471 G6)](https://www.figma.com/design/CI7oxtXY4LAONFxEPNN7IH), page `0:1`.
Renders in this folder were exported on 2026-11-16. Frames **02** and **06** could not be rendered (Figma MCP Starter-plan call limit), so their content below was taken from the file's layer tree; export them from Figma as `02-bills-calendar.png` and `06-shock-simulator.png` when convenient.

| # | File | Figma node | Owner |
|---|---|---|---|
| — | `00-design-system.png` | `1:40` | shared |
| 01 | `01-tracker.png` | `1:670` | Farhan |
| 02 | *(not rendered — see spec below)* | `1:671` | Farhan |
| 03 | `03-onboarding.png` | `1:675` | Nafis |
| 04 | `04-budget-festival.png` | `1:676` | Nafis |
| 05 | `05-emergency-fund.png` | `1:680` | Taufiqur |
| 06 | *(not rendered — see spec below)* | `1:681` | Taufiqur |
| 07 | `07-counsellor-directory.png` | `1:685` | Shifat |
| 08 | `08-paid-consultation.png` | `1:686` | Shifat |

---

## Design system (node `1:40`)

### Colour tokens (23)

| Token | Hex | Token | Hex |
|---|---|---|---|
| bg/canvas | `#FFFFFF` | ink | `#14161F` |
| bg/sidebar | `#F1F4FA` | status/green | `#16A34A` |
| surface/card | `#F1F4FA` | status/green-bg | `#DCF5E5` |
| surface/raised | `#FFFFFF` | status/amber | `#D97706` |
| surface/active | `#DCE6FA` | status/amber-bg | `#FDF0D5` |
| surface/hero | `#D6E2FB` (→ `#E8EFFD` gradient) | status/red | `#E5484D` |
| text/primary | `#1A1D29` | status/red-bg | `#FDE4E4` |
| text/nav | `#4A5065` | status/blue | `#3B6FE0` |
| text/secondary | `#7C8295` | status/blue-bg | `#DCE6FA` |
| text/muted | `#A5ABBD` | status/violet | `#7C5CE0` |
| text/inverse | `#FFFFFF` | status/violet-bg | `#ECE6FD` |
| border/default | `#E3E8F2` | | |

**Money-bucket colours** (used everywhere a bucket appears): Essentials = blue, Discretionary = amber, Debt = red, Savings = green, Goals = violet. Income chip = neutral (grey dot).

### Type ramp (Plus Jakarta Sans, 14 styles)

Display/40 Bold · Number/32 Bold · Heading/28 Bold · Number/24 Bold · Heading/20 SemiBold · Heading/16 SemiBold · Body/14 Regular · Body/14 Medium · Body/14 SemiBold · Small/12 Regular · Small/12 Medium · Small/12 SemiBold · Small/11 Medium · Caption/11 Caps (letter-spaced uppercase, used for section labels like `OVERVIEW`, `STEP 2 OF 7 · …`).

### Components

- **Icons:** lucide, 24 px, 1.5–2 px stroke, ink colour (71 icons incl. inverse variants).
- **Chip** (pill, 24 px high, 12 px Medium): tones Neutral (white/grey), Blue, Green, Amber, Red, Violet (tinted bg + coloured text), Ink (black bg, white text). Status chips often have a leading 6 px dot (`● Completed`, `● Essentials`).
- **Button** (44–46 px high, fully rounded ~12 px radius, 14–15 px SemiBold, optional leading icon): **Primary** = ink bg + white text; **Secondary** = white bg + 1 px border; **Soft** = `surface/active` bg + ink text.
- **NavItem** (248 × 44): Default = icon + `text/nav` label; Active = `surface/active` pill, ink label.
- **TopBar** (1048 × 48): rounded search pill (sidebar-colour bg, search icon, placeholder per page) · date text (`Mon, 9 Nov 2026`, secondary) · Soft button `✦ Ask LifeLedger AI` · bell with red dot · 40 px avatar circle (`RA`, blue on blue-bg).
- **Sidebar** (296 × 1024, `bg/sidebar`): logo (ink rounded square with trending-up icon + "LifeLedger" 20 SemiBold) · white profile card (avatar `RA`, "Rafi Ahmed", "Freelancer · Irregular income") · groups **OVERVIEW** (Dashboard) · **MONEY** (Transactions, Bills & Calendar, Budget, Goals) · **PREPARE** (Emergency Fund, Shock Simulator) · **HELP** (Counsellors, Sessions, Community) · divider · Settings, Help & support, Log out.
  - Module 3 pages (Debt & IOU, Cash-flow dashboard, Tax & invest, Alerts, Household, Life events, AI assistant) are not in the Figma nav yet; add them to the matching group when built.

### Layout grid (desktop 1440 × 1024)

Sidebar 0–296 · content x = 344, width 1048 (48 px gutters) · TopBar y = 32 · page header y = 104 (H1 28 Bold + 14 px secondary subtitle on the left; action buttons right-aligned, primary action last) · content from y = 188 · 16–24 px gaps · outer cards `surface/card`, radius ~32, padding 24–28 · inner cards white, radius ~20 · hero cards use the blue gradient. Charts: black line, dashed light guides, muted axis labels. Mobile (< 1024 px): sidebar → bottom tab bar, columns stack.

---

## 01 · Smart Income & Expense Tracker (`1:670`)

Header "Transactions" / "Every taka in and out · November 2026"; buttons Soft `→ Bills & calendar`, Secondary `Import CSV`, Primary `+ Add entry`.
- **Wallet row:** hero card "Spendable balance · 4 wallets" ৳27,110 with `↗ ৳57,400 in` / `↙ ৳42,020 out`; wallet cards Cash ৳3,450 (In hand), bKash ৳9,820 (•••458 · Mobile wallet), Nagad ৳1,240 (•••902), DBBL Bank ৳12,600 (Current •••4021).
- **Money buckets · November:** stacked bar + legend — Essentials ৳24,180 · 58%, Discretionary ৳6,340 · 15%, Debt ৳4,500 · 11%, Savings ৳5,000 · 12%, Goals ৳2,000 · 5%; right: "Income ৳57,400 · Spent ৳42,020 · Surplus ৳15,380".
- **Transactions table:** filters (search, date range `1–30 Nov`, Category, Bucket, Wallet dropdowns); columns Date · Description (icon tile + name + category · "✦ Auto-categorized" / "Recurring") · Bucket chip · Wallet · Amount (expense `−৳186` ink, income `+৳24,600` green).
- **Quick add:** Expense/Income segmented toggle, amount ৳186 + wallet, Category, Date, Bucket (`Essentials · auto` chip), Primary `✓ Save entry`.
- **New rule learned** (blue hero card): "You tagged 'Pathao' as Transport twice…" — buttons `Keep rule` (ink), `Undo`, `All rules`.

## 02 · Recurring Bills & Payment Calendar (`1:671`) — not rendered

Header "Bills & payment calendar" / "Recurring payments, synced to your Google Calendar"; buttons `→ Transactions` (nav), two more actions (likely `Connect/Sync Google Calendar` and `+ Add bill`).
- **Calendar card (664 × 626):** "November 2026" with prev/next + legend; Sun–Sat header (weeks start Sunday); 5 × 7 grid of 96 px rows with bill pills in day cells: 1 Rent · 5 Internet · 7 Course · 10 DESCO · 12 Titas Gas · 14 Insurance · 15 Laptop EMI, WASA · 18 GP pack · 20 Netflix · 25 Parents · 27 Wedding (big event) · 28 DPS. Today (9th) is highlighted. Pills coloured by status: paid / due / overdue.
- **Bill-to-balance check** (alert strip under the calendar): "Bills before your next income exceed your balance" — "Due before 1 Dec: ৳29,179 · Available in Cash, bKash, Nagad & DBBL: ৳27,110 · Short by ৳2,069" + action button.
- **Upcoming 30 days** (right): date tile (`NOV 07`) + name + status line + amount + `Mark paid` link — Language course ৳2,500 *Overdue · 2 days* · DESCO electricity ৳2,350 *Due tomorrow* · Titas gas ৳1,080 *In 3 days* · Health insurance ৳3,200 *Quarterly premium* · Laptop EMI ৳4,500 *Loan installment · synced* · WASA water ৳650 *Monthly · bKash* · "+ 6 more this month · Netflix, Parents, DPS…".
- **Big-event countdown:** "18 days" tile · "Cousin's wedding" · "Fri, 27 Nov · gift, clothes, travel" · "৳4,500 of ৳12,000 set aside — 38%" progress · "Set aside ৳2,900 a week to be ready. Reminders: 30 days ✓ · 7 days on 20 Nov · also in Google Calendar."
- **Google Calendar sync:** icon tile · "Google Calendar connected" · "12 bills synced · popup 1 day, email 3 days before" · status chip.

## 03 · Life-Stage Onboarding & Financial Assessment (`1:675`)

No sidebar (focused wizard). Top bar: logo · "🔒 Financial assessment · about 6 minutes · saved as you go" · Secondary `Save & exit`.
- **Stepper (7):** Income & stability ✓ · **Household & dependents** · Housing · Obligations · Savings & assets · Debts · Goals.
- **Question card:** caption "STEP 2 OF 7 · HOUSEHOLD & DEPENDENTS", H1 "Who depends on you financially?", helper text; Marital status segmented (Single ✓ / Married / Divorced/widowed); three selectable cards with counters — Parents (2, monthly support ৳8,000/month, "Selected" ink chip), Children (0), Siblings & others (0); toggle "Do you share household costs with a partner or flatmate?"; `‹ Back` · "Draft saved · snapshot v3" · Primary `→ Continue to housing`.
- **Live financial snapshot** (right, `v3 · draft` chip): hero "DETECTED LIFE STAGE — Freelancer · Irregular income / Single · supports 2 parents · rents in Dhaka" + re-evaluation note (dependents 0 → 2, EF target 6 → 8 months); tiles Net worth ৳3,48,110 (Assets ৳3,84,110 − loan ৳36,000) · Committed/month ৳33,500 · Free cash flow ৳11,500 (on ৳45,000 safe baseline) · Dependency load 2 people (৳8,000 = 18% of baseline); "Your top 3 priorities" numbered list; "Compare with snapshot v2 · 12 Aug 2026 ›"; Soft `→ See the November budget this builds`.
- Footer: "🛡 Private by default — counsellors and household members only see what you choose to share."

## 04 · Personalized Budget & Festival Planner (`1:676`)

Header "November budget" / "Built for Freelancer · Irregular income · from your assessment"; `‹ Edit assessment`, `⌄ Template: Freelancer`, Primary `✓ Review plan`.
- **KPI tiles:** Expected income ৳57,400 (safe baseline ৳45,000 + ৳12,400 extra) · Planned ৳57,300 (৳100 left) · Spent so far ৳38,250 (67% · day 9 of 30) · Daily allowance ৳412/day (red chip "Rebalanced · was ৳520").
- **Plan, in priority order** (chip "🔒 Locked = non-negotiable · cuts ≤ 20%"): six numbered groups (Fixed obligations, Essentials, Emergency savings, Debt payments, Goals, Discretionary); each line = icon + name (+ lock) + progress bar (green when met, ink in progress, red when over) + "spent / planned" + % or ✓ or red "+21%" chip.
- **Overspend rebalancer:** red chip "৳1,490 over"; explanation; white tile "New daily allowance ৳412/day — was ৳520, 21 days left"; catch-up line; Primary `Accept rebalanced plan`, Secondary `Adjust`.
- **Trade-off · Eating out** (−৳1,500/month): slider; Now 12 months vs With cut 10 months bars; "Your ৳88,000 emergency-fund gap closes 2 months sooner."
- **Festival Shield** (blue hero): violet chip "Eid-ul-Fitr · 121 days"; Festival Vault ৳18,000; segmented bar Shopping/Travel/Salami-Eidi/Gifts; lock tile "Hangover guardrail: December rent, utilities and groceries (৳29,300) are locked."

## 05 · Emergency Fund & Cash-Runway Analyzer (`1:680`)

Header "Emergency fund & runway" / "A target built for your life — not a fixed rule"; Soft `⚡ Test a shock`, Soft `✦ Explain this`, Primary `+ Add to fund`.
- **Target hero:** ৳2,00,000 "= 8 months × ৳25,000 essentials"; formula chips 3 months Base + 2 months (2 dependents) + 3 months (Irregular income) = **8 months** (ink chip); Saved ৳1,12,000 · 56% progress; Gap ৳88,000 · Monthly saving needed ৳7,350 for 12 months · Ready by Nov 2027.
- **Resilience score:** semicircle gauge 64 "Stable · 60–79", green chip "+3 vs October"; band legend Fragile / Vulnerable / Stable / Resilient; "Saved monthly · next snapshot 1 Dec".
- **Cash runway if income changes** (chip "Liquid savings ৳1,39,110"): three tiles — Income stops 4.2 months (red, shortfall ৳33,500/month) · Income falls 50% 12.6 months (amber, shortfall ৳11,000) · Income continues No shortfall (green, surplus ৳11,500); line chart Nov→Nov with Continues (black), Falls 50% (amber dashed), Stops (red, "Out of cash · mid-March"), Safe zone · 1 month (green dashed).
- **What drives your score:** weighted bars Runway coverage 35% → 18.4 pts · Savings rate 25% → 18.0 · Debt-to-income 25% → 20.0 · Income stability 15% → 7.5; monthly trend mini-bars Jun 52 → Nov 64; ink card "Best single action — Add ৳3,000 a month to the fund → runway +1 month by March, score +6 (to 70)" + `Set up auto-transfer`.

## 06 · Financial Shock Simulator & Recovery Planner (`1:681`) — not rendered

Header "Shock simulator" / "Test a 'what-if' before it happens — projected from your real numbers"; `→ Emergency fund` (nav) + two actions (likely `Compare scenarios`, `Save scenario`).
- **Scenario builder** (left, 320 wide): "Scenario A · combined — Contract ends + hospital bill"; shock card *Job loss · income stops* (Starts Month 1 · Dec 2026, Duration 4 months, Severance ৳30,000); shock card *Medical emergency* (Starts Month 3 · Feb 2027, Hospital bill ৳80,000, Insurance covers 40%); dashed "+ Add shock: income cut, repair, dependent"; info tile "Starting from your real numbers — Liquid ৳1,39,110 · essentials & bills ৳33,500/month · baseline income ৳45,000".
- **AI summary** ("What this means", Educational): plain-language paragraph + **Sensitivity**: "Each extra month of job loss → cash-out moves 1 month sooner"; "Insurance 40% → 80% → lowest balance improves by ৳32,000".
- **KPI grid (2 × 3):** Cash-out month Mar 2027 (month 4 of 12) · Lowest balance −৳12,890 (in March) · Runway 3.4 months (4.2 before shocks) · Total shortfall ৳14,280 (March – April) · Goals delayed 2 goals (Laptop +5 mo · fund +14 mo) · Resilience score 64 → 29 (Stable → Fragile).
- **12-month balance chart:** Nov → Nov, y-axis ৳0 / ৳50k / ৳1L; legend Balance · Safe zone ৳25,000 · Below zero; marker "Lowest −৳12,890 · cash-out".
- **Waterfall** "Where the balance goes · 12 months": Start 1.39L · Income +5.40L · Job loss −1.50L · Living −4.02L · Medical −0.48L · End 0.79L; "Bills at risk in March: Rent ৳18,000 · Laptop EMI ৳4,500".
- **Recovery planner:** Tier 1 · Survival — keep (Rent, food, utilities, medicine · ৳30,800) · Tier 2 · Protect income & credit (Transport; Laptop EMI → request rescheduling) · Tier 3 · Defer first (Pause DPS ৳5,000 and laptop goal ৳2,000; eating out → ৳500; cancel Netflix).

## 07 · Counsellor Directory, Booking & Forum (`1:685`)

Header "Find a counsellor" / "Verified professionals — credentials checked by LifeLedger admins"; Secondary `Community forum`, Soft `My sessions`.
- **Filter row:** search "Name or topic" · ink dropdown "Freelancer finances" (active) · Bangla, English · ৳500–2,000 · Rating 4.5+ · This week.
- **Smart Match** (blue hero, sparkle tile): "Your biggest risk right now: irregular income with an emergency fund at 56% of target. Freelancer-finance specialists are shown first."
- **Counsellor cards (2 × 2):** avatar initials · name + verified tick (+ ink "Best match" chip) · credential line ("FCA · Chartered Accountant · 12 yrs") · specialization chips · ★ rating (reviews) · languages · "Next open slot" tile · fee "৳1,500 / session" · `Book` (Secondary) or `✓ Selected` (Primary). Selected card has a 2 px ink border.
- **Booking panel** (right): "Book MD Farhan · 45 min · Google Meet · ৳1,500"; day picker Mon 9 – Sun 15 (selected ink, leave day greyed "Fri 13 · on leave"); time slots grid (Unavailable struck-through, selected ink); Topic dropdown; Short note; "You pay after the counsellor accepts ৳1,500"; Primary `Request booking`; "Free cancellation up to 12 hours before · bKash, Nagad or card".
- **Emergency help strip** (red-bg): "⚠ Need help right now?" + tiles 999 (Medical · police · fire) · 16430 (Govt. legal aid) · Bank letter (Request rescheduling) · Insurance (Claim steps).
- **From the community:** board link, question, blue "Verified Counsellor" chip, upvotes, replies, "Posted anonymously".

## 08 · Paid Consultations & Action Plans (`1:686`)

Date in top bar is Wed, 18 Nov 2026. Header "Session with MD Farhan" / "Freelancer finances · Tue 10 Nov 2026, 7:00–7:45 PM · Google Meet"; `‹ Find counsellors`, `Download receipt`, Soft `★ Rate session`.
- **Booking status timeline:** Requested → Accepted → Paid ৳1,500 (bKash via SSLCommerz) → Confirmed (Meet link + both calendars) → Completed, each with green check + timestamp; green chip "Completed".
- **Your action plan** ("2 of 5 done" ink chip, green progress): task rows with round checkbox, struck-through when done, mini progress, due chip (green Done / amber due soon / blue future).
- **Google Meet** card (link, "Ended · 45 min · event in both calendars", "Reminder sent 1 day before") and **Payment validated** card (TrxID, "৳1,500 · bKash via SSLCommerz (sandbox)", green chip "IPN + validation API ✓").
- **Follow-up proposed** (blue hero, amber chip "Awaiting payment"): "Tue 1 Dec · 7:00 PM · 30 min"; method picker bKash / Nagad / Card; Primary `Pay ৳1,200 with SSLCommerz`; sandbox note.
- **What Farhan can see** (green chip "6 days left"): toggles Cash-flow summary, Budget, Debts, Emergency-fund status (on), Saved simulations (off); "Read-only · viewed 3 times · last 10 Nov, 6:52 PM"; Secondary `✕ Revoke access`, Soft `Extend 7 days`.

---

## Prototype links between frames

01 ⇄ 02 ("Bills & calendar" / "Transactions") · 03 → 04 ("See the November budget this builds"; 04 → 03 "Edit assessment") · 05 ⇄ 06 ("Test a shock" / "Emergency fund") · 07 → 08 ("My sessions" / "Request booking"; 08 → 07 "Find counsellors"). Matching sidebar items do the same.
