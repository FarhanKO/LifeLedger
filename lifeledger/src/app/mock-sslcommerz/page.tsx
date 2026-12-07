// Offline twin of the SSLCommerz hosted payment page (PAYMENT_MODE=mock). Like the real gateway it posts
// the result back to /api/payments/sslcommerz/return, which validates it and redirects to the session.
// A successful payment carries a val_id "mock_<tran_id>_<METHOD>" that the mock validation API accepts.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import * as consultations from "@/server/modules/consultations/service";

const METHOD: Record<string, { label: string; icon: string }> = {
  BKASH: { label: "bKash", icon: "smartphone" }, NAGAD: { label: "Nagad", icon: "smartphone" }, CARD: { label: "Card (Visa · Dutch-Bangla)", icon: "credit-card" },
};

export default async function MockGatewayPage({ searchParams }: { searchParams: Promise<{ tran_id?: string }> }) {
  const { tran_id } = await searchParams;
  const info = tran_id ? await consultations.checkoutInfo(tran_id) : null;
  const m = info ? METHOD[info.method] : null;

  return (
    <main className="grid min-h-screen place-items-center bg-card px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[32px] bg-white p-6 shadow-sm sm:p-8">
        <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-secondary">
          <span>SSLCommerz · test gateway</span><span className="rounded-full bg-amber-bg px-2 py-0.5 text-amber">Mock</span>
        </p>
        {!info ? (
          <p className="mt-6 text-sm text-red">Unknown transaction. <Link href="/sessions" className="font-semibold text-blue">Back to sessions</Link></p>
        ) : info.status !== "INITIATED" ? (
          <p className="mt-6 text-sm text-nav">This payment is already {info.status.toLowerCase()}. <Link href="/sessions" className="font-semibold text-blue">Back to sessions</Link></p>
        ) : (
          <>
            <p className="mt-6 text-xs text-secondary">Paying LifeLedger</p>
            <p className="num mt-1 text-[32px] font-bold">{info.amountText}</p>
            <p className="mt-1 text-[13px] text-nav">{info.item}</p>
            <p className="mt-5 flex items-center gap-3 rounded-[20px] bg-card p-4 text-sm font-semibold"><Icon name={m!.icon} size={18} />{m!.label}</p>
            <p className="mt-2 text-[11px] text-secondary">Transaction {info.tranId}. No real money moves — this page stands in for the SSLCommerz sandbox when no store keys are set.</p>
            <div className="mt-6 space-y-2">
              <Result tranId={info.tranId} status="VALID" valId={`mock_${info.tranId}_${info.method}`} label={`Pay ${info.amountText}`} primary />
              <div className="grid grid-cols-2 gap-2">
                <Result tranId={info.tranId} status="FAILED" label="Simulate failure" />
                <Result tranId={info.tranId} status="CANCELLED" label="Cancel" />
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

/** A plain HTML form post — exactly what the real gateway does to the success/fail/cancel URL. */
function Result({ tranId, status, valId, label, primary }: { tranId: string; status: string; valId?: string; label: string; primary?: boolean }) {
  return (
    <form method="post" action="/api/payments/sslcommerz/return">
      <input type="hidden" name="tran_id" value={tranId} />
      <input type="hidden" name="status" value={status} />
      {valId && <input type="hidden" name="val_id" value={valId} />}
      <button className={primary ? "h-12 w-full rounded-[14px] bg-ink text-[15px] font-semibold text-white" : "h-11 w-full rounded-[14px] border border-line bg-white text-sm font-semibold text-nav"}>{label}</button>
    </form>
  );
}
