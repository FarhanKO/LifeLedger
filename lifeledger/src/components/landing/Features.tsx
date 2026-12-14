// "Everything your money needs": every LifeLedger feature, in the four groups people use them in.
// The previews on the right are small drawings of the real screens (demo persona's figures); the counsellor in the
// "Get help" preview is the top-rated approved counsellor, read from the database.
import { AVATAR } from "@/components/counsellors/types";
import { Icon } from "@/components/ui/Icon";
import { Chip, cx } from "@/components/ui/primitives";
import type { showcase } from "@/server/modules/counsellors/service";
import { h2 } from "./Explained";
import { FeatureTabs, type FeatureGroup } from "./FeatureTabs";

export type ShowcaseCounsellor = Awaited<ReturnType<typeof showcase>>["counsellors"][number];

const GROUPS: FeatureGroup[] = [
  {
    key: "track", title: "Track every taka", about: "See where your money goes", icon: "arrow-left-right",
    features: [
      { name: "Income and expense tracker", icon: "wallet", text: "Add spending in seconds across cash, bKash, Nagad and bank. Import a bank or bKash statement and repeats are caught before they count twice." },
      { name: "Bills and payment calendar", icon: "calendar", text: "Rent, internet, school fees and EMIs on one calendar, with a reminder before each due date. Sync it to Google Calendar if you like." },
      { name: "Big-event countdown", icon: "calendar-heart", text: "Counting down to Eid, a wedding or semester fees? See how much to put aside each week to be ready on the day." },
      { name: "Debts and IOU ledger", icon: "hand-coins", text: "Bank loans, EMIs and money between friends in one list, with a payoff plan and a trust score for people you lend to." },
    ],
  },
  {
    key: "plan", title: "Plan ahead", about: "Budgets, goals and growth", icon: "chart-pie",
    features: [
      { name: "Budget and festival planner", icon: "chart-pie", text: "A monthly budget in five buckets, plus Eid and Puja plans. Overspend somewhere and it shows where to take the money back from." },
      { name: "Savings goals", icon: "target", text: "Save for a laptop, Hajj or a wedding. See the monthly amount and the month you will get there." },
      { name: "Cash flow and money health", icon: "activity", text: "Money in, money out and a simple health check on one page, with what is safe to spend today." },
      { name: "Tax and investing", icon: "percent", text: "Estimate your income tax and rebate, and learn how Sanchaypatra, DPS and funds compare, in plain words." },
      { name: "Household and remittances", icon: "house", text: "Plan shared costs with family and track money sent from abroad at today's exchange rate." },
    ],
  },
  {
    key: "shocks", title: "Be ready for shocks", about: "Know how long you would last", icon: "shield",
    features: [
      { name: "Emergency fund and cash runway", icon: "shield", text: "Find out how many months you could manage without income, and the safety target that fits your life." },
      { name: "Shock simulator", icon: "zap", text: "Try “what if I lose my job?” or “what if someone falls ill?” and see the impact before it happens, with a recovery plan." },
      { name: "Risk alerts", icon: "bell", text: "Email and push alerts when a budget is about to run over, a bill is near and your balance is low, or savings fall too far." },
      { name: "Life events and re-planning", icon: "milestone", text: "Getting married, expecting a baby or moving abroad? Tell LifeLedger and your plan adjusts around it." },
    ],
  },
  {
    key: "help", title: "Get help", about: "Real people when it matters", icon: "heart-handshake",
    features: [
      { name: "Verified counsellors", icon: "badge-check", text: "Book financial counsellors whose credentials an admin has checked. Filter by topic, language and fee." },
      { name: "Paid consultations", icon: "video", text: "Pay by bKash, Nagad or card through SSLCommerz and meet on Google Meet. A written action plan follows the call." },
      { name: "AI money assistant", icon: "sparkles", text: "Ask about your own numbers in plain words. It explains and teaches; personal advice stays with counsellors." },
      { name: "Community and emergency help", icon: "community", text: "Ask others, anonymously if you like, or find helplines and ready-made letters to your bank in a crisis." },
    ],
  },
];

