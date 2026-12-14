"use client";
// The session's Google Meet call (Member 4 · Shifat). Only the counsellor can start it, only during the
// session; the user's Join button appears after that. The server enforces every rule — these cards only
// show the state it returns.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import type { Detail } from "@/components/sessions/types";
import { Icon } from "@/components/ui/Icon";
import { inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip } from "@/components/ui/primitives";

const shortLink = (link: string) => link.replace(/^https:\/\//, "");

function JoinLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-9 items-center gap-2 rounded-[14px] bg-ink px-3 text-sm font-semibold text-white">
      <Icon name="video" size={16} />{label}
    </a>
  );
}

/** User side: no start button at all — they wait for the counsellor, then join. */
export function UserCallCard({ d }: { d: Detail }) {
  const router = useRouter();
  const waiting = d.status === "CONFIRMED" && d.call.stage === "open" && !d.call.started;
  // While waiting for the counsellor, re-check every 15 seconds so the Join button appears by itself.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  let text = "When SSLCommerz validates your payment, the session is added to your and your counsellor's calendars.";
  if (d.status === "CONFIRMED" && d.call.stage === "early") text = `The call opens at ${d.call.opensAt}. ${d.counsellor} starts it — then a Join button appears here.`;
  if (waiting) text = `Waiting for ${d.counsellor} to start the call… this page checks by itself.`;
  if (d.can.join) text = `${d.counsellor} started the call at ${d.call.startedAt}.`;
  if (d.meeting?.ended || d.status === "COMPLETED") text = `Ended · ${d.minutes} min`;

  return (
    <Card>
      <p className="flex items-center gap-3 font-semibold">
        <span className="grid size-10 place-items-center rounded-[12px] bg-white text-blue"><Icon name={waiting ? "loader" : "video"} size={18} className={waiting ? "animate-spin" : undefined} /></span>
        <span className="min-w-0">Google Meet<span className="block truncate text-xs font-normal text-secondary">{d.meetLink ? shortLink(d.meetLink) : "Shared when your counsellor starts the call"}</span></span>
      </p>
      <p className="mt-3 text-xs text-nav">{text}{d.meeting?.inCalendars ? " · event in both calendars" : ""}</p>
      {d.can.join && d.meetLink && <JoinLink href={d.meetLink} label="Join Google Meet" />}
      {d.status === "CONFIRMED" && d.call.stage === "early" && <Chip className="mt-2">Reminder 1 day before</Chip>}
    </Card>
  );
}

/** Counsellor side: connect Google (once), then Start call during the session. */
export function CounsellorCallCard({ d }: { d: Detail }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pasted, setPasted] = useState("");
  const [googleFailed, setGoogleFailed] = useState(false); // then offer the paste fallback too
  if (d.status !== "CONFIRMED") return null;
  const { call } = d;
  // A real room exists already, or a connected Google account (yours or LifeLedger's) will create one.
  const automatic = Boolean(d.meetLink || call.host);
  const hostText = call.host === "YOU" ? `Your Google Calendar (${call.hostAccount})` : call.host === "LIFELEDGER" ? "LifeLedger's Google account" : call.host === "USER" ? "The user's Google Calendar" : null;

  async function connectGoogle() {
    setError("");
    try {
      const res = await api<{ authUrl?: string }>("/api/calendar/connect", { method: "POST" });
      if (res.authUrl) window.location.href = res.authUrl; // Google's consent screen, then back to the desk
      else router.refresh();
    } catch (e) { setError((e as Error).message); }
  }

  async function start(meetLink?: string) {
    setError(""); setBusy(true);
    // Open the tab now (inside the click) so the browser doesn't block it as a pop-up, then send it to the room.
    const tab = window.open("about:blank", "_blank");
    try {
      const res = await api<{ meetLink: string }>(`/api/bookings/${d.id}/call`, { body: meetLink ? { meetLink } : {} });
      if (tab) tab.location.href = res.meetLink;
      else window.open(res.meetLink, "_blank");
      router.refresh();
    } catch (e) {
      tab?.close();
      setError((e as Error).message);
      if (!meetLink) setGoogleFailed(true);
    } finally { setBusy(false); }
  }

  return (
    <Card hero>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Video call</h2>
        <Chip tone={call.started && call.stage === "open" ? "green" : call.stage === "open" ? "blue" : "ink"} dot>
          {call.stage === "ended" ? "Time over" : call.started ? "Live" : call.stage === "open" ? "Ready to start" : `Opens ${call.opensAt}`}
        </Chip>
      </div>
      <p className="text-xs text-secondary">
        Only you can start the call, from 15 minutes before the session until it ends. {d.user ?? "The user"} gets a Join button once you do.
      </p>

      <p className="mt-3 flex items-center gap-2 text-[13px] text-nav">
        <Icon name="calendar" size={15} />
        {d.meetLink ? `Meet ready · ${shortLink(d.meetLink)}` : hostText ? `Real Meet link from: ${hostText}` : "No Google account connected"}
      </p>
      {call.host !== "YOU" && !d.meetLink && (
        <Button size="sm" variant="soft" icon="calendar" className="mt-2" onClick={connectGoogle}>{call.host ? "Host from my Google Calendar instead" : "Connect Google Calendar"}</Button>
      )}

      {call.started && call.stage === "open" && d.meetLink && (
        <>
          <p className="mt-3 text-[13px] text-nav">Started at {call.startedAt}. Admit {d.user ?? "the user"} when they ask to join.</p>
          <JoinLink href={d.meetLink} label="Rejoin Google Meet" />
        </>
      )}

      {d.can.startCall && automatic && (
        <Button variant="primary" size="sm" icon="video" className="mt-3 w-full" disabled={busy} onClick={() => start()}>{busy ? "Starting…" : "Start call"}</Button>
      )}

      {d.can.startCall && (!automatic || googleFailed) && (
        // Without Google Calendar: open a new room in Meet, paste its link, start.
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); start(pasted); }}>
          <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue">
            1 · Open a new Google Meet <Icon name="external-link" size={14} />
          </a>
          <input className={inputClass} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="2 · Paste its link: meet.google.com/abc-defg-hij" aria-label="Google Meet link" required />
          <Button variant="primary" size="sm" icon="video" className="w-full" disabled={busy || !pasted}>{busy ? "Starting…" : "Start call with this link"}</Button>
        </form>
      )}

      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
    </Card>
  );
}
