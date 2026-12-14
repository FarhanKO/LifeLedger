// Shared frame for the /login and /signup pages: logo and "Back to home" on top, then the form centred on the page.
// No pictures: on wide screens the form sits in a bordered card, and on phones it fills the screen.
import Link from "next/link";
import { Logo } from "@/components/shell/Sidebar";
import { Icon } from "@/components/ui/Icon";

export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white sm:bg-card/60">
      <header className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
        <Logo />
        <Link
          href="/"
          title="Go back to the LifeLedger homepage. Nothing you typed here is saved."
          className="inline-flex h-10 items-center gap-1.5 rounded-[12px] px-3 text-sm font-semibold text-nav transition-colors hover:bg-white hover:text-primary"
        >
          <Icon name="chevron-left" size={16} />Back to home
        </Link>
      </header>

      <main className="flex flex-1 items-start justify-center px-5 pb-10 pt-4 sm:items-center sm:px-8 sm:py-10">
        <div className="w-full max-w-[480px] animate-rise-in sm:rounded-[32px] sm:border sm:border-line sm:bg-white sm:px-10 sm:py-10 sm:shadow-[0_24px_60px_-32px_rgba(20,22,31,0.25)]">
          {children}
        </div>
      </main>

      <footer className="px-5 pb-6 text-center text-xs text-muted">
        LifeLedger never asks for bank passwords or PINs.
      </footer>
    </div>
  );
}
