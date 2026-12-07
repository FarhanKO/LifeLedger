// Top bar from Figma: search pill, date, "Ask LifeLedger AI", bell, avatar.
import { cookies } from "next/headers";
import Link from "next/link";
import { AlertBell } from "@/components/alerts/AlertBell";
import { Icon } from "@/components/ui/Icon";
import { fmtLong, today } from "@/server/core/time";
import { SESSION_COOKIE, verifyToken } from "@/server/core/token";

export async function TopBar({ search, initials }: { search: string; initials: string }) {
  // The assistant and the risk-alert bell are for money users; counsellors and admins don't get them.
  const session = await verifyToken((await cookies()).get(SESSION_COOKIE)?.value);
  const isUser = session?.role === "USER";
  return (
    <div className="flex items-center gap-4">
      <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-card px-5 text-sm text-secondary lg:max-w-[420px]">
        <Icon name="search" size={19} />
        <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-secondary" placeholder={search} aria-label="Search" />
      </label>
      <div className="ml-auto hidden items-center gap-4 sm:flex">
        <span className="text-[13px] text-secondary">{fmtLong(today())}</span>
        {isUser && (
          <Link href="/assistant" className="flex h-10 items-center gap-2 rounded-full bg-active px-4 text-[13px] font-semibold hover:bg-[#cfdcf7]">
            <Icon name="sparkles" size={16} /> Ask LifeLedger AI
          </Link>
        )}
        {isUser && <AlertBell />}
        <span className="grid size-10 place-items-center rounded-full bg-blue-bg text-[13px] font-semibold text-blue">{initials}</span>
      </div>
    </div>
  );
}
