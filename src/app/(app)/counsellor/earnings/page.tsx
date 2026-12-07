// Counsellor earnings (Member 4 · Shifat): every validated SSLCommerz payment for this counsellor's sessions,
// minus the platform commission that applied when it was paid; refunded payments earn nothing.
import Link from "next/link";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

export default async function EarningsPage() {
  const user = await pageUser();
  const e = await consultations.earningsFor(user).catch(() => null);
  return (
    <>
      <TopBar search="Search payments…" initials={initials(user.name)} />
      <PageHeader title="Earnings" subtitle={`Paid sessions after the platform commission (now ${e?.commissionPct ?? 10}%, set by the admin)`} actions={<Button icon="chevron-left" href="/counsellor">Desk</Button>} />
      {!e ? (
        <Card className="mt-6 text-sm text-secondary">This login has no counsellor profile.</Card>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["You earned", e.totals.netText, "text-green"], ["Paid by users", e.totals.grossText, ""], ["Commission", e.totals.commissionText, ""], ["Refunded", e.totals.refundedText, "text-red"]].map(([label, value, tone]) => (
              <Card key={label} className="!p-4"><p className="text-xs text-secondary">{label}</p><p className={`num mt-1 text-2xl font-bold ${tone}`}>{value}</p></Card>
            ))}
          </div>
          <Card className="mt-4">
            <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Payments</h2><Chip tone="ink">{e.totals.sessions} paid sessions</Chip></div>
            {e.rows.length === 0 && <p className="mt-3 text-sm text-secondary">No paid sessions yet.</p>}
            {/* Table on wide screens, cards on phones */}
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-secondary">{["Paid", "User", "Session", "Method", "Fee", "Commission", "You earn", ""].map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {e.rows.map((r) => (
                    <tr key={r.tranId} className="border-t border-line">
                      <td className="py-2.5 pr-3">{r.date}</td>
                      <td className="pr-3">{r.user}</td>
                      <td className="pr-3"><Link href={`/counsellor/sessions/${r.bookingId}`} className="text-blue">{r.session}</Link></td>
                      <td className="pr-3">{r.method}</td>
                      <td className="num pr-3">{r.feeText}</td>
                      <td className="num pr-3 text-secondary">{r.commissionText}</td>
                      <td className="num pr-3 font-semibold">{r.netText}</td>
                      <td><Chip tone={r.status === "Refunded" ? "red" : "green"}>{r.status}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-2 md:hidden">
              {e.rows.map((r) => (
                <Link key={r.tranId} href={`/counsellor/sessions/${r.bookingId}`} className="block rounded-inner bg-white p-3 text-[13px]">
                  <span className="flex justify-between"><b>{r.user} · {r.date}</b><Chip tone={r.status === "Refunded" ? "red" : "green"}>{r.status}</Chip></span>
                  <span className="mt-1 block text-secondary">{r.session} · {r.method}</span>
                  <span className="mt-1 block">Fee {r.feeText} · commission {r.commissionText} · <b>you earn {r.netText}</b></span>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
    </>
  );
}
