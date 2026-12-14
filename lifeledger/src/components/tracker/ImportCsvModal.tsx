"use client";
// CSV import: pick/paste a bank or bKash/Nagad statement, map its columns, preview, then import.
// The preview says what every line is — new, already imported, already recorded by you, or a transfer between
// your own wallets — so the same money is never counted twice.
import { useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip, type Tone } from "@/components/ui/primitives";
import type { DuplicatePair, Wallet } from "./types";

type Status = "NEW" | "DUPLICATE" | "MATCH" | "TRANSFER";
type Line = {
  line: number;
  dateLabel: string;
  description: string;
  amountText: string;
  category: string;
  status: Status;
  reason: string | null;
  confidence: number | null; // % sure, for "Already recorded" and "Own transfer" lines
  match: { dateLabel: string; description: string; amountText: string; walletName: string; movesHere: boolean; origin: string } | null;
  transfer: { from: string; to: string; replaces: string | null } | null;
};
type ImportResult = {
  dryRun: boolean;
  totalRows: number;
  counts: { new: number; match: number; transfer: number; duplicate: number };
  lines: Line[];
  errors: { line: number; message: string }[];
  imported?: number; // only after the real import
  linked?: number;
  transfers?: number;
  review?: { count: number; pairs: DuplicatePair[] }; // duplicates still left in the statement's dates
};

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  NEW: { label: "New", tone: "green" },
  MATCH: { label: "Already recorded", tone: "blue" },
  TRANSFER: { label: "Own transfer", tone: "violet" },
  DUPLICATE: { label: "Already imported", tone: "amber" },
};

// Two sample statements for Rafi's November, written the way DBBL and bKash print them.
const SAMPLES = {
  bank: {
    file: "dbbl-nov.csv",
    text: `Txn Date,Ref No,Description,Amount
01/11/2026,BEFTN-2611010042,BEFTN CREDIT DHAKA STUDIO LTD,20000
01/11/2026,CHQ-0000812,CHQ PAID RENT NOVEMBER,-18000
02/11/2026,SI-2611020007,STANDING INSTRUCTION LAPTOP EMI,-4500
03/11/2026,BEFTN-2611030118,BEFTN CREDIT FIVERR INTERNATIONAL,12800
03/11/2026,NPSB-2611030377,NPSB BKASH ADD MONEY 017XXXXX458,-3000
07/11/2026,POS-2611070921,POS PURCHASE AARONG DHANMONDI,-2850
07/11/2026,FT-2611070555,FUND TRANSFER EMERGENCY FUND,-5000
08/11/2026,ATM-2611080233,ATM CASH WITHDRAWAL BANANI,-2000
09/11/2026,BEFTN-2611090061,BEFTN CREDIT UPWORK GLOBAL,24600
09/11/2026,POS-2611090940,POS PURCHASE CHALDAL.COM,-980
09/11/2026,CHG-2611090001,SMS ALERT CHARGE,-25`,
  },
  bkash: {
    file: "bkash-nov.csv",
    text: `Date,TrxID,Type,Details,Amount
02/11/2026 20:14,BKA2M7Q4XT,Payment,Star Cineplex,1200
03/11/2026 18:05,BKB3N8R5YU,Payment,Pathao,214
03/11/2026 21:40,BKC3P9S6ZV,Add Money,From DBBL Bank,3000
04/11/2026 18:10,BKD4Q1T7AW,Payment,Pathao,150
04/11/2026 21:30,BKE4R2U8BX,Payment,Chillox,1650
05/11/2026 12:02,BKF5S3V9CY,Pay Bill,Link3 Internet,1200
06/11/2026 15:45,BKG6T4W1DZ,Send Money,To Abbu 01819-XXXXXX,1000
07/11/2026 11:20,BKH7U5X2EA,Cash Out,Agent 01922-XXXXXX,1500
08/11/2026 13:15,BKJ8V6Y3FB,Payment,Foodpanda,640
09/11/2026 10:00,BKK9W7Z4GC,Payment,Pathao,186
09/11/2026 10:05,BKL9X8A5HD,Cashback,Pathao offer,20`,
  },
};

