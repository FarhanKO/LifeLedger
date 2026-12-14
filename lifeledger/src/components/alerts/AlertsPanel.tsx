"use client";
// Financial Risk Alerts (Member 3 · Taufiqur): the /alerts page. The inbox (in sections) and the settings form are the
// same components the bell popup uses; the page adds the email/push delivery log (Resend). In mock mode a delivery's
// webhook events can be simulated.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Empty, Notice, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { AlertSections } from "./AlertSections";
import { AlertSettingsForm } from "./AlertSettingsForm";
import { announceAlertsChanged, type AlertsData } from "./shared";

type Data = AlertsData;

const STATUS: Record<string, Tone> = { SENT: "blue", DELIVERED: "green", OPENED: "green", BOUNCED: "red", FAILED: "red", HELD: "amber" };

export function AlertInbox({ data }: { data: Data }) {
  const { run, busy, error } = useAction();
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Inbox {data.unread > 0 && <Chip tone="red" className="ml-1">{data.unread} new</Chip>}</h2>
        <div className="flex gap-2">
          <Button size="sm" icon="check" disabled={busy || data.unread === 0} onClick={() => run(() => api("/api/alerts/read-all", { method: "POST" }), announceAlertsChanged)}>Mark all read</Button>
          <Button size="sm" variant="primary" icon="refresh" disabled={busy} onClick={() => run(() => api("/api/alerts", { method: "POST" }), announceAlertsChanged)}>Check now</Button>
        </div>
      </div>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-4">
        {data.total === 0
          ? <Empty icon="shield-check" text="No warnings. LifeLedger checks your bills, budget, debts and fund every morning and after each transaction." />
          : <AlertSections segments={data.segments} onChange={announceAlertsChanged} />}
      </div>
    </Card>
  );
}

export function AlertSettings({ data }: { data: Data }) {
  const [saved, setSaved] = useState("");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Alert settings</h2>
      <p className="mb-4 text-xs text-secondary">Also in Settings and under the bell&apos;s popup</p>
      <Notice tone="green" className="mb-3">{saved}</Notice>
      <AlertSettingsForm data={data} onSaved={() => setSaved("Saved. The next check uses these settings.")} />
    </Card>
  );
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
