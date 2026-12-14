"use client";
// Bell in the top bar: the number of unread risk alerts (GET /api/alerts/count). Clicking it opens the alerts popup.
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { AlertsPopup } from "./AlertsPopup";
import { ALERTS_CHANGED } from "./shared";

export function AlertBell() {
  const pathname = usePathname();
  const bell = useRef<HTMLButtonElement>(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; right: number }>();

  // Re-count when the page changes and whenever an alert is read, dismissed or found.
  useEffect(() => {
    const count = () => api<{ unread: number }>("/api/alerts/count").then((r) => setUnread(r.unread)).catch(() => setUnread(0));
    count();
    window.addEventListener(ALERTS_CHANGED, count);
    return () => window.removeEventListener(ALERTS_CHANGED, count);
  }, [pathname]);

  function toggle() {
    // Desktop (1024px and up): place the popup just under the bell. Smaller screens use a bottom sheet instead.
    const r = bell.current!.getBoundingClientRect();
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    setPlace(desktop ? { top: r.bottom + 8, right: document.documentElement.clientWidth - r.right } : undefined);
    setOpen(!open);
  }
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button ref={bell} onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-label={`Alerts, ${unread} unread`}
        className="relative grid size-10 place-items-center rounded-full hover:bg-card">
        <Icon name="bell" size={22} />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
      {open && <AlertsPopup place={place} onClose={close} />}
    </>
  );
}
