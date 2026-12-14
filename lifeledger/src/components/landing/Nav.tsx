"use client";
// Homepage top bar. Wide screens: section links + "Log in" / "Create free account" (each explains itself on hover).
// Narrow screens: a Menu button opens a panel where every link and button has its explanation written out.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/shell/Sidebar";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { CtaLink, Tip } from "./Explained";

export const SECTIONS = [
  { href: "#features", label: "Features", about: "Everything LifeLedger can do, in four groups" },
  { href: "#how-it-works", label: "How it works", about: "From sign-up to your first plan in four steps" },
  { href: "#calculator", label: "Try it", about: "See how long your savings would last" },
  { href: "#counsellors", label: "Counsellors", about: "Verified people you can book for advice" },
  { href: "#privacy", label: "Privacy", about: "Who can see your data, and what we never ask for" },
  { href: "#faq", label: "FAQ", about: "Short answers to common questions" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  // A thin line appears under the bar once the page has scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes the menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={cx("sticky top-0 z-40 bg-white/85 backdrop-blur-md transition-shadow", (scrolled || open) && "shadow-[0_1px_0_var(--color-line)]")}>
      <nav aria-label="Main" className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-6 px-5 sm:px-8">
        <Logo />

        <ul className="ml-6 hidden items-center gap-1 xl:flex">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <a href={s.href} title={s.about} className="rounded-full px-3.5 py-2 text-[15px] font-medium text-nav transition-colors hover:bg-card hover:text-primary">{s.label}</a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <Tip id="nav-login-tip" text="Already have an account? Log in to open your dashboard. Counsellors go to their workspace and admins to the admin panel.">
            <Link href="/login" aria-describedby="nav-login-tip" className="hidden h-11 items-center rounded-[14px] px-4 text-[15px] font-semibold text-primary hover:bg-card sm:inline-flex">
              Log in
            </Link>
          </Tip>
          <Tip id="nav-signup-tip" text="New here? Make a free account with your name, email and a password. Then answer a few short questions so your plan fits your life (about 2 minutes).">
            <Link href="/signup" aria-describedby="nav-signup-tip" className="hidden h-11 items-center gap-2 rounded-[14px] bg-ink px-4 text-[15px] font-semibold text-white hover:bg-black sm:inline-flex">
              Create free account
            </Link>
          </Tip>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="landing-menu"
            className="grid size-11 place-items-center rounded-[14px] text-primary hover:bg-card xl:hidden"
          >
            <Icon name={open ? "x" : "menu"} size={22} />
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </nav>

      {open && (
        <div id="landing-menu" className="max-h-[calc(100dvh-72px)] animate-fade-in overflow-y-auto border-t border-line bg-white xl:hidden">
          <div className="mx-auto max-w-[1200px] px-5 pb-8 pt-4 sm:px-8">
            <ul className="grid gap-1 sm:grid-cols-2">
              {SECTIONS.map((s) => (
                <li key={s.href}>
                  <a href={s.href} onClick={() => setOpen(false)} className="block rounded-[16px] px-4 py-3 hover:bg-card">
                    <span className="block text-base font-semibold text-primary">{s.label}</span>
                    <span className="mt-0.5 block text-sm text-secondary">{s.about}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-5 grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
              <CtaLink id="menu-signup" href="/signup" hint="Free. Name, email and a password, then a 2-minute setup about your income and family.">Create free account</CtaLink>
              <CtaLink id="menu-login" href="/login" variant="secondary" hint="Already registered? Opens your dashboard, bills and alerts.">Log in</CtaLink>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
