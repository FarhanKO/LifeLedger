"use client";
// One support request: the conversation, a reply box, and close / reopen. The same screen serves the person
// who asked and the admins who answer (staff see who asked and the promised reply time).
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { STATUS_TEXT, type TicketDetail } from "./types";

export function TicketThread({ t, staff }: { t: TicketDetail; staff: boolean }) {
  const [body, setBody] = useState("");
  const { run, busy, error } = useAction();
  const status = STATUS_TEXT[t.status];

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => api(`/api/support/tickets/${t.id}/messages`, { body: { body } }), () => setBody(""));
  };
  const setStatus = (action: "close" | "reopen") => run(() => api(`/api/support/tickets/${t.id}`, { method: "PATCH", body: { action } }));

  // Staff reply to a closed ticket only after reopening it (rules.nextStatus); the person may always write.
  const canWrite = !staff || t.status !== "CLOSED";

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-3">
        {t.thread.map((m) => (
          <Card key={m.id} className={cx(m.fromStaff && "!bg-active")}>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className={cx("grid size-8 place-items-center rounded-full text-xs font-semibold", m.fromStaff ? "bg-ink text-white" : "bg-white")}>
                {m.fromStaff ? <Icon name="shield-check" size={15} /> : m.author.charAt(0)}
              </span>
              <span className="font-semibold">{m.author}</span>
              {m.fromStaff && <Chip tone="blue">Staff</Chip>}
              <span className="text-xs text-secondary">{m.at}</span>
            </p>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-6">{m.body}</p>
          </Card>
        ))}

        {canWrite ? (
          <form onSubmit={send} className="rounded-[24px] border border-line p-4 sm:rounded-outer">
            <label htmlFor="reply" className="text-sm font-semibold">
              {staff ? "Reply as LifeLedger Support" : t.status === "CLOSED" ? "Write again (this reopens the request)" : "Add a reply"}
            </label>
            <textarea id="reply" className={cx(inputClass, "mt-2 h-28 py-2.5")} value={body} onChange={(e) => setBody(e.target.value)} required minLength={2} maxLength={4000} />
            {staff && <p className="mt-1 text-xs text-muted">{t.requester.name} gets an email with your reply.</p>}
            {error && <p className="mt-2 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
            <div className="mt-3 flex justify-end"><Button variant="primary" icon={busy ? "loader" : "send"} disabled={busy}>Send reply</Button></div>
          </form>
        ) : (
          <p className="rounded-[20px] bg-card p-4 text-sm text-nav">This request is closed. Reopen it to reply.</p>
        )}
      </div>

      <aside>
        <Card>
          <Chip tone={status.tone} dot>{staff ? status.staff : status.label}</Chip>
          {t.priority === "HIGH" && <Chip tone="red" className="ml-2">Priority</Chip>}
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Reference" value={t.ref} />
            <Row label="Topic" value={t.categoryLabel} />
            <Row label="Opened" value={t.opened} />
            {t.status === "OPEN" && <Row label="Reply expected by" value={t.responseDue} warn={t.overdue} />}
            {t.closed && <Row label="Closed" value={t.closed} />}
            {staff && <Row label="From" value={`${t.requester.name} · ${t.requester.role.toLowerCase()} · ${t.requester.email}`} />}
          </dl>
          <div className="mt-5">
            {t.status === "CLOSED"
              ? <Button className="w-full" icon="undo" disabled={busy} onClick={() => setStatus("reopen")}>Reopen request</Button>
              : <Button className="w-full" icon="circle-check" disabled={busy} onClick={() => setStatus("close")}>{staff ? "Close request" : "My problem is solved"}</Button>}
          </div>
        </Card>
      </aside>
    </div>
  );
}

function Row({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-secondary">{label}</dt>
      <dd className={cx("mt-0.5 font-medium", warn && "text-red")}>{value}{warn && " · overdue"}</dd>
    </div>
  );
}
