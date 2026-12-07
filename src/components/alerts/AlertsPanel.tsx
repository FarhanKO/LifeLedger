"use client";
// Financial Risk Alerts (Member 3 · Taufiqur): the alert inbox, alert settings, Web Push on this browser and the
// email/push delivery log (Resend). In mock mode a delivery's webhook events can be simulated.
import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Empty, Notice, cx, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as alertService from "@/server/modules/alerts/service";

type Data = Awaited<ReturnType<typeof alertService.list>>;
type Prefs = Data["preferences"];

const SEVERITY: Record<string, { tone: Tone; label: string }> = { CRITICAL: { tone: "red", label: "Urgent" }, WARNING: { tone: "amber", label: "Warning" }, INFO: { tone: "blue", label: "Info" } };
const STATUS: Record<string, Tone> = { SENT: "blue", DELIVERED: "green", OPENED: "green", BOUNCED: "red", FAILED: "red", HELD: "amber" };

export function AlertInbox({ data }: { data: Data }) {
  const { run, busy, error } = useAction();
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Inbox {data.unread > 0 && <Chip tone="red" className="ml-1">{data.unread} new</Chip>}</h2>
        <div className="flex gap-2">
          <Button size="sm" icon="check" disabled={busy || data.unread === 0} onClick={() => run(() => api("/api/alerts/read-all", { method: "POST" }))}>Mark all read</Button>
          <Button size="sm" variant="primary" icon="refresh" disabled={busy} onClick={() => run(() => api("/api/alerts", { method: "POST" }))}>Check now</Button>
        </div>
      </div>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-4 space-y-2">
        {data.alerts.length === 0 && <Empty icon="shield-check" text="No warnings. LifeLedger checks your bills, budget, debts and fund every morning and after each transaction." />}
        {data.alerts.map((a) => (
          <div key={a.id} className={cx("rounded-inner bg-white p-4", !a.read && "ring-2 ring-active")}>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={SEVERITY[a.severity]?.tone ?? "neutral"} dot>{SEVERITY[a.severity]?.label ?? a.severity}</Chip>
              <span className="text-xs text-secondary">{a.kindLabel} · {a.when}</span>
              {!a.read && <span className="size-2 rounded-full bg-blue" aria-label="Unread" />}
              <button className="ml-auto grid size-8 place-items-center rounded-full text-muted hover:bg-card hover:text-primary" aria-label="Dismiss" onClick={() => run(() => api(`/api/alerts/${a.id}`, { method: "DELETE" }))}><Icon name="x" size={15} /></button>
            </div>
            <p className="mt-2 font-semibold">{a.title}</p>
            <p className="mt-1 text-[13px] leading-5 text-nav">{a.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {a.link && (
                <Link href={a.link} onClick={() => !a.read && api(`/api/alerts/${a.id}`, { method: "PATCH", body: { read: true } })} className="inline-flex h-9 items-center gap-1.5 rounded-[14px] bg-ink px-3 text-sm font-semibold text-white">
                  {a.linkLabel ?? "Open"}<Icon name="arrow-right" size={15} />
                </Link>
              )}
              {!a.read && <Button size="sm" onClick={() => run(() => api(`/api/alerts/${a.id}`, { method: "PATCH", body: { read: true } }))}>Mark read</Button>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function AlertSettings({ data }: { data: Data }) {
  const [p, setP] = useState<Prefs>(data.preferences);
  const [saved, setSaved] = useState("");
  const { run, busy, error } = useAction();
  const num = (k: "dtiPct" | "largeTxMultiple" | "shortageDays" | "fundMonths") => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: Number(e.target.value) });
  const toggleKind = (key: string) => setP({ ...p, mutedKinds: p.mutedKinds.includes(key) ? p.mutedKinds.filter((k) => k !== key) : [...p.mutedKinds, key] });

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    run(() => api("/api/alerts/preferences", { method: "PATCH", body: { ...p, quietStart: p.quietStart || null, quietEnd: p.quietEnd || null } }), () => setSaved("Saved."));
  }
  return (
    <Card>
      <h2 className="text-lg font-semibold">Alert settings</h2>
      <form onSubmit={save} className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Debt-to-income above (%)"><input className={inputClass} type="number" min={10} max={90} value={p.dtiPct} onChange={num("dtiPct")} /></Field>
          <Field label="Large spend (× usual)"><input className={inputClass} type="number" min={2} max={10} value={p.largeTxMultiple} onChange={num("largeTxMultiple")} /></Field>
          <Field label="Cash shortage within (days)"><input className={inputClass} type="number" min={1} max={30} value={p.shortageDays} onChange={num("shortageDays")} /></Field>
          <Field label="Fund below (months)"><input className={inputClass} type="number" min={1} max={6} value={p.fundMonths} onChange={num("fundMonths")} /></Field>
        </div>
        <div className="space-y-2 rounded-inner bg-white p-3">
          <Toggle label={`Email (${data.channels.email === "resend" ? "Resend" : "mock"})`} checked={p.email} onChange={(v) => setP({ ...p, email: v })} />
          <Toggle label={`Push notifications (${data.channels.push})`} checked={p.push} onChange={(v) => setP({ ...p, push: v })} />
          <Toggle label="Weekly digest (Friday morning)" checked={p.weeklyDigest} onChange={(v) => setP({ ...p, weeklyDigest: v })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quiet from"><input className={inputClass} type="time" value={p.quietStart ?? ""} onChange={(e) => setP({ ...p, quietStart: e.target.value || null })} /></Field>
          <Field label="Quiet until"><input className={inputClass} type="time" value={p.quietEnd ?? ""} onChange={(e) => setP({ ...p, quietEnd: e.target.value || null })} /></Field>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-secondary">Alert types (tap to mute)</p>
          <div className="flex flex-wrap gap-2">
            {data.kinds.map((k) => (
              <button type="button" key={k.key} onClick={() => toggleKind(k.key)} className={cx("rounded-full px-3 py-1.5 text-xs font-semibold", p.mutedKinds.includes(k.key) ? "bg-white text-muted line-through" : "bg-ink text-white")}>{k.label}</button>
            ))}
          </div>
        </div>
        <Notice>{error}</Notice>
        <Notice tone="green">{saved}</Notice>
        <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save settings</Button>
      </form>
      <PushSetup data={data} />
    </Card>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      {label}
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cx("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-ink" : "bg-line")}>
        <span className={cx("absolute top-0.5 size-5 rounded-full bg-white transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </label>
  );
}

/** Turn on Web Push for this browser: register the service worker, subscribe with the VAPID key, save it on the server. */
function PushSetup({ data }: { data: Data }) {
  const [state, setState] = useState("");
  const { run, error } = useAction();
  async function enable() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("This browser doesn't support push notifications.");
    if (!data.channels.vapidPublicKey) return setState("Push is in mock mode (no VAPID key set) — alerts are logged as delivered instead.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState("Notifications are blocked for this site.");
    const reg = await navigator.serviceWorker.register("/sw.js");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(data.channels.vapidPublicKey) });
    await run(() => api("/api/push/subscribe", { body: sub.toJSON() }), () => setState("Push is on for this browser."));
  }
  return (
    <div className="mt-4 rounded-inner bg-white p-3 text-sm">
      <p className="flex items-center justify-between gap-2">
        <span>Push on this browser · {data.channels.subscriptions} device{data.channels.subscriptions === 1 ? "" : "s"} saved</span>
        <Button size="sm" variant="soft" icon="bell" onClick={enable}>Turn on</Button>
      </p>
      <Notice tone="blue" className="mt-2">{state}</Notice>
      <Notice className="mt-2">{error}</Notice>
    </div>
  );
}

/** The VAPID public key is base64url text; the Push API wants the raw bytes. */
function base64UrlToBytes(text: string) {
  const base64 = (text + "=".repeat((4 - (text.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export function DeliveryLog({ data }: { data: Data }) {
  const { run, error } = useAction();
  return (
    <Card>
      <h2 className="text-lg font-semibold">Delivery log</h2>
      <p className="text-xs text-secondary">Emails via Resend ({data.channels.email}) and push ({data.channels.push}); statuses update from Resend&apos;s webhook</p>
      <Notice className="mt-3">{error}</Notice>
      {data.deliveries.length === 0 && <p className="mt-3 text-sm text-secondary">Nothing sent yet.</p>}
      <ul className="mt-3 space-y-2">
        {data.deliveries.map((d) => (
          <li key={d.id} className="rounded-[14px] bg-white p-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <Icon name={d.channel === "EMAIL" ? "mail" : "bell"} size={15} />
              <span className="min-w-0 flex-1 truncate font-medium">{d.subject}</span>
              <Chip tone={STATUS[d.status] ?? "neutral"} dot>{d.status.toLowerCase()}</Chip>
            </div>
            <p className="mt-1 text-xs text-secondary">{d.when} · {d.to} · {d.mode}</p>
            {d.canSimulate && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="text-xs text-secondary">Simulate webhook:</span>
                {(["delivered", "opened", "bounced"] as const).map((type) => (
                  <button key={type} onClick={() => run(() => api(`/api/alerts/deliveries/${d.id}/simulate`, { body: { type } }))} className="rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold hover:bg-active">{type}</button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
