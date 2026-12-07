"use client";
// Bell in the top bar: shows the number of unread risk alerts (GET /api/alerts/count) and links to /alerts.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";

export function AlertBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  // Re-check whenever the page changes (e.g. after reading alerts).
  useEffect(() => {
    api<{ unread: number }>("/api/alerts/count").then((r) => setUnread(r.unread)).catch(() => setUnread(0));
  }, [pathname]);
  return (
    <Link href="/alerts" className="relative grid size-10 place-items-center rounded-full hover:bg-card" aria-label={`Alerts, ${unread} unread`}>
      <Icon name="bell" size={22} />
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unread > 9 ? "9+" : unread}</span>
      )}
    </Link>
  );
}
