"use client";
// Alert settings (saved with PATCH /api/alerts/preferences): where alerts reach the user (in-app, email via Resend,
// web push, weekly digest, quiet hours) and which alert types are on, each with the number it checks against.
// The daily scan and the after-transaction check read these settings from the database.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Chip, Notice, cx, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { TILE, type AlertsData } from "./shared";

type Prefs = AlertsData["preferences"];
type NumberField = "dtiPct" | "largeTxMultiple" | "shortageDays" | "fundMonths";

// The threshold each alert type uses (a column of AlertPreference), shown under its switch. Limits match schemas.ts.
const THRESHOLD: Record<string, { field: NumberField; before: string; after: string; min: number; max: number }> = {
  LARGE_TX: { field: "largeTxMultiple", before: "Over", after: "× the category's usual spend", min: 2, max: 10 },
  CASH_SHORTAGE: { field: "shortageDays", before: "Bills due in the next", after: "days", min: 1, max: 30 },
  DEBT_BURDEN: { field: "dtiPct", before: "Installments above", after: "% of income", min: 10, max: 90 },
  LOW_FUND: { field: "fundMonths", before: "Fund below", after: "months of essentials", min: 1, max: 6 },
};
const HINT: Record<string, string> = {
  BUDGET_OVERRUN: "On pace to spend more than this month's plan",
  GOAL_BEHIND: "A goal more than 10% behind its schedule",
};

export function AlertSettingsForm({ data, onSaved, onCancel }: { data: AlertsData; onSaved: () => void; onCancel?: () => void }) {
  const [p, setP] = useState<Prefs>(data.preferences);
  const { run, busy, error } = useAction();
  const toggleKind = (key: string) => setP({ ...p, mutedKinds: p.mutedKinds.includes(key) ? p.mutedKinds.filter((k) => k !== key) : [...p.mutedKinds, key] });

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => api("/api/alerts/preferences", { method: "PATCH", body: { ...p, quietStart: p.quietStart || null, quietEnd: p.quietEnd || null } }), onSaved);
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <Group title="Where alerts reach you" hint="Urgent alerts also go out by email and push.">
        <Row icon="bell" label="In the app" hint="The bell and this list">
          <Chip tone="green">Always on</Chip>
        </Row>
        <Row icon="mail" label="Email" hint={data.channels.email === "resend" ? "Sent with Resend" : "Mock mode: logged, not sent"}>
          <Switch label="Email" checked={p.email} onChange={(v) => setP({ ...p, email: v })} />
        </Row>
        <Row icon="smartphone" label="Push notifications" hint={<PushSetup data={data} />}>
          <Switch label="Push notifications" checked={p.push} onChange={(v) => setP({ ...p, push: v })} />
        </Row>
        <Row icon="calendar" label="Weekly digest" hint="A summary email on Friday morning">
          <Switch label="Weekly digest" checked={p.weeklyDigest} onChange={(v) => setP({ ...p, weeklyDigest: v })} />
        </Row>
        <Row icon="moon" label="Quiet hours" hint={
          <>
            Email and push wait until they end (Dhaka time)
            <span className="mt-2 flex items-center gap-2">
              <input className={timeClass} type="time" aria-label="Quiet from" value={p.quietStart ?? ""} onChange={(e) => setP({ ...p, quietStart: e.target.value || null })} />
              to
              <input className={timeClass} type="time" aria-label="Quiet until" value={p.quietEnd ?? ""} onChange={(e) => setP({ ...p, quietEnd: e.target.value || null })} />
            </span>
          </>
        } />
      </Group>

      <Group title="Which alerts" hint="Turning a type off stops new alerts of that type; existing ones stay until dismissed.">
        {data.kinds.map((k) => {
          const on = !p.mutedKinds.includes(k.key);
          const t = THRESHOLD[k.key];
          return (
            <Row key={k.key} icon={k.icon} tone={k.tone} label={k.label} dim={!on}
              hint={t ? (
                <span className="flex flex-wrap items-center gap-1.5">
                  {t.before}
                  <input className="h-7 w-14 rounded-[8px] border border-line bg-white px-2 text-xs text-primary outline-none focus:border-blue" type="number" aria-label={`${k.label}: ${t.before} … ${t.after}`}
                    min={t.min} max={t.max} value={p[t.field]} disabled={!on} onChange={(e) => setP({ ...p, [t.field]: Number(e.target.value) })} />
                  {t.after}
                </span>
              ) : HINT[k.key]}>
              <Switch label={k.label} checked={on} onChange={() => toggleKind(k.key)} />
            </Row>
          );
        })}
      </Group>

      <Notice>{error}</Notice>
      <div className="flex gap-2">
        {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
        <Button variant="primary" icon="check" className="flex-1" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
      </div>
    </form>
  );
}

const timeClass = "h-8 w-[120px] rounded-[10px] border border-line bg-white px-2 text-xs text-primary outline-none focus:border-blue";

function Group({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-inner bg-white px-4 pb-1 pt-4">
      <legend className="sr-only">{title}</legend>
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mt-0.5 text-xs text-secondary">{hint}</p>
      <div className="mt-1 divide-y divide-line">{children}</div>
    </fieldset>
  );
}

function Row({ icon, tone = "neutral", label, hint, dim = false, children }: { icon: string; tone?: Tone; label: string; hint?: React.ReactNode; dim?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className={cx("grid size-8 shrink-0 place-items-center rounded-[10px]", TILE[tone], dim && "opacity-40")}><Icon name={icon} size={16} /></span>
      <div className={cx("min-w-0 flex-1", dim && "opacity-50")}>
        <p className="text-sm font-medium">{label}</p>
        {hint && <div className="mt-0.5 text-xs text-secondary">{hint}</div>}
      </div>
      {children && <div className="shrink-0 self-center">{children}</div>}
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-ink" : "bg-line")}>
      <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/** Turn on Web Push for this browser: register the service worker, subscribe with the VAPID key, save it on the server. */
function PushSetup({ data }: { data: AlertsData }) {
  const [state, setState] = useState("");
  async function enable() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("This browser doesn't support push notifications.");
    if (!data.channels.vapidPublicKey) return setState("Push is in mock mode (no VAPID key set): alerts are logged as delivered instead.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState("Notifications are blocked for this site.");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(data.channels.vapidPublicKey) });
      await api("/api/push/subscribe", { body: sub.toJSON() });
      setState("Push is on for this browser.");
    } catch (e) {
      setState((e as Error).message);
    }
  }
  const devices = data.channels.subscriptions;
  return (
    <span className="block">
      {data.channels.push === "mock" ? "Mock mode" : "Web Push"} · {devices} device{devices === 1 ? "" : "s"} ·{" "}
      <button type="button" onClick={enable} className="font-semibold text-blue hover:underline">Turn on for this browser</button>
      {state && <span className="mt-1 block text-blue">{state}</span>}
    </span>
  );
}

/** The VAPID public key is base64url text; the Push API wants the raw bytes. */
function base64UrlToBytes(text: string) {
  const base64 = (text + "=".repeat((4 - (text.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
