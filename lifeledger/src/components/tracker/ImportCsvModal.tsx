"use client";
// CSV import: pick/paste a statement, map its columns, preview (dry run), then import.
import { useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip } from "@/components/ui/primitives";
import type { Wallet } from "./types";

type ImportResult = {
  dryRun: boolean;
  toImport?: number;
  imported?: number;
  totalRows: number;
  duplicates: { line: number; description: string }[];
  errors: { line: number; message: string }[];
  preview: { line: number; date: string; description: string; amountText: string; category: string }[];
};

const SAMPLE = `Txn Date,Details,Amount
09/11/2026,Shwapno,-1420
10/11/2026,Chaldal order,-980
10/11/2026,Uber trip,-260
11/11/2026,Fiverr payout,8500`;

/** Guess which header is which, so most bank CSVs need no changes. */
function guess(headers: string[], pattern: RegExp) {
  return headers.find((h) => pattern.test(h)) ?? "";
}

export function ImportCsvModal({ wallets, onClose, onImported }: { wallets: Wallet[]; onClose: () => void; onImported: () => void }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("statement.csv");
  const [walletId, setWalletId] = useState(wallets.find((w) => w.type === "BANK")?.id ?? wallets[0]?.id ?? "");
  const [mapping, setMapping] = useState({ date: "", description: "", amount: "" });
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const headers = csv.split(/\r?\n/)[0]?.split(",").map((h) => h.trim().replace(/^"|"$/g, "")).filter(Boolean) ?? [];

  function loadText(text: string, name = "statement.csv") {
    setCsv(text);
    setFileName(name);
    setResult(null);
    const h = text.split(/\r?\n/)[0]?.split(",").map((x) => x.trim().replace(/^"|"$/g, "")) ?? [];
    setMapping({ date: guess(h, /date/i), description: guess(h, /desc|detail|narration|particular|payee/i), amount: guess(h, /amount|amt|taka/i) });
  }

  async function run(dryRun: boolean) {
    setError("");
    try {
      const res = await api<ImportResult>("/api/transactions/import", { body: { walletId, fileName, csv, mapping, dryRun } });
      setResult(res);
      if (!dryRun) onImported();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title="Import CSV statement" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-11 cursor-pointer items-center rounded-[14px] border border-line px-4 text-sm font-semibold hover:bg-card">
            Choose file
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(await f.text(), f.name); }} />
          </label>
          <Button type="button" variant="ghost" size="sm" onClick={() => loadText(SAMPLE, "dbbl-nov.csv")}>Use a sample statement</Button>
          <span className="text-xs text-secondary">{csv ? fileName : "or paste the text below"}</span>
        </div>
        <textarea className={`${inputClass} h-32 py-2 font-mono text-xs`} value={csv} onChange={(e) => loadText(e.target.value, fileName)} placeholder="Date,Description,Amount" />

        {headers.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-4">
            {(["date", "description", "amount"] as const).map((key) => (
              <Field key={key} label={`${key[0].toUpperCase()}${key.slice(1)} column`}>
                <select className={inputClass} value={mapping[key]} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value })}>
                  <option value="">— pick —</option>
                  {headers.map((h) => <option key={h}>{h}</option>)}
                </select>
              </Field>
            ))}
            <Field label="Into wallet">
              <select className={inputClass} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
          </div>
        )}

        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

        {result && (
          <div className="rounded-inner bg-card p-4">
            <div className="flex flex-wrap gap-2">
              <Chip tone="green" dot>{result.dryRun ? `${result.toImport} new` : `${result.imported} imported`}</Chip>
              <Chip tone="amber" dot>{result.duplicates.length} duplicates skipped</Chip>
              {result.errors.length > 0 && <Chip tone="red" dot>{result.errors.length} rows with errors</Chip>}
            </div>
            {result.duplicates.length > 0 && <p className="mt-2 text-xs text-secondary">Already recorded: {result.duplicates.map((d) => `line ${d.line} (${d.description})`).join(", ")}</p>}
            {result.errors.length > 0 && <p className="mt-1 text-xs text-red">{result.errors.map((e) => `line ${e.line}: ${e.message}`).join(" · ")}</p>}
            <div className="mt-3 divide-y divide-line rounded-[14px] bg-white px-3 text-sm">
              {result.preview.map((p) => (
                <div key={p.line} className="flex justify-between gap-3 py-2">
                  <span className="text-secondary">{p.date}</span>
                  <span className="flex-1 truncate">{p.description} <span className="text-xs text-secondary">· {p.category}</span></span>
                  <span className="num font-semibold">{p.amountText}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          {result && !result.dryRun ? (
            <Button variant="primary" onClick={onClose}>Done</Button>
          ) : (
            <>
              <Button type="button" disabled={!csv || !mapping.amount} onClick={() => run(true)}>Preview</Button>
              <Button type="button" variant="primary" icon="upload" disabled={!result?.toImport} onClick={() => run(false)}>
                Import {result?.toImport ?? ""} rows
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
