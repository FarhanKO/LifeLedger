// The last part of the homepage: privacy promises, frequently asked questions, the closing call to action and the footer.
import Image from "next/image";
import aerial from "@/assets/landing/dhaka-aerial.jpg";
import { Logo } from "@/components/shell/Sidebar";
import { Icon } from "@/components/ui/Icon";
import type { Helpline } from "./Counsellors";
import { CtaLink, h2, SECTIONS } from "./Explained";

const PROMISES = [
  { icon: "lock", title: "No bank passwords or PINs", text: "Type your balances in, or import a statement file you downloaded yourself. LifeLedger cannot log in to your bank or bKash." },
  { icon: "user-check", title: "You choose what a counsellor sees", text: "Sharing stays off until you turn it on, ends on its own after a set time, and every look is recorded for you to check." },
  { icon: "calculator", title: "Numbers come from clear rules", text: "Every figure is worked out by rules you can read. AI only explains them, and never sees your name, phone or account numbers." },
  { icon: "file-text", title: "A record nobody can quietly edit", text: "Important actions are written to a tamper-evident log, so changes to your account cannot be hidden." },
];

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="mx-auto max-w-[1200px] px-5 sm:px-8">
      <div className="rounded-[40px] bg-ink px-6 py-12 text-white sm:px-10 sm:py-14 lg:px-14 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <span className="grid size-12 place-items-center rounded-[14px] bg-white/10"><Icon name="shield-check" size={24} /></span>
            <h2 id="privacy-title" className={`${h2} mt-6 !text-white`}>Your money stays yours</h2>
            <p className="mt-5 max-w-[26rem] text-[17px] leading-7 text-white/70">
              LifeLedger is a planner, not a bank. It never holds or moves your money, and you decide who sees your numbers.
            </p>
          </div>
          <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
            {PROMISES.map((p) => (
              <li key={p.title}>
                <span className="grid size-10 place-items-center rounded-[12px] bg-white/10 text-white"><Icon name={p.icon} size={19} /></span>
                <h3 className="mt-4 text-[17px] font-semibold">{p.title}</h3>
                <p className="mt-2 text-[15px] leading-6 text-white/70">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const QUESTIONS = [
  { q: "Is LifeLedger free?", a: "Yes. Tracking, budgets, goals, plans and alerts are free. You only pay if you book a session with a counsellor, and you see the fee before you book." },
  { q: "Do I have to connect my bank or bKash account?", a: "No. Type your balances in, or import a statement you download from your bank or the bKash app. LifeLedger never asks for passwords or PINs, and it cannot move money." },
  { q: "Will it work if my income changes every month?", a: "Yes. Your plan uses your lowest month from the last six as a safe baseline, and your safety target adds three extra months for changing income." },
  { q: "Is the AI giving me financial advice?", a: "No. The AI explains your numbers in plain words and answers general questions; every figure comes from the app's own rules. Personal advice comes only from verified counsellors, who carry a Verified Counsellor badge." },
  { q: "Can my family use it together?", a: "Yes. Create a household, invite family members to plan shared costs together, and track money sent home from abroad." },
  { q: "Who can see my data?", a: "Only you. A counsellor sees your numbers only after you share them, and only for a limited time. You can see each time they looked." },
  { q: "I am a financial counsellor. Can I join?", a: "Yes. Choose “I am a counsellor” when you sign up and add your credentials. An admin checks them before your profile appears; then you set your fee and the times you are free." },
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 lg:py-28">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="faq-title" className={h2}>Good to know before you start</h2>
          <p className="mt-5 max-w-[24rem] text-[17px] leading-7 text-nav">
            Tap a question to open the answer. Once you have an account, Help &amp; support and the community are a tap away.
          </p>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {QUESTIONS.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-[17px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-card transition-transform duration-200 group-open:rotate-45">
                  <Icon name="plus" size={18} />
                </span>
              </summary>
              <p className="pb-6 pr-12 text-[15px] leading-7 text-nav">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section aria-labelledby="final-title" className="mx-auto max-w-[1200px] px-5 sm:px-8">
      <div className="relative overflow-hidden rounded-[40px] bg-ink">
        <Image src={aerial} alt="Dhaka from above, with a canal winding between the buildings" fill placeholder="blur" sizes="(min-width: 1200px) 1136px, 100vw" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#14161f]/95 via-[#14161f]/70 to-[#14161f]/25" />
        <div className="relative max-w-[640px] px-6 py-14 sm:px-12 lg:px-16 lg:py-20">
          <h2 id="final-title" className={`${h2} !text-white`}>Start your plan today</h2>
          <p className="mt-5 text-[17px] leading-7 text-white/80">
            It is free, and setting up takes about two minutes. You will know what is safe to spend before your next bill arrives.
          </p>
          <div className="mt-9 grid gap-5 sm:grid-cols-2">
            <CtaLink id="final-signup" href="/signup" variant="light" icon="user-plus" hint="Name, email and a password. No bank details needed.">Create free account</CtaLink>
            <CtaLink id="final-login" href="/login" variant="outline-light" hint="Already registered? Pick up where you left off.">Log in</CtaLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer({ helplines }: { helplines: Helpline[] }) {
  const account = [
    { href: "/signup", label: "Create free account" },
    { href: "/login", label: "Log in" },
    { href: "/signup?role=counsellor", label: "Apply as a counsellor" },
  ];
  return (
    <footer className="mt-20 border-t border-line bg-card/60 lg:mt-28">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-6 text-nav">Your financial co-pilot for life in Bangladesh.</p>
          <p className="mt-4 max-w-xs text-xs leading-5 text-secondary">
            LifeLedger shares educational information, not personal financial advice. Personal advice comes only from verified counsellors.
          </p>
        </div>
        <FooterLinks title="On this page" links={SECTIONS.map((s) => ({ href: s.href, label: s.label }))} />
        <FooterLinks title="Your account" links={account} />
        {helplines.length > 0 && (
          <FooterLinks title="Urgent help" links={helplines.map((h) => ({ href: `tel:${h.phone}`, label: `${h.title} · ${h.subtitle}` }))} />
        )}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-5 py-6 text-xs leading-5 text-secondary sm:px-8 lg:flex-row lg:justify-between lg:gap-10">
          <p className="shrink-0">© 2026 LifeLedger. Built by Group 06 for CSE471.</p>
          <p className="lg:text-right">
            Photos from <a href="https://unsplash.com" className="underline underline-offset-2 hover:text-primary">Unsplash</a> by Aejaz Memon, Sanket Mishra,
            Muhammad Rizqi, MD Mubinur Rahman, Rajat Sarki, DP Singh Bhullar, Tasin and MSI Sakib.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.href}><a href={l.href} className="text-sm text-nav hover:text-primary">{l.label}</a></li>
        ))}
      </ul>
    </div>
  );
}
