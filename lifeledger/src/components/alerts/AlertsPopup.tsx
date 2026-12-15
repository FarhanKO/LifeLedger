"use client";
// The bell's popup: every open risk alert in sections, "Mark all read", "Check now" and, at the bottom, a Settings
// button that swaps the list for the alert settings. Desktop: a panel under the bell. Below 1024px: a bottom sheet.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Empty, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { AlertSections } from "./AlertSections";
import { AlertSettingsForm } from "./AlertSettingsForm";
import { announceAlertsChanged, type AlertsData } from "./shared";

type Props = { onClose: () => void; place?: { top: number; right: number } };

export function AlertsPopup({ onClose, place }: Props) {
  const [data, setData] = useState<AlertsData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<"list" | "settings">("list");
  const [message, setMessage] = useState("");
  const { run, busy, error } = useAction();
  // ✕, Escape and the backdrop play a short exit animation first; onAnimationEnd below then really closes.
  const [closing, setClosing] = useState(false);
  const dismiss = () => setClosing(true);

  const load = useCallback(
    () => api<AlertsData>("/api/alerts").then((d) => { setData(d); setLoadError(""); }).catch((e: Error) => setLoadError(e.message)),
    [],
  );
  useEffect(() => { load(); }, [load]);

  // Escape closes the popup.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosing(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** After any change: reload the list and let the bell(s) re-count. */
  function changed() {
    announceAlertsChanged();
    return load();
  }

  function checkNow() {
    setMessage("");
    run(() => api<{ created: number }>("/api/alerts", { method: "POST" }), (r) => {
      setMessage(r.created ? `${r.created} new alert${r.created === 1 ? "" : "s"} found.` : "No new risks found.");
      changed();
    });
  }

  async function settingsSaved() {
    await changed();
    setView("list");
    setMessage("Settings saved. The next check uses them.");
  }

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal aria-label="Alerts">
      <button className={`absolute inset-0 cursor-default bg-ink/40 lg:bg-ink/10 ${closing ? "animate-fade-out" : "animate-fade-in"}`} aria-label="Close alerts" tabIndex={-1} onClick={dismiss} />
      <div
        style={place}
        className={`absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-[28px] bg-card shadow-xl lg:inset-x-auto lg:bottom-auto lg:max-h-[calc(100vh-120px)] lg:w-[440px] lg:origin-top-right lg:rounded-outer ${
          closing ? "animate-sheet-down lg:animate-pop-out" : "animate-sheet-up lg:animate-pop-in"
        }`}
        onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) onClose(); }}
      >
        <span className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line lg:hidden" aria-hidden />

        {/* Header */}
        <div className="flex items-center gap-2 px-5 pb-3 pt-3 lg:px-6 lg:pt-6">
          {view === "settings" && (
            <button onClick={() => setView("list")} className="grid size-9 place-items-center rounded-full hover:bg-white" aria-label="Back to alerts"><Icon name="chevron-left" size={18} /></button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold">{view === "list" ? "Alerts" : "Alert settings"}</h2>
            <p className="text-xs text-secondary">
              {view === "settings" ? "Channels, alert types and limits" : data ? `${data.unread} unread · ${data.total} open` : "Loading…"}
            </p>
          </div>
          {view === "list" && (
            <Button size="sm" variant="ghost" icon="check" disabled={busy || !data?.unread} onClick={() => run(() => api("/api/alerts/read-all", { method: "POST" }), changed)}>Mark all read</Button>
          )}
          <button onClick={dismiss} autoFocus className="grid size-9 place-items-center rounded-full bg-ink text-white transition-transform hover:scale-105" aria-label="Close"><Icon name="x" size={18} strokeWidth={2.5} /></button>
        </div>

        {/* Body (scrolls) */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-4 lg:px-5">
          <Notice tone="green">{message}</Notice>
          <Notice>{error}</Notice>
          {!data && !loadError && <Loading />}
          {!data && loadError && (
            <div className="space-y-3 rounded-inner bg-white p-4">
              <Notice>Couldn&apos;t load your alerts: {loadError}</Notice>
              <Button size="sm" icon="refresh" onClick={() => load()}>Try again</Button>
            </div>
          )}
          {data && view === "list" && (data.total === 0
            ? <Empty icon="shield-check" text="No warnings right now. LifeLedger checks your bills, budget, debts and fund every morning and after each transaction." />
            : <AlertSections segments={data.segments} onChange={changed} onOpen={onClose} />)}
          {data && view === "list" && (
            <Link href="/alerts" onClick={onClose} className="flex items-center justify-center gap-1.5 py-1 text-xs font-semibold text-nav hover:text-primary">
              Full alerts page and delivery log <Icon name="arrow-right" size={14} />
            </Link>
          )}
          {data && view === "settings" && <div className="animate-fade-in"><AlertSettingsForm data={data} onSaved={settingsSaved} onCancel={() => setView("list")} /></div>}
        </div>

        {/* Footer: Settings lives here, below the list */}
        {view === "list" && (
          <div className="flex gap-2 border-t border-line px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 lg:px-5">
            <Button className="flex-1" icon="refresh" disabled={busy || !data} onClick={checkNow}>Check now</Button>
            <Button className="flex-1" variant="primary" icon="settings" disabled={!data} onClick={() => { setMessage(""); setView("settings"); }}>Settings</Button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Two grey placeholder sections while the alerts load. */
function Loading() {
  return (
    <div className="space-y-3" aria-busy aria-label="Loading alerts">
      {[0, 1].map((i) => (
        <div key={i} className="animate-pulse space-y-3 rounded-inner bg-white p-4">
          <div className="flex items-center gap-2.5"><span className="size-8 rounded-[10px] bg-card" /><span className="h-4 w-32 rounded-full bg-card" /></div>
          <div className="h-3 w-full rounded-full bg-card" />
          <div className="h-3 w-2/3 rounded-full bg-card" />
        </div>
      ))}
    </div>
  );
}