export function Features({ counsellor }: { counsellor: ShowcaseCounsellor | null }) {
  return (
    // The negative scroll margin skips the empty top padding, so "Features" in the top bar brings the heading,
    // the group buttons and the panel into view together, just under the bar.
    <section id="features" aria-labelledby="features-title" className="mx-auto max-w-[1200px] -scroll-mt-12 px-5 py-20 sm:px-8 lg:-scroll-mt-20 lg:py-28">
      <div className="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
        <h2 id="features-title" className={h2}>Everything your money needs, in one place</h2>
        <p className="max-w-[34rem] text-[17px] leading-7 text-nav">
          Seventeen tools, grouped the way you will use them. Pick a group to see what is inside.
        </p>
      </div>
      <div className="mt-8">
        <FeatureTabs
          groups={GROUPS}
          previews={{ track: <TrackPreview />, plan: <PlanPreview />, shocks: <ShockPreview />, help: <HelpPreview counsellor={counsellor} /> }}
        />
      </div>
    </section>
  );
}

// ── Previews (decorative drawings of the app; the tab panel already describes each feature in words) ──

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("rounded-[22px] bg-white p-4 sm:p-5", className)}>{children}</div>;
}

function TrackPreview() {
  const rows = [
    { icon: "car", name: "Pathao", sub: "Transport", tone: "blue" as const, bucket: "Essentials", amount: "−৳186" },
    { icon: "briefcase", name: "Upwork payout", sub: "Freelance income", tone: "neutral" as const, bucket: "Income", amount: "+৳24,600" },
    { icon: "utensils", name: "Foodpanda", sub: "Eating out", tone: "amber" as const, bucket: "Discretionary", amount: "−৳640" },
  ];
  return (
    <div aria-hidden className="space-y-3">
      <Panel>
        <p className="text-xs text-secondary">Spendable balance · 4 wallets</p>
        <p className="num mt-1 text-[32px] font-bold leading-tight tracking-tight">৳27,110</p>
        <div className="mt-2 flex flex-wrap gap-1.5"><Chip tone="green">+৳57,400 in</Chip><Chip tone="red">−৳42,020 out</Chip></div>
      </Panel>
      <Panel className="!p-2">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card"><Icon name={r.icon} size={16} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{r.name}</span>
              <span className="block text-xs text-secondary">{r.sub}</span>
            </span>
            <Chip tone={r.tone} dot className="hidden sm:inline-flex">{r.bucket}</Chip>
            <span className={cx("num text-sm font-semibold", r.amount.startsWith("+") && "text-green")}>{r.amount}</span>
          </div>
        ))}
      </Panel>
      <Panel className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-full bg-amber-bg text-amber"><Icon name="calendar-clock" size={16} /></span>
        <span className="flex-1 text-sm"><span className="font-semibold">Laptop loan EMI</span> <span className="text-secondary">due Thursday</span></span>
        <span className="num text-sm font-semibold">৳4,500</span>
      </Panel>
    </div>
  );
}

function PlanPreview() {
  const buckets = [
    { name: "Essentials", value: "৳24,180", pct: 58, bar: "bg-blue" },
    { name: "Discretionary", value: "৳6,340", pct: 15, bar: "bg-amber" },
    { name: "Debt", value: "৳4,500", pct: 11, bar: "bg-red" },
    { name: "Savings", value: "৳5,000", pct: 12, bar: "bg-green" },
    { name: "Goals", value: "৳2,000", pct: 5, bar: "bg-violet" },
  ];
  return (
    <div aria-hidden className="space-y-3">
      <Panel>
        <p className="text-sm font-semibold">Money buckets · November</p>
        <div className="mt-3 flex h-3 gap-1">
          {buckets.map((b) => <span key={b.name} className={cx("rounded-full", b.bar)} style={{ width: `${b.pct}%` }} />)}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          {buckets.map((b) => (
            <li key={b.name} className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", b.bar)} /><span className="text-secondary">{b.name}</span><span className="num ml-auto font-semibold sm:ml-0">{b.value}</span></li>
          ))}
        </ul>
      </Panel>
      <Panel>
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px] bg-violet-bg text-violet"><Icon name="laptop" size={16} /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">Laptop fund</span><span className="num block text-xs text-secondary">৳18,000 of ৳60,000</span></span>
          <span className="num text-sm font-semibold">30%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-card"><div className="h-full w-[30%] rounded-full bg-violet" /></div>
        <p className="num mt-2 text-xs text-secondary">৳2,000 a month · ready by August 2028</p>
      </Panel>
      <Panel className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-full bg-amber-bg text-amber"><Icon name="gift" size={16} /></span>
        <span className="flex-1 text-sm"><span className="font-semibold">Eid shopping</span> <span className="text-secondary">set aside early</span></span>
        <Chip tone="amber">Festival Shield</Chip>
      </Panel>
    </div>
  );
}

