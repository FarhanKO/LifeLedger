// Homepage hero: the promise in one line, the two main buttons (each explained), and a photo with
// three cards drawn like the real app (wallets, emergency fund, a bill reminder) using the demo persona's figures.
// Below it, the ledger strip shows everyday Bangladeshi spending sorted into LifeLedger's five buckets.
import Image from "next/image";
import heroPhone from "@/assets/landing/hero-phone.jpg";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { CtaLink } from "./Explained";

const WALLETS = [
  { name: "Cash", icon: "banknote", amount: "৳3,450" },
  { name: "bKash", icon: "smartphone", amount: "৳9,820" },
  { name: "Nagad", icon: "smartphone", amount: "৳1,240" },
  { name: "DBBL", icon: "landmark", amount: "৳12,600" },
];

export function Hero() {
  return (
    <section aria-labelledby="hero-title">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-16 pt-8 sm:px-8 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24 lg:pt-16">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-1.5 pr-4 text-[13px] font-medium text-nav">
            <span className="grid size-6 place-items-center rounded-full bg-blue-bg text-blue"><Icon name="wallet" size={14} /></span>
            Cash, bKash, Nagad and bank in one place
          </p>
          {/* Each sentence starts on its own line; text-balance evens out the line lengths. */}
          <h1 id="hero-title" className="mt-6 text-[clamp(2.6rem,5.6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.035em] text-balance text-primary">
            <span className="block">Spend with confidence.</span>{" "}
            <span className="block">Be ready when life changes.</span>
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-8 text-nav">
            LifeLedger keeps every taka in one plan. It tells you what is safe to spend, reminds you before bills are due,
            and shows how long your savings would last if your income stopped.
          </p>
          <div className="mt-9 grid max-w-[36rem] gap-5 sm:grid-cols-2">
            <CtaLink id="hero-signup" href="/signup" icon="user-plus" hint="Free. You'll add your name, email and a password, then answer a few questions about your income and family.">
              Create free account
            </CtaLink>
            <CtaLink id="hero-login" href="/login" variant="secondary" hint="Already have an account? This opens your dashboard with your plan, bills and alerts.">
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

/** The photo with app cards floating over it. The cards are decoration, so screen readers get one summary instead. */
function HeroVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-[540px] lg:max-w-none" aria-label="Example: a freelancer's wallets, emergency fund and a bill reminder in LifeLedger">
      <div aria-hidden className="hero absolute -inset-x-3 -bottom-5 top-12 rounded-[48px] sm:-inset-x-6" />
      <div className="relative aspect-[4/5] overflow-hidden rounded-[40px] bg-card">
        <Image
          src={heroPhone}
          alt="A young man smiling as he checks his phone on a riverside walkway"
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 540px, (min-width: 640px) 540px, 100vw"
          className="object-cover object-[62%_center]"
        />
      </div>

      {/* Phones: the two cards sit in a row under the photo, so they never cover the face.
          From 640px up the row wrapper disappears (sm:contents) and each card floats over the photo. */}
      <div className="relative z-10 -mt-14 grid grid-cols-2 gap-2.5 px-3 sm:contents">
        {/* Wallets card (top left) */}
        <div aria-hidden className={cx(floating, "animate-rise-in sm:absolute sm:-left-8 sm:top-12 sm:w-[250px]")}>
          <p className="text-xs text-secondary"><span className="sm:hidden">4 wallets</span><span className="hidden sm:inline">Spendable balance · 4 wallets</span></p>
          <p className="num mt-1 text-[26px] font-bold leading-none tracking-tight sm:text-[28px]">৳27,110</p>
          <ul className="mt-3.5 hidden grid-cols-2 gap-1.5 sm:grid">
            {WALLETS.map((w) => (
              <li key={w.name} className="rounded-[12px] bg-card px-2.5 py-2">
                <span className="flex items-center gap-1.5 text-[11px] text-secondary"><Icon name={w.icon} size={12} />{w.name}</span>
                <span className="num mt-0.5 block text-[13px] font-semibold">{w.amount}</span>
              </li>
            ))}
          </ul>
          <p className="num mt-2 text-[11px] text-secondary sm:hidden">Cash, bKash, Nagad, bank</p>
        </div>

        {/* Emergency-fund card (right) */}
        <div aria-hidden className={cx(floating, "animate-rise-in [animation-delay:120ms] sm:absolute sm:-right-8 sm:top-[50%] sm:w-[220px]")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-secondary">Emergency fund</p>
            <span className="hidden rounded-full bg-green-bg px-2 py-0.5 text-[11px] font-medium text-green sm:inline">On track</span>
          </div>
          <p className="num mt-1.5 text-2xl font-bold leading-none">56%</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-card"><div className="h-full w-[56%] rounded-full bg-green" /></div>
          <p className="num mt-2 text-[11px] text-secondary">৳1,12,000 of ৳2,00,000</p>
        </div>
      </div>

      {/* Bill reminder chip (bottom left; wide screens only) */}
      <div aria-hidden className={cx(floating, "absolute bottom-8 left-6 hidden items-center gap-3 !rounded-full py-2.5 pl-2.5 pr-5 animate-rise-in [animation-delay:240ms] sm:flex")}>
        <span className="grid size-9 place-items-center rounded-full bg-amber-bg text-amber"><Icon name="bell" size={16} /></span>
        <span>
          <span className="block text-[13px] font-semibold leading-tight">Internet bill due in 3 days</span>
          <span className="num block text-[11px] text-secondary">Link3 · ৳1,200 · from bKash</span>
        </span>
      </div>
    </figure>
  );
}

const floating = "rounded-[22px] bg-white/95 p-4 shadow-[0_24px_48px_-20px_rgba(20,22,31,0.35)] backdrop-blur";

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