/** The columns we read, with a pattern that guesses them from the header so most statements need no changes. */
const COLUMNS = [
  { key: "date", label: "Date column", pattern: /date/i },
  { key: "description", label: "Description column", pattern: /desc|detail|narration|particular|payee|remark/i },
  { key: "amount", label: "Amount column", pattern: /amount|amt|taka/i },
  { key: "ref", label: "Reference / TrxID (optional)", pattern: /ref|trx|txn ?id|transaction id|cheque|chq/i },
  { key: "type", label: "Type / Dr-Cr (optional)", pattern: /^type$|transaction type|dr.?cr|direction/i },
] as const;
type Mapping = Record<(typeof COLUMNS)[number]["key"], string>;

const headerRow = (text: string) => text.split(/\r?\n/)[0]?.split(",").map((h) => h.trim().replace(/^"|"$/g, "")).filter(Boolean) ?? [];

/** The second line under a statement line: what it matched and why. */
function detail(l: Line): string {
  if (l.status === "MATCH" && l.match) {
    const m = l.match;
    const what = m.origin === "transfer" ? "your transfer" : `your entry (${m.origin})`;
    return `Same as ${what}: ${m.dateLabel} · ${m.description} · ${m.amountText} in ${m.walletName}. ${l.reason}.${m.movesHere ? " It will move to this wallet." : ""}`;
  }
  if (l.status === "TRANSFER" && l.transfer) {
    const t = l.transfer;
    return `${t.from} → ${t.to}: saved as a transfer, not spending or income. ${l.reason}.${t.replaces ? ` Replaces "${t.replaces}".` : ""}`;
  }
  return l.reason ?? "";
}

