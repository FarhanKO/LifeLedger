// Printable tax summary for the year (Member 3 · Taufiqur). The sidebar and top bar are hidden when printing.
import { PrintButton } from "@/components/ui/PrintButton";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";

export default async function TaxReportPage() {
  const user = await pageUser();
  const r = await tax.report(user.id);
  return (
    <article className="mx-auto max-w-[760px] py-4 print:py-0">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <Button icon="chevron-left" href="/tax">Back</Button>
        <PrintButton />
      </div>
      <header className="border-b-2 border-ink pb-4">
        <p className="caption">LifeLedger · tax summary</p>
        <h1 className="mt-1 text-2xl font-bold">Fiscal year {r.fiscalYear}</h1>
        <p className="text-sm text-secondary">{r.name} · {r.profile.categoryLabel} · {r.profile.locationLabel} · generated {r.generatedOn}</p>
      </header>

      <Section title="Income">
        <Row label="Salary" value={r.profile.grossSalaryText} />
        <Row label="Festival bonus" value={r.profile.festivalBonusText} />
        <Row label="Freelance" value={r.profile.freelanceIncomeText} />
        <Row label="Business" value={r.profile.businessIncomeText} />
        <Row label="Interest, rent & other" value={r.profile.otherIncomeText} />
        <Row label="Salary exemption" value={`− ${r.income.exemptionText}`} />
        {r.income.freelanceExempt > 0 && <Row label="Freelance exemption (IT-enabled services)" value={`− ${r.income.freelanceExemptText}`} />}
        <Row label="Taxable income" value={r.income.taxableText} bold />
      </Section>

      <Section title="Tax by slab">
        {r.slabs.map((s) => <Row key={s.label} label={`${s.label} · ${s.portionText} at ${s.ratePct}%`} value={s.taxText} />)}
        <Row label="Gross tax" value={r.grossText} bold />
      </Section>

      <Section title="Investment rebate">
        {r.investments.map((i) => <Row key={i.id} label={`${i.option} · ${i.label}`} value={i.amountText} />)}
        <Row label="Eligible investment" value={r.investedText} />
        <Row label="Rebate" value={`− ${r.rebateText}`} />
        <p className="mt-1 text-xs text-secondary">{r.rule}</p>
      </Section>

      <Section title="Result">
        <Row label="Tax for the year" value={r.payableText} bold />
        <Row label="Already paid (at source or in advance)" value={`− ${r.paidText}`} />
        <Row label={r.refund > 0 ? "To claim back" : "Still to pay"} value={r.refund > 0 ? r.refundText : r.dueText} bold />
        <Row label="Minimum tax for your area" value={r.minimumText} />
        <Row label="Most rebate possible" value={r.bestRebateText} />
        <p className="mt-2 text-sm">{r.deadline.text}</p>
      </Section>
      <p className="mt-8 text-xs text-secondary">An estimate for planning from LifeLedger&apos;s own rules for FY {r.fiscalYear} — not a filed return. Check with the NBR e-return or a Verified Counsellor before filing.</p>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 border-b border-line py-1.5 text-sm ${bold ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}
