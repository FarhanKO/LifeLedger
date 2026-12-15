"use client";
// Left navigation (desktop) and bottom tab bar (below 1024px), as in the Figma Sidebar component.
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { AlertBell } from "@/components/alerts/AlertBell";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { cx } from "@/components/ui/primitives";
import { navLabel, type Lang } from "./navLabels";

const GROUPS = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/alerts", label: "Alerts", icon: "bell" },
      { href: "/assistant", label: "AI Assistant", icon: "ai" },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/transactions", label: "Transactions", icon: "arrow-left-right" },
      { href: "/income", label: "Income", icon: "banknote" }, // "Income & Remittance" for people who get money from abroad
      { href: "/bills", label: "Bills & Calendar", icon: "calendar" },
      { href: "/budget", label: "Budget", icon: "chart-pie" },
      { href: "/goals", label: "Goals", icon: "target" },
      { href: "/debts", label: "Debts & IOUs", icon: "hand-coins" },
      { href: "/household", label: "Household", icon: "house" },
    ],
  },
  {
    title: "Prepare",
    items: [
      { href: "/emergency-fund", label: "Emergency Fund", icon: "shield" },
      { href: "/shock-simulator", label: "Shock Simulator", icon: "zap" },
      { href: "/life-events", label: "Life Events", icon: "milestone" },
      { href: "/tax", label: "Tax & Invest", icon: "calculator" },
    ],
  },
  {
    title: "Help",
    items: [
      { href: "/counsellors", label: "Counsellors", icon: "users" },
      { href: "/sessions", label: "Sessions", icon: "video" },
      { href: "/community", label: "Community", icon: "community" },
    ],
  },
];

// Counsellors and admins get their own short menus.
const ROLE_GROUPS: Record<string, typeof GROUPS> = {
  COUNSELLOR: [{ title: "Counsellor", items: [{ href: "/counsellor", label: "My desk", icon: "user-check" }, { href: "/counsellor/earnings", label: "Earnings", icon: "banknote" }, { href: "/community", label: "Community", icon: "community" }] }],
  ADMIN: [{ title: "Admin", items: [{ href: "/admin", label: "Admin panel", icon: "shield-check" }, { href: "/admin/support", label: "Support queue", icon: "inbox" }, { href: "/admin/help", label: "Help articles", icon: "file-text" }, { href: "/admin/reference", label: "Reference data", icon: "sliders" }] }],
};

// Below 1024px: four tabs plus "More", which opens a drawer with every page.
const MOBILE_TABS = [
  { href: "/dashboard", label: "Home", icon: "dashboard" },
  { href: "/transactions", label: "Money", icon: "arrow-left-right" },
  { href: "/bills", label: "Bills", icon: "calendar" },
  { href: "/emergency-fund", label: "Prepare", icon: "shield" },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="grid size-9 place-items-center rounded-[10px] bg-ink text-white">
        <Icon name="trending-up" size={20} />
      </span>
      <span className="text-xl font-semibold">LifeLedger</span>
    </Link>
  );
}

/** A link is active on its own page and its sub-pages — unless a more specific link in the group matches (/counsellor vs /counsellor/earnings). */
function isActive(pathname: string, href: string, items: { href: string }[]) {
  const matches = (h: string) => pathname === h || pathname.startsWith(`${h}/`);
  return matches(href) && !items.some((i) => i.href.length > href.length && matches(i.href));
}

function NavLink({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cx("flex h-11 items-center gap-3.5 rounded-[12px] px-3.5 text-[15px] transition-colors", active ? "bg-active font-medium text-primary" : "text-nav hover:bg-white/60")}
    >
      <Icon name={icon} size={21} />
      <span className="flex-1">{label}</span>
      <Pending />
    </Link>
  );
}

/** Bottom-tab icon that turns into a spinner while its page loads. */
function TabIcon({ icon }: { icon: string }) {
  const { pending } = useLinkStatus();
  return <Icon name={pending ? "loader" : icon} size={19} className={pending ? "animate-spin" : undefined} />;
}

/** A small spinner inside a link while the page it opens is loading (shows the click was heard). */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <Icon name="loader" size={15} className="animate-spin text-secondary" /> : null;
}

