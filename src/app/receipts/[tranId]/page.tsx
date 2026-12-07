// Printable payment receipt for a consultation (the user who paid, or that session's counsellor).
// Outside the app shell so it prints cleanly; "Print / Save as PDF" uses the browser's print dialog.
import Link from "next/link";
import { PrintButton } from "@/components/sessions/PrintButton";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

export default async function ReceiptPage({ params }: { params: Promise<{ tranId: string }> }) {
  const user = await pageUser();
  const r = await consultations.receipt(user, (await params).tranId).catch((e: Error) => e);
  const back = user.role === "COUNSELLOR" ? "/counsellor/earnings" : "/sessions";

  if (r instanceof Error) {
    return <main className="grid min-h-screen place-items-center p-6 text-sm text-red">{r.message}. <Link href={back} className="ml-1 font-semibold text-blue">Back</Link></main>;
  }
  const rows: [string, string][] = [
    ["Paid by", r.paidBy], ["Counsellor", `${r.counsellor}, ${r.credential}`], ["Session", r.session], ["Method", r.method],
    ["Transaction ID", r.tranId], ["Validation ID", r.valId ?? "—"], ["Status", r.status],
  ];
  if (r.refundText) rows.push(["Refund", `${r.refundText} · ref ${r.refundRefId} · ${r.refundedAt}`]);

  return (
    <main className="min-h-screen bg-card px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-[640px]">
        <div className="mb-4 flex justify-between print:hidden">
          <Link href={back} className="text-sm font-semibold text-blue">‹ Back</Link>
          <PrintButton />
        </div>
        <article className="rounded-[32px] bg-white p-6 sm:p-10 print:rounded-none">
          <header className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xl font-bold">LifeLedger</p>
              <p className="text-xs text-secondary">Paid consultation receipt</p>
            </div>
            <div className="text-right text-xs text-secondary">
              <p className="font-semibold text-primary">{r.receiptNo}</p>
              <p>{r.issued}</p>
            </div>
          </header>
          <p className="num mt-8 text-[40px] font-bold leading-none">{r.amountText}</p>
          <p className="mt-1 text-sm text-nav">{r.status === "Refunded" ? "Paid, then refunded" : "Paid in full"} · SSLCommerz {r.mode === "sandbox" ? "sandbox" : "test gateway"}</p>
          <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[140px_1fr] gap-3 py-3"><dt className="text-secondary">{k}</dt><dd className="break-words">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-6 text-[11px] text-secondary">Confirmed only after the SSLCommerz validation API matched this transaction. Full refund when cancelled 12+ hours before the session, or whenever the counsellor cancels.</p>
        </article>
      </div>
    </main>
  );
}
