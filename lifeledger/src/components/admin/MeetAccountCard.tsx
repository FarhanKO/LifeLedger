"use client";
// Admin: connect LifeLedger's own Google account once. It then creates a real Google Meet room for every
// paid session (unless the counsellor hosts from their own Google Calendar) — no counsellor setup needed.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip } from "@/components/ui/primitives";

export function MeetAccountCard({ status }: { status: { connected: boolean; account: string | null; sessionsWithLink: number } }) {
  const [error, setError] = useState("");
  async function connect() {
    setError("");
    try {
      const res = await api<{ authUrl?: string; message?: string }>("/api/calendar/connect", { method: "POST" });
      if (res.authUrl) window.location.href = res.authUrl; // Google's consent screen, then back to /admin
      else setError(res.message ?? "CALENDAR_MODE is mock — set CALENDAR_MODE=google to create real Meet links");
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="video" size={18} className="shrink-0" />Google Meet for sessions</h2>
        <Chip tone={status.connected ? "green" : "amber"} dot>{status.connected ? "Connected" : "Not connected"}</Chip>
      </div>
      <p className="text-xs text-secondary">
        LifeLedger&apos;s Google account creates a real Meet room for every paid session and invites the user and the counsellor.
        Only the counsellor can start the call.
      </p>
      <p className="mt-3 text-[13px] text-nav">
        {status.connected ? `${status.account ?? "Google account"} · ${status.sessionsWithLink} confirmed sessions have a Meet link` : "Without it, counsellors must connect their own Google Calendar or paste a Meet room."}
      </p>
      <Button size="sm" variant={status.connected ? "secondary" : "primary"} icon="calendar" className="mt-3" onClick={connect}>
        {status.connected ? "Reconnect Google account" : "Connect Google account"}
      </Button>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
    </Card>
  );
}
