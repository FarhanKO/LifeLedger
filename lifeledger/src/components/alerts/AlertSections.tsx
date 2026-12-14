"use client";
// Open alerts in sections (Spending & budget, Bills & cash, Debt, Emergency fund, Goals). Used by the bell popup
// and the /alerts page. Each alert: severity, what happened, a link to the fix, Mark read and Dismiss.
import Link from "next/link";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { SEVERITY, TILE, type AlertSegment } from "./shared";

type Props = {
  segments: AlertSegment[];
  onChange: () => void; // after a read / dismiss (the popup reloads its list)
  onOpen?: () => void; // after following an alert's link (the popup closes)
};

export function AlertSections({ segments, onChange, onOpen }: Props) {
  const { run, busy, error } = useAction();
  const markRead = (id: string) => api(`/api/alerts/${id}`, { method: "PATCH", body: { read: true } });

  /** Following the link also marks the alert read (in the background, so the page change isn't held up). */
  function open(a: AlertSegment["alerts"][number]) {
    onOpen?.();
    if (!a.read) markRead(a.id).then(onChange).catch(() => {});
  }

  return (
    <div className="space-y-3">
      <Notice>{error}</Notice>
      {segments.map((s) => (
        <section key={s.key} className="rounded-inner bg-white p-4" aria-label={s.label}>
          <header className="flex items-center gap-2.5">
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-[10px]", TILE[s.tone])}><Icon name={s.icon} size={16} /></span>
            <h3 className="text-[15px] font-semibold">{s.label}</h3>
            <Chip className="ml-auto !bg-card">{s.count}</Chip>
            {s.unread > 0 && <Chip tone="blue">{s.unread} new</Chip>}
          </header>
          <ul className="mt-1 divide-y divide-line">
            {s.alerts.map((a) => (
              <li key={a.id} className="flex gap-3 py-3 last:pb-0">
                {/* Blue dot = unread */}
                <span className={cx("mt-2 size-2 shrink-0 rounded-full", a.read ? "bg-transparent" : "bg-blue")} aria-label={a.read ? undefined : "Unread"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Chip tone={SEVERITY[a.severity]?.tone ?? "neutral"} dot>{SEVERITY[a.severity]?.label ?? a.severity}</Chip>
                    <span className="min-w-0 truncate text-xs text-secondary">{a.kindLabel} · {a.when}</span>
                    <button className="ml-auto grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-primary disabled:opacity-50" aria-label={`Dismiss: ${a.title}`} disabled={busy} onClick={() => run(() => api(`/api/alerts/${a.id}`, { method: "DELETE" }), onChange)}>
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <p className={cx("mt-1.5 text-sm", a.read ? "font-medium text-nav" : "font-semibold")}>{a.title}</p>
                  <p className="mt-0.5 text-[13px] leading-5 text-secondary">{a.body}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Link href={a.link} onClick={() => open(a)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-xs font-semibold text-white hover:bg-black">
                      {a.linkLabel}<Icon name="arrow-right" size={14} />
                    </Link>
                    {!a.read && (
                      <button className="h-8 rounded-full bg-card px-3 text-xs font-semibold hover:bg-active disabled:opacity-50" disabled={busy} onClick={() => run(() => markRead(a.id), onChange)}>Mark read</button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
