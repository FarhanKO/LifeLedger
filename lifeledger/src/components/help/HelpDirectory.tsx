"use client";
// Emergency Help Directory: where to go by type of emergency, tap-to-call numbers, map/website links,
// a pre-written letter to copy, and one-tap booking of the earliest counsellor slot.
import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx } from "@/components/ui/primitives";

export type Contact = { id: string; type: string; typeLabel: string; title: string; subtitle: string; action: string; phone: string | null; link: string | null; icon: string; template: string | null };

const TYPES = [
  { key: "MEDICAL", label: "Medical crisis", icon: "heart-pulse" },
  { key: "LEGAL", label: "Legal / harassment", icon: "scale" },
  { key: "DEBT", label: "Debt stress", icon: "landmark" },
  { key: "INSURANCE", label: "Insurance claim", icon: "shield" },
  { key: "JOB_LOSS", label: "Job loss", icon: "briefcase" },
];

type Booked = { counsellor: string; when: string; feeText: string; message: string };

export function HelpDirectory({ contacts, initialType }: { contacts: Contact[]; initialType: string }) {
  const [type, setType] = useState(initialType);
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);
  const [error, setError] = useState("");
  const shown = contacts.filter((c) => c.type === type);

  async function copy(c: Contact) {
    await navigator.clipboard.writeText(c.template ?? "");
    setCopied(c.id);
    setTimeout(() => setCopied(""), 2000);
  }

  async function bookEarliest() {
    setBusy(true);
    setError("");
    try {
      setBooked(await api<Booked>("/api/bookings/earliest", { body: { type } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          {TYPES.map((t) => (
            <button key={t.key} onClick={() => { setType(t.key); setBooked(null); setError(""); }}
              className={cx("flex h-11 shrink-0 items-center gap-2 rounded-[14px] px-4 text-sm font-medium", t.key === type ? "bg-ink text-white" : "bg-card")}>
              <Icon name={t.icon} size={16} />{t.label}
            </button>
          ))}
        </div>
        {shown.length === 0 && <Card className="py-10 text-center text-sm text-secondary">No directory entries for this emergency yet.</Card>}
        {shown.map((c) => (
          <Card key={c.id}>
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-red-bg text-red"><Icon name={c.icon} size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold">{c.title}</p>
                <p className="text-xs text-secondary">{c.subtitle}</p>
                <p className="mt-2 whitespace-pre-line text-sm text-nav">{c.action}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {c.phone && <Button size="sm" variant="primary" icon="phone" href={`tel:${c.phone.replace(/\s/g, "")}`}>Call {c.phone}</Button>}
              {c.link && <a href={c.link} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-[14px] border border-line bg-white px-3 text-sm font-semibold"><Icon name={c.link.includes("maps") ? "map-pin" : "external-link"} size={16} />{c.link.includes("maps") ? "Nearby on the map" : "Open website"}</a>}
            </div>
            {c.template && (
              <div className="mt-3 rounded-inner bg-white p-4">
                <div className="flex items-center justify-between"><p className="text-sm font-semibold">Pre-written request</p><Button size="sm" variant="soft" icon={copied === c.id ? "check" : "copy"} onClick={() => copy(c)}>{copied === c.id ? "Copied" : "Copy letter"}</Button></div>
                <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-[13px] text-nav">{c.template}</pre>
                <p className="mt-2 text-[11px] text-muted">Filled in from your profile and the debts in your assessment. Check it before sending.</p>
              </div>
            )}
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        <Card hero>
          <p className="caption !text-blue">Talk to a counsellor</p>
          <p className="mt-2 text-[15px] font-semibold">Book the earliest available slot</p>
          <p className="mt-1 text-[13px] text-nav">One tap books the first open slot of a verified counsellor who fits a {TYPES.find((t) => t.key === type)?.label.toLowerCase()}.</p>
          {booked ? (
            <div className="mt-3 rounded-[14px] bg-white p-3 text-xs">
              <b className="block text-sm text-green">Requested · {booked.counsellor}</b>
              {booked.when} · {booked.feeText}. {booked.message} <Link href="/sessions" className="font-semibold text-blue">See my bookings</Link>
            </div>
          ) : (
            <Button variant="primary" icon={busy ? "loader" : "zap"} className="mt-3 w-full" disabled={busy} onClick={bookEarliest}>Book earliest slot</Button>
          )}
          {error && <p className="mt-2 rounded-[12px] bg-red-bg px-3 py-2 text-xs text-red">{error}</p>}
        </Card>
        <Card>
          <p className="flex items-center gap-2 text-sm font-semibold"><Icon name="info" size={16} />In immediate danger?</p>
          <p className="mt-1 text-[13px] text-nav">Call the national emergency service <a href="tel:999" className="font-semibold text-red">999</a> (police, fire, ambulance) first. LifeLedger is not an emergency service.</p>
        </Card>
        <Button icon="users" href="/counsellors" className="w-full">Browse all counsellors</Button>
      </div>
    </div>
  );
}
