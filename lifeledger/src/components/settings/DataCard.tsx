"use client";
// Settings → Your data: download everything (JSON) or the transactions (CSV) from GET /api/settings/export,
// and delete the account (DELETE /api/settings/account) after typing DELETE and, for password accounts, the password.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";

// What deleting removes, shown before the user confirms.
const GOES = [
  "Wallets, transactions, bills and calendar events",
  "Budgets, goals, debts, IOUs and your emergency fund plan",
  "Assessments, alerts, AI chats and support requests",
  "Households you own (for every member) and your counsellor session history",
];

export function DataCard({ hasPassword }: { hasPassword: boolean }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <Card>
      <h2 className="text-lg font-semibold">Your data</h2>
      <p className="text-xs text-secondary">It&apos;s yours: take a copy any time, or leave for good</p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Download href="/api/settings/export?format=json" icon="file-text" title="Everything (JSON)" text="Profile, money, plans and history in one file" />
        <Download href="/api/settings/export?format=csv" icon="download" title="Transactions (CSV)" text="Opens in Excel or Google Sheets" />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-inner border border-red-bg bg-white p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-red-bg text-red"><Icon name="trash" size={17} /></span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-medium">Delete my account</p>
          <p className="mt-0.5 text-xs text-secondary">Removes your account and everything in it. This can&apos;t be undone.</p>
        </div>
        <Button variant="danger" size="sm" icon="trash" onClick={() => setDeleting(true)}>Delete account</Button>
      </div>

      {deleting && <DeleteAccount hasPassword={hasPassword} onClose={() => setDeleting(false)} />}
    </Card>
  );
}

function Download({ href, icon, title, text }: { href: string; icon: string; title: string; text: string }) {
  // A plain <a download> (not a client-side Link): the browser saves the file the API sends.
  return (
    <a href={href} download className="flex items-center gap-3 rounded-inner bg-white p-3 transition-colors hover:bg-active">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-blue-bg text-blue"><Icon name={icon} size={17} /></span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-secondary">{text}</span>
      </span>
    </a>
  );
}

function DeleteAccount({ hasPassword, onClose }: { hasPassword: boolean; onClose: () => void }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const { run, busy, error } = useAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(() => api("/api/settings/account", { method: "DELETE", body: { confirm, password: hasPassword ? password : undefined } }), () => router.replace("/"));
  }

  return (
    <Modal title="Delete your account?" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-secondary">This permanently deletes:</p>
        <ul className="space-y-1.5 text-sm">
          {GOES.map((g) => (
            <li key={g} className="flex gap-2"><Icon name="x" size={16} className="mt-0.5 shrink-0 text-red" />{g}</li>
          ))}
        </ul>
        <Notice tone="blue">Want a copy first? Close this and use “Everything (JSON)”. Your community posts stay, shown without your name.</Notice>
        <Field label="Type DELETE to confirm">
          <input className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" required />
        </Field>
        {hasPassword && (
          <Field label="Your password">
            <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
        )}
        <Notice>{error}</Notice>
        <div className="flex gap-2">
          <Button type="button" onClick={onClose}>Keep my account</Button>
          <Button variant="danger" icon="trash" className="flex-1" disabled={busy || confirm.trim() !== "DELETE"}>{busy ? "Deleting…" : "Delete forever"}</Button>
        </div>
      </form>
    </Modal>
  );
}
