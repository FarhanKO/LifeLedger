// Homepage hero: the promise in one line, the two main buttons (each explained), and a photo of a hand
// holding a phone. The phone's screen is cut out of the photo (transparent), and the page draws a LifeLedger
// screen behind it: savings rising month by month (the demo persona's figures). The thumb stays on top.
// Below it, the ledger strip shows everyday Bangladeshi spending sorted into LifeLedger's five buckets.
import Image from "next/image";
import handPhone from "@/assets/landing/hero-hand-phone.webp";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { AUTH, CtaLink } from "./Explained";

export function Hero() {
  return (
    <section aria-labelledby="hero-title">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24 lg:pt-16">
        <div>
          {/* Each sentence starts on its own line; text-balance evens out the line lengths. */}
          <h1 id="hero-title" className="text-[clamp(2.6rem,5.6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.035em] text-balance text-primary">
            <span className="block">Spend with confidence.</span>{" "}
            <span className="block">Be ready when life changes.</span>
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-8 text-nav">
            LifeLedger keeps every taka in one plan. It tells you what is safe to spend, reminds you before bills are due,
            and shows how long your savings would last if your income stopped.
          </p>
          <div className="mt-9 grid max-w-[36rem] gap-5 sm:grid-cols-2">
            <CtaLink id="hero-signup" href={AUTH.signup} icon="user-plus" hint="Free. You'll add your name, email and a password, then answer a few questions about your income and family.">
              Create free account
            </CtaLink>
            <CtaLink id="hero-login" href={AUTH.login} variant="secondary" hint="Already have an account? This opens your dashboard with your plan, bills and alerts.">
              Log in
            </CtaLink>
          </div>
          <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-nav">
            {["Free to start", "No bank passwords, ever", "Made for life in Bangladesh"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded-full bg-green-bg text-green"><Icon name="check" size={12} strokeWidth={2.5} /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual />
      </div>
      <LedgerStrip />
    </section>
  );
}

// Savings per month (taka) shown on the phone: each month a little better than the last.
const SAVED = [
  { month: "Jun", amount: 6200 },
  { month: "Jul", amount: 7900 },
  { month: "Aug", amount: 8800 },
  { month: "Sep", amount: 10400 },
  { month: "Oct", amount: 12600 },
  { month: "Nov", amount: 15380 },
];

/** The phone photo, with the app screen drawn behind its see-through screen. */
function HeroVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-[540px] lg:max-w-none" aria-label="Example: a phone showing LifeLedger, with savings rising every month from ৳6,200 in June to ৳15,380 in November">
      <div aria-hidden className="hero absolute -inset-x-3 -bottom-5 top-12 rounded-[48px] sm:-inset-x-6" />
      <div className="relative aspect-[4/5] overflow-hidden rounded-[40px] bg-card">
        {/* Drawn first, so the photo (with the hand and the phone frame) covers everything except the screen. */}
        <PhoneScreen />
        <Image
          src={handPhone}
          alt=""
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 540px, (min-width: 640px) 540px, 100vw"
          className="object-cover"
        />
      </div>

      {/* "Bills paid" chip (left, over the back of the hand, clear of the chart; wide screens only) */}
      <div aria-hidden className="absolute -left-6 top-[58%] hidden items-center gap-3 rounded-full bg-white/95 py-2.5 pl-2.5 pr-5 shadow-[0_24px_48px_-20px_rgba(20,22,31,0.35)] backdrop-blur animate-rise-in [animation-delay:1.6s] sm:flex">
        <span className="grid size-9 place-items-center rounded-full bg-green-bg text-green"><Icon name="check" size={16} strokeWidth={2.5} /></span>
        <span>
          <span className="block text-[13px] font-semibold leading-tight">Every bill paid on time</span>
          <span className="num block text-[11px] text-secondary">6 months in a row</span>
        </span>
      </div>
    </figure>
  );
}

/**
 * The LifeLedger screen inside the phone, as SVG in the photo's own pixel space (1200 × 1500), so it scales
 * with the photo. The screen is drawn flat (600 × 1300 units) and the matrix tilts it to match the phone
 * in the photo. Bars grow one after another, then the trend line draws itself.
 */