export function ImportCsvModal({ wallets, onClose, onImported, onReview }: {
  wallets: Wallet[];
  onClose: () => void;
  onImported: () => void;
  onReview: (pairs: DuplicatePair[], intro: string) => void; // opens the duplicate review after the import
}) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("statement.csv");
  const [walletId, setWalletId] = useState(wallets.find((w) => w.type === "BANK")?.id ?? wallets[0]?.id ?? "");
  const [mapping, setMapping] = useState<Mapping>({ date: "", description: "", amount: "", ref: "", type: "" });
  const [anyway, setAnyway] = useState<number[]>([]); // flagged lines the user still wants imported as new
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const headers = headerRow(csv);

  function loadText(text: string, name = fileName) {
    setCsv(text);
    setFileName(name);
    setResult(null);
    setAnyway([]);
    const h = headerRow(text);
    setMapping(Object.fromEntries(COLUMNS.map((c) => [c.key, h.find((x) => c.pattern.test(x)) ?? ""])) as Mapping);
  }

  function loadSample(kind: keyof typeof SAMPLES) {
    loadText(SAMPLES[kind].text, SAMPLES[kind].file);
    const target = kind === "bank" ? wallets.find((w) => w.type === "BANK") : wallets.find((w) => /bkash/i.test(w.name));
    if (target) setWalletId(target.id);
  }

  async function run(dryRun: boolean) {
    setError("");
    setBusy(true);
    try {
      const res = await api<ImportResult>("/api/transactions/import", { body: { walletId, fileName, csv, mapping, dryRun, importAnyway: anyway } });
      setResult(res);
      if (!dryRun) {
        onImported();
        if (res.review?.count) onReview(res.review.pairs, `Statement imported: ${res.imported} new, ${res.linked} tied to your entries, ${res.transfers} transfers.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (line: number) => setAnyway((a) => (a.includes(line) ? a.filter((x) => x !== line) : [...a, line]));
  // What the import will do, counting the "import anyway" ticks. A line matching a transfer already saved needs
  // no change, so only matches with an entry count as "ties".
  const flagged = (test: (l: Line) => boolean) => result?.lines.filter((l) => test(l) && !anyway.includes(l.line)).length ?? 0;
  const plan = {
    add: (result?.counts.new ?? 0) + anyway.length,
    tie: flagged((l) => l.status === "MATCH" && l.match?.origin !== "transfer"),
    transfer: flagged((l) => l.status === "TRANSFER"),
    skip: (result?.counts.duplicate ?? 0) + flagged((l) => l.match?.origin === "transfer"),
  };
  const preview = result?.dryRun ? result : null;

  return (
    <Modal title="Import CSV statement" onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-sm text-secondary">
          Bank or bKash/Nagad statement. Every line is checked against what you have already recorded, so the same payment is never counted twice.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-11 cursor-pointer items-center rounded-[14px] border border-line px-4 text-sm font-semibold hover:bg-card">
            Choose file
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(await f.text(), f.name); }} />
          </label>
          <Button type="button" variant="ghost" size="sm" onClick={() => loadSample("bank")}>Sample bank statement</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => loadSample("bkash")}>Sample bKash statement</Button>
          <span className="text-xs text-secondary">{csv ? fileName : "or paste the text below"}</span>
        </div>
        <textarea className={`${inputClass} h-32 py-2 font-mono text-xs`} value={csv} onChange={(e) => loadText(e.target.value)} placeholder="Date,Description,Amount" />

        {headers.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            {COLUMNS.map((c) => (
              <Field key={c.key} label={c.label}>
                <select className={inputClass} value={mapping[c.key]} onChange={(e) => { setMapping({ ...mapping, [c.key]: e.target.value }); setResult(null); }}>
                  <option value="">— {c.key === "ref" || c.key === "type" ? "none" : "pick"} —</option>
                  {headers.map((h) => <option key={h}>{h}</option>)}
                </select>
              </Field>
            ))}
            <Field label="Into wallet">
              <select className={inputClass} value={walletId} onChange={(e) => { setWalletId(e.target.value); setResult(null); }}>
                {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
          </div>
        )}

        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

        {result && (
          <div className="rounded-inner bg-card p-4">
            <div className="flex flex-wrap gap-2">
              {preview ? (
                <>
                  <Chip tone="green" dot>{result.counts.new} new</Chip>
                  <Chip tone="blue" dot>{result.counts.match} already recorded by you</Chip>
                  <Chip tone="violet" dot>{result.counts.transfer} transfers between your wallets</Chip>
                  <Chip tone="amber" dot>{result.counts.duplicate} already imported</Chip>
                </>
              ) : (
                <>
                  <Chip tone="green" dot>{result.imported} imported</Chip>
                  <Chip tone="blue" dot>{result.linked} tied to your entries</Chip>
                  <Chip tone="violet" dot>{result.transfers} saved as transfers</Chip>
                  <Chip tone="amber" dot>{result.counts.duplicate} skipped</Chip>
                </>
              )}
              {result.errors.length > 0 && <Chip tone="red" dot>{result.errors.length} rows with errors</Chip>}
            </div>
            {result.errors.length > 0 && <p className="mt-2 text-xs text-red">{result.errors.map((e) => `line ${e.line}: ${e.message}`).join(" · ")}</p>}

            <div className="mt-3 max-h-96 divide-y divide-line overflow-y-auto rounded-[14px] bg-white px-3 text-sm">
              {result.lines.map((l) => (
                <div key={l.line} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-12 shrink-0 text-xs text-secondary">{l.dateLabel}</span>
                    <span className="min-w-0 flex-1 truncate">{l.description} <span className="text-xs text-secondary">· {l.category}</span></span>
                    <span className="num shrink-0 font-semibold">{l.amountText}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary sm:pl-[60px]">
                    <Chip tone={STATUS[l.status].tone}>{STATUS[l.status].label}{l.confidence !== null && ` · ${l.confidence}%`}</Chip>
                    <span className="min-w-0 flex-1">{detail(l)}</span>
                    {preview && (l.status === "MATCH" || l.status === "TRANSFER") && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-primary">
                        <input type="checkbox" checked={anyway.includes(l.line)} onChange={() => toggle(l.line)} />
                        Import as new anyway
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {result && !result.dryRun ? (
            <Button variant="primary" onClick={onClose}>Done</Button>
          ) : (
            <>
              {preview && (
                <span className="mr-auto text-xs text-secondary">
                  Adds {plan.add} · ties {plan.tie} to your entries · {plan.transfer} transfers · skips {plan.skip}
                </span>
              )}
              <Button type="button" disabled={busy || !csv || !mapping.amount} onClick={() => run(true)}>Preview</Button>
              <Button type="button" variant="primary" icon="upload" disabled={busy || !preview || plan.add + plan.tie + plan.transfer === 0} onClick={() => run(false)}>
                Import statement
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