export function Sidebar({ user, lang = "en", remittance = false }: { user: { name: string; lifeStage: string | null; role: string }; lang?: Lang; remittance?: boolean }) {
  const pathname = usePathname();
  const t = (text: string) => navLabel(text, lang); // Settings → Display & language
  const router = useRouter();
  // The Income item is called "Income & Remittance" for people who get money from abroad.
  const groups = ROLE_GROUPS[user.role] ?? GROUPS.map((g) => ({ ...g, items: g.items.map((i) => (i.href === "/income" && remittance ? { ...i, label: "Income & Remittance" } : i)) }));
  const tabs = ROLE_GROUPS[user.role]?.[0].items ?? MOBILE_TABS;
  const [drawer, setDrawer] = useState(false);
  const [closing, setClosing] = useState(false); // the "More" sheet slides down before it is removed
  const closeDrawer = () => setClosing(true);
  const helpActive = pathname.startsWith("/help") || pathname.startsWith("/support");
  const subtitle = user.role === "COUNSELLOR" ? "Financial counsellor" : user.role === "ADMIN" ? "Administrator" : (user.lifeStage ?? t("Finish your assessment"));

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-[296px] print:!hidden flex-col overflow-y-auto bg-card px-6 py-8 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <Link href={user.role === "USER" ? "/onboarding" : "/"} className="mt-7 flex items-center gap-3 rounded-inner bg-white p-3" title={user.role === "USER" ? "Your assessment" : undefined}>
          <span className="grid size-11 place-items-center rounded-full bg-blue-bg text-sm font-semibold text-blue">{initials(user.name)}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-secondary">{subtitle}</span>
          </span>
        </Link>
        <nav className="mt-6 flex-1 space-y-1" lang={lang}>
          {groups.map((group) => (
            <div key={group.title} className="pb-1">
              <p className="caption px-3.5 pb-2 pt-3">{t(group.title)}</p>
              {group.items.map((item) => (
                <NavLink key={item.href} {...item} label={t(item.label)} active={isActive(pathname, item.href, group.items)} />
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-4 space-y-1 border-t border-line pt-4" lang={lang}>
          {user.role === "USER" && <NavLink href="/settings" label={t("Settings")} icon="settings" active={pathname.startsWith("/settings")} />}
          {/* Every role: the Help Center and (users, counsellors) their support requests. */}
          <NavLink href="/help" label={t("Help & support")} icon="help" active={helpActive} />
          <button onClick={logout} className="flex h-11 w-full items-center gap-3.5 rounded-[12px] px-3.5 text-[15px] text-nav hover:bg-white/60">
            <Icon name="log-out" size={21} />
            {t("Log out")}
          </button>
        </div>
      </aside>

      {/* Mobile: top bar with logo + bottom tab bar */}
      <header className="sticky top-0 z-30 flex h-16 print:hidden items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          {user.role === "USER" && <AlertBell />}
          <button onClick={logout} className="grid size-10 place-items-center text-nav" aria-label="Log out">
            <Icon name="log-out" size={18} />
          </button>
        </div>
      </header>
      <nav lang={lang} className="fixed inset-x-0 bottom-0 z-30 grid print:hidden border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length + (tabs === MOBILE_TABS ? 1 : 0)}, minmax(0, 1fr))` }}>
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link key={tab.href} href={tab.href} className={cx("flex flex-col items-center gap-1 py-2.5 text-[11px]", active ? "font-semibold text-primary" : "text-secondary")}>
              <span className={cx("grid h-7 w-12 place-items-center rounded-full transition-colors duration-200", active && "bg-active")}>
                <TabIcon icon={tab.icon} />
              </span>
              {t(tab.label)}
            </Link>
          );
        })}
        {tabs === MOBILE_TABS && (
          <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] text-secondary">
            <span className="grid h-7 w-12 place-items-center rounded-full"><Icon name="menu" size={19} /></span>
            {t("More")}
          </button>
        )}
      </nav>
      {drawer && (
        <div className={cx("fixed inset-0 z-40 bg-ink/40 lg:hidden", closing ? "animate-fade-out" : "animate-fade-in")} onClick={closeDrawer}>
          <div
            lang={lang}
            className={cx("absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-[28px] bg-card p-5 pb-8", closing ? "animate-sheet-down" : "animate-sheet-up")}
            onClick={(e) => e.stopPropagation()}
            onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) { setDrawer(false); setClosing(false); } }}
          >
            {groups.map((group) => (
              <div key={group.title} className="pb-2">
                <p className="caption px-1 pb-2 pt-2">{t(group.title)}</p>
                <div className="grid grid-cols-2 gap-2">
                  {group.items.map((item) => (
                    <Link key={item.href} href={item.href} onClick={closeDrawer} className={cx("flex h-11 items-center gap-2.5 rounded-[12px] px-3 text-sm", isActive(pathname, item.href, group.items) ? "bg-active font-medium" : "bg-white text-nav")}>
                      <Icon name={item.icon} size={18} />{t(item.label)}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {user.role === "USER" && (
                <Link href="/settings" onClick={closeDrawer} className={cx("flex h-11 items-center gap-2.5 rounded-[12px] px-3 text-sm", pathname.startsWith("/settings") ? "bg-active font-medium" : "bg-white text-nav")}>
                  <Icon name="settings" size={18} />{t("Settings")}
                </Link>
              )}
              <Link href="/help" onClick={closeDrawer} className={cx("flex h-11 items-center gap-2.5 rounded-[12px] px-3 text-sm", helpActive ? "bg-active font-medium" : "bg-white text-nav")}>
                <Icon name="help" size={18} />{t("Help & support")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