function PhoneScreen() {
  const base = 1180; // bottom of the bars
  const tallest = 320; // height of the biggest bar
  const max = Math.max(...SAVED.map((s) => s.amount));
  const bars = SAVED.map((s, i) => {
    const h = Math.round((s.amount / max) * tallest);
    return { ...s, x: 56 + i * 86.4, h, top: base - h };
  });
  const trend = bars.map((b, i) => `${i ? "L" : "M"}${b.x + 28} ${b.top - 38}`).join(" ");
  const end = bars[bars.length - 1];

  return (
    <svg aria-hidden viewBox="0 0 1200 1500" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="screen-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D6E2FB" />
          <stop offset="1" stopColor="#FFFFFF" />
        </linearGradient>
      </defs>
      <g transform="matrix(0.9658 -0.0475 -0.025 0.9896 364.26 135.26)">
        {/* Screen background (larger than the screen; the phone frame hides the edges) */}
        <rect x="-40" y="-40" width="680" height="1380" fill="#FFFFFF" />
        <rect x="-40" y="-40" width="680" height="620" fill="url(#screen-sky)" />

        {/* Status bar and app header */}
        <text x="52" y="64" fontSize="24" fontWeight="600" fill="#1A1D29">9:41</text>
        <rect x="508" y="44" width="40" height="20" rx="6" fill="none" stroke="#1A1D29" strokeWidth="2.5" />
        <rect x="512" y="48" width="26" height="12" rx="3" fill="#1A1D29" />
        <rect x="48" y="116" width="50" height="50" rx="14" fill="#14161F" />
        <path d="M60 150 l10 -10 7 7 12 -13 m-8 0 h8 v8" fill="none" stroke="#FFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="112" y="150" fontSize="27" fontWeight="600" fill="#1A1D29">LifeLedger</text>
        <text x="552" y="150" fontSize="22" textAnchor="end" fill="#7C8295">Nov 2026</text>

        {/* This month's savings and how far it has come */}
        <text x="48" y="248" fontSize="25" fill="#4A5065">Saved this month</text>
        <text x="46" y="330" fontSize="78" fontWeight="700" letterSpacing="-2.5" fill="#1A1D29">৳15,380</text>
        <rect x="48" y="368" width="262" height="48" rx="24" fill="#DCF5E5" />
        <path d="M70 400 l9 -10 9 10 M79 390 v16" fill="none" stroke="#16A34A" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -4)" />
        <text x="100" y="401" fontSize="22" fontWeight="600" fill="#16A34A">2.5× June&apos;s savings</text>

        {/* Emergency fund progress */}
        <text x="48" y="482" fontSize="22" fill="#4A5065">Emergency fund</text>
        <text x="552" y="482" fontSize="22" fontWeight="600" textAnchor="end" fill="#1A1D29">56%</text>
        <rect x="48" y="500" width="504" height="14" rx="7" fill="#E3E8F2" />
        <rect x="48" y="500" width="282" height="14" rx="7" fill="#16A34A" />

        {/* Chart: dashed guides, one bar per month (the latest in green), and the rising trend line */}
        {[base - tallest, base - tallest / 2].map((y) => (
          <line key={y} x1="48" x2="552" y1={y} y2={y} stroke="#E3E8F2" strokeWidth="2" strokeDasharray="8 8" />
        ))}
        <line x1="48" x2="552" y1={base} y2={base} stroke="#E3E8F2" strokeWidth="2" />
        {bars.map((b, i) => {
          const latest = i === bars.length - 1;
          return (
            <g key={b.month}>
              <rect
                x={b.x}
                y={b.top}
                width="56"
                height={b.h}
                rx="14"
                fill={latest ? "#16A34A" : "#3B6FE0"}
                fillOpacity={latest ? 1 : 0.25 + i * 0.12}
                className="animate-bar-grow [transform-box:fill-box] [transform-origin:bottom]"
                style={{ animationDelay: `${300 + i * 90}ms` }}
              />
              <text x={b.x + 28} y={base + 42} fontSize="22" textAnchor="middle" fontWeight={latest ? 700 : 400} fill={latest ? "#1A1D29" : "#7C8295"}>{b.month}</text>
            </g>
          );
        })}
        <path d={trend} fill="none" stroke="#14161F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" className="animate-line-draw" />
        <circle cx={end.x + 28} cy={end.top - 38} r="9" fill="#14161F" className="animate-rise-in [animation-delay:1.7s]" />

        {/* Home indicator */}
        <rect x="230" y="1262" width="140" height="8" rx="4" fill="#1A1D29" fillOpacity="0.85" />
      </g>
    </svg>
  );
}

// Everyday line items, each tagged with the bucket LifeLedger files it under (same colours as the app).
const BUCKETS = [
  { name: "Essentials", dot: "bg-blue" },
  { name: "Discretionary", dot: "bg-amber" },
  { name: "Debt", dot: "bg-red" },
  { name: "Savings", dot: "bg-green" },
  { name: "Goals", dot: "bg-violet" },
];
const LINES: { text: string; amount: string; dot: string }[] = [
  { text: "Pathao ride", amount: "−৳186", dot: "bg-blue" },
  { text: "Upwork payout", amount: "+৳24,600", dot: "bg-muted" },
  { text: "Shwapno groceries", amount: "−৳1,420", dot: "bg-blue" },
  { text: "Laptop loan EMI", amount: "−৳4,500", dot: "bg-red" },
  { text: "Foodpanda dinner", amount: "−৳640", dot: "bg-amber" },
  { text: "Emergency fund", amount: "−৳5,000", dot: "bg-green" },
  { text: "Sent to Abba & Ammu", amount: "−৳8,000", dot: "bg-blue" },
  { text: "Eid salami", amount: "−৳2,000", dot: "bg-amber" },
  { text: "DESCO electricity", amount: "−৳1,450", dot: "bg-blue" },
  { text: "Lent to Sabbir", amount: "−৳3,000", dot: "bg-red" },
  { text: "Laptop fund", amount: "−৳2,000", dot: "bg-violet" },
  { text: "Aarong kurta", amount: "−৳2,850", dot: "bg-amber" },
  { text: "Link3 internet", amount: "−৳1,200", dot: "bg-blue" },
];

function LedgerStrip() {
  return (
    <div className="border-y border-line bg-card/70 py-6">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-[15px] text-nav"><span className="font-semibold text-primary">Every taka, sorted for you.</span> Spending is filed into five buckets as you add it.</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-nav">
          {BUCKETS.map((b) => (
            <li key={b.name} className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", b.dot)} />{b.name}</li>
          ))}
        </ul>
      </div>
      {/* The list is repeated once (hidden from screen readers) so the slow scroll can loop. Hover pauses it. */}
      <div className="mt-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex gap-3 pr-3">
              {LINES.map((l) => (
                <li key={l.text} className="flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full bg-white px-4 text-sm">
                  <span className={cx("size-2 rounded-full", l.dot)} />
                  <span className="text-nav">{l.text}</span>
                  <span className={cx("num font-semibold", l.amount.startsWith("+") ? "text-green" : "text-primary")}>{l.amount}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}
