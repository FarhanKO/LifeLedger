// Admin reference data for Module 3: tax-year rules, investment options and providers, MFS fees,
// life-event templates, the AI assistant's daily limit and the ML model card. All of it lives in the database.
import { AssistantLimitCard, FeesCard, OptionsCard, TaxYearCard, TemplatesCard } from "@/components/admin/ReferenceData";
import { MlModelsCard } from "@/components/admin/MlModelsCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import * as assistant from "@/server/ai/assistant";
import { pageUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import * as lifeevents from "@/server/modules/lifeevents/service";
import * as ml from "@/server/modules/ml/service";
import * as tax from "@/server/modules/tax/service";

export default async function ReferencePage() {
  const user = await pageUser();
  const [taxData, fees, templates, ai, models] = await Promise.all([tax.adminData(), household.listFees(), lifeevents.templates(), assistant.settings(), ml.modelCard()]);
  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader title="Reference data" subtitle="The rules and tables the planners read — update them when NBR, banks or MFS providers change theirs" />
      <div className="mt-6 space-y-4">
        <TaxYearCard years={taxData.years} />
        <OptionsCard options={taxData.options} />
        <div className="grid gap-4 lg:grid-cols-2">
          <FeesCard fees={fees} />
          <div className="space-y-4">
            <AssistantLimitCard limit={ai.dailyLimit} mode={ai.mode} />
            <TemplatesCard templates={templates} />
          </div>
        </div>
        <MlModelsCard card={models} />
      </div>
    </>
  );
}
