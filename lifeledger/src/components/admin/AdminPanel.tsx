"use client";
// Admin: verify counsellor credentials, review reported forum posts, maintain the Emergency Help Directory.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import type { Contact } from "@/components/help/HelpDirectory";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx, type Tone } from "@/components/ui/primitives";
import { Picker } from "@/components/ui/Picker";

export type Application = { id: string; name: string; email: string | null; phone: string | null; credential: string; experienceYears: number; specializations: string[]; languages: string[]; feeText: string; about: string | null; status: string; reviewNote: string | null; applied: string };
export type Report = { id: string; reason: string; status: string; reporter: string; when: string; post: { id: string; title: string; board: string; hidden: boolean } };
type AdminContact = Contact & { sortOrder: number };

const STATUS: Record<string, Tone> = { PENDING: "amber", APPROVED: "green", REJECTED: "red", OPEN: "amber", HIDDEN: "red", DISMISSED: "neutral" };
const TYPES = ["MEDICAL", "LEGAL", "DEBT", "INSURANCE", "JOB_LOSS"];

export function AdminPanel({ applications, reports, contacts }: { applications: Application[]; reports: Report[]; contacts: AdminContact[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [rejecting, setRejecting] = useState<Application | null>(null);
  const [editing, setEditing] = useState<AdminContact | "new" | null>(null);

  async function run(fn: () => Promise<unknown>, message: string) {
    setError("");
    setDone("");
    try { await fn(); setDone(message); router.refresh(); } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="mt-6 space-y-4">
      {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {done && <p className="rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{done}</p>}

      <Card>
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Counsellor applications</h2><Chip tone="amber">{applications.filter((a) => a.status === "PENDING").length} to check</Chip></div>
        <div className="mt-3 space-y-2">
          {applications.map((a) => (
            <div key={a.id} className="rounded-inner bg-white p-4">
              <div className="flex flex-wrap items-center gap-2"><b>{a.name}</b><Chip tone={STATUS[a.status]} dot>{a.status.toLowerCase()}</Chip><span className="ml-auto text-xs text-secondary">Applied {a.applied}</span></div>
              <p className="mt-1 text-sm">{a.credential} · {a.experienceYears} years · {a.feeText} / session</p>
              <p className="text-xs text-secondary">{a.specializations.join(", ")} · {a.languages.join(", ")}{a.email && ` · ${a.email}`}{a.phone && ` · ${a.phone}`}</p>
              {a.about && <p className="mt-2 text-[13px] text-nav">{a.about}</p>}
              {a.reviewNote && <p className="mt-2 text-xs text-red">Reason: {a.reviewNote}</p>}
              <div className="mt-3 flex gap-2">
                {a.status !== "APPROVED" && <Button size="sm" variant="primary" icon="badge-check" onClick={() => run(() => api(`/api/admin/counsellors/${a.id}`, { method: "PATCH", body: { action: "APPROVE" } }), `${a.name} is verified and listed.`)}>Approve</Button>}
                {a.status !== "REJECTED" && <Button size="sm" variant="danger" icon="x" onClick={() => setRejecting(a)}>Reject</Button>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Reported forum posts</h2><Chip tone="amber">{reports.filter((r) => r.status === "OPEN").length} open</Chip></div>
        {reports.length === 0 && <p className="mt-3 text-sm text-secondary">No reports.</p>}
        <div className="mt-3 space-y-2">
          {reports.map((r) => (
            <div key={r.id} className="rounded-inner bg-white p-4">
              <div className="flex flex-wrap items-center gap-2"><Chip tone="blue">{r.post.board}</Chip><b className="text-sm">{r.post.title}</b><Chip tone={STATUS[r.status]} dot>{r.status.toLowerCase()}</Chip></div>
              <p className="mt-1 text-[13px] text-nav">&ldquo;{r.reason}&rdquo; — {r.reporter}, {r.when}</p>
              {r.status === "OPEN" && (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="danger" icon="eye" onClick={() => run(() => api(`/api/admin/forum-reports/${r.id}`, { method: "PATCH", body: { action: "HIDE" } }), "Post hidden from the forum.")}>Hide post</Button>
                  <Button size="sm" onClick={() => run(() => api(`/api/admin/forum-reports/${r.id}`, { method: "PATCH", body: { action: "DISMISS" } }), "Report dismissed.")}>Dismiss</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Emergency Help Directory</h2><Button size="sm" variant="primary" icon="plus" onClick={() => setEditing("new")}>Add entry</Button></div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {contacts.map((c) => (
            <div key={c.id} className="flex items-start gap-3 rounded-inner bg-white p-4">
              <Icon name={c.icon} size={18} className="mt-0.5 shrink-0 text-red" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{c.title} <span className="font-normal text-secondary">· {c.typeLabel}</span></p>
                <p className="truncate text-xs text-secondary">{c.subtitle}{c.phone && ` · ${c.phone}`}</p>
              </div>
              <button aria-label={`Edit ${c.title}`} onClick={() => setEditing(c)} className="grid size-8 place-items-center rounded-full hover:bg-card"><Icon name="pencil" size={15} /></button>
              <button aria-label={`Delete ${c.title}`} onClick={() => confirm(`Delete "${c.title}"?`) && run(() => api(`/api/emergency-help/${c.id}`, { method: "DELETE" }), "Entry deleted.")} className="grid size-8 place-items-center rounded-full hover:bg-card"><Icon name="trash" size={15} /></button>
            </div>
          ))}
        </div>
      </Card>

      {rejecting && <RejectModal app={rejecting} onClose={() => setRejecting(null)} onSubmit={(reason) => { setRejecting(null); run(() => api(`/api/admin/counsellors/${rejecting.id}`, { method: "PATCH", body: { action: "REJECT", reason } }), `${rejecting.name}'s application was rejected.`); }} />}
      {editing && <ContactModal contact={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); setDone(m); router.refresh(); }} />}
    </div>
  );
}

function RejectModal({ app, onClose, onSubmit }: { app: Application; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Reject ${app.name}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(reason); }} className="space-y-4">
        <Field label="Reason (shown to the applicant)"><textarea className={cx(inputClass, "h-24 py-2.5")} required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The ICAB membership number could not be verified." /></Field>
        <Button variant="danger" className="w-full">Reject application</Button>
      </form>
    </Modal>
  );
}

function ContactModal({ contact, onClose, onSaved }: { contact: AdminContact | null; onClose: () => void; onSaved: (message: string) => void }) {
  const [f, setF] = useState({
    type: contact?.type ?? "MEDICAL", title: contact?.title ?? "", subtitle: contact?.subtitle ?? "", action: contact?.action ?? "",
    phone: contact?.phone ?? "", link: contact?.link ?? "", template: contact?.template ?? "", icon: contact?.icon ?? "info", sortOrder: contact?.sortOrder ?? 0,
  });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: k === "sortOrder" ? Number(e.target.value) : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Empty optional fields are left out instead of being saved as "".
    const body = { ...f, phone: f.phone || undefined, link: f.link || undefined, template: f.template || undefined };
    try {
      if (contact) await api(`/api/emergency-help/${contact.id}`, { method: "PATCH", body });
      else await api("/api/emergency-help", { body });
      onSaved(contact ? "Entry updated." : "Entry added.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title={contact ? `Edit ${contact.title}` : "New directory entry"} onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Emergency type"><Picker variant="field" label="Emergency type" value={f.type} onChange={(v) => setF({ ...f, type: v })} options={TYPES.map((t) => ({ value: t, label: t }))} /></Field>
        <Field label="Icon name" hint="e.g. phone, scale, landmark, shield, briefcase, heart-pulse"><input className={inputClass} value={f.icon} onChange={set("icon")} /></Field>
        <Field label="Title"><input className={inputClass} required value={f.title} onChange={set("title")} placeholder="999" /></Field>
        <Field label="Subtitle"><input className={inputClass} required value={f.subtitle} onChange={set("subtitle")} placeholder="Medical · police · fire" /></Field>
        <div className="sm:col-span-2"><Field label="What to do"><textarea className={cx(inputClass, "h-20 py-2.5")} required value={f.action} onChange={set("action")} /></Field></div>
        <Field label="Phone (tap to call)"><input className={inputClass} value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Link (map or website)"><input className={inputClass} value={f.link} onChange={set("link")} placeholder="https://…" /></Field>
        <div className="sm:col-span-2"><Field label="Letter template (optional)" hint="Placeholders: {name}, {loans}, {emi}"><textarea className={cx(inputClass, "h-28 py-2.5")} value={f.template} onChange={set("template")} /></Field></div>
        <Field label="Order"><input className={inputClass} type="number" min={0} max={99} value={f.sortOrder} onChange={set("sortOrder")} /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red sm:col-span-2">{error}</p>}
        <Button variant="primary" className="sm:col-span-2">{contact ? "Save changes" : "Add entry"}</Button>
      </form>
    </Modal>
  );
}