function ShockPreview() {
  // Month-by-month balance if income stopped: ৳1,39,110 of savings against ৳33,500 of monthly costs.
  const path = [100, 76, 52, 28, 4, 0, 0, 0];
  return (
    <div aria-hidden className="space-y-3">
      <Panel className="flex items-center gap-5">
        <svg viewBox="0 0 64 64" className="size-20 shrink-0 -rotate-90">
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--color-card)" strokeWidth="7" />
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--color-green)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${0.64 * 169.6} 169.6`} />
        </svg>
        <div>
          <p className="text-xs text-secondary">Resilience score</p>
          <p className="num text-[28px] font-bold leading-tight">64<span className="text-base font-semibold text-secondary"> / 100</span></p>
          <Chip tone="green" dot>Stable</Chip>
        </div>
      </Panel>
      <Panel>
        <p className="text-sm font-semibold">If your income stopped today</p>
        <p className="mt-0.5 text-xs text-secondary">Savings last about <span className="font-semibold text-primary">4.2 months</span>, until mid-March</p>
        <div className="mt-4 flex h-24 items-end gap-2 border-b border-dashed border-line">
          {path.map((h, i) => (
            <span key={i} className="flex flex-1 flex-col items-center justify-end gap-1.5 self-stretch">
              <span className={cx("w-full rounded-t-[6px]", h > 30 ? "bg-ink" : h > 0 ? "bg-amber" : "bg-transparent")} style={{ height: `${h}%` }} />
            </span>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-muted"><span>Now</span><span>4 months</span><span>8 months</span></div>
      </Panel>
      <Panel className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-full bg-red-bg text-red"><Icon name="alert" size={16} /></span>
        <span className="flex-1 text-sm"><span className="font-semibold">Eating out is at 85%</span> <span className="text-secondary">with 3 weeks to go</span></span>
      </Panel>
    </div>
  );
}

function HelpPreview({ counsellor: c }: { counsellor: ShowcaseCounsellor | null }) {
  return (
    <div aria-hidden className="space-y-3">
      {c && (
        <Panel>
          <div className="flex items-start gap-3">
            <span className={cx("grid size-12 shrink-0 place-items-center rounded-full text-sm font-semibold", AVATAR[c.tone] ?? AVATAR.blue)}>{c.initials}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[15px] font-semibold">{c.name}<Icon name="badge-check" size={16} className="text-blue" /></p>
              <p className="truncate text-xs text-secondary">{c.credential}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-nav"><Icon name="star" size={13} className="fill-amber text-amber" />{c.rating}{c.reviews > 0 && <span className="text-secondary"> · {c.reviews} reviews</span>}</p>
            </div>
            <Chip tone="blue">Verified Counsellor</Chip>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">{c.specializations.map((s) => <Chip key={s} className="!bg-card">{s}</Chip>)}</div>
          <p className="num mt-3 text-sm"><span className="font-semibold">{c.feeText}</span> <span className="text-secondary">for {c.minutes} minutes</span></p>
        </Panel>
      )}
      <Panel className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-full bg-blue-bg text-blue"><Icon name="video" size={16} /></span>
        <span className="flex-1 text-sm"><span className="font-semibold">Google Meet session</span> <span className="text-secondary">paid by bKash</span></span>
        <Chip tone="green" dot>Confirmed</Chip>
      </Panel>
      <Panel>
        <p className="w-fit rounded-[16px] rounded-br-[6px] bg-ink px-3.5 py-2.5 text-sm text-white ml-auto">Why is my safe-to-spend lower this week?</p>
        <p className="mt-2 w-fit max-w-[92%] rounded-[16px] rounded-bl-[6px] bg-card px-3.5 py-2.5 text-sm leading-6 text-primary">
          Your laptop EMI and internet bill are both due this week, so ৳5,700 is held back for them.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-secondary"><Icon name="sparkles" size={12} />Educational, not personal advice</p>
      </Panel>
    </div>
  );
}
