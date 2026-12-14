// Admin · Help Center articles (create, edit, hide, delete) with how helpful readers found each one.
import { HelpArticles } from "@/components/admin/HelpArticles";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import { TOPICS } from "@/server/modules/support/rules";
import * as support from "@/server/modules/support/service";

export default async function AdminHelpPage() {
  const user = await pageUser();
  const articles = await support.adminArticles();
  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader
        title="Help articles"
        subtitle={`${articles.length} articles · ${articles.filter((a) => !a.published).length} hidden · users and counsellors each see their own guides`}
        actions={<><Button icon="eye" href="/help">View Help Center</Button><Button icon="inbox" href="/admin/support">Support queue</Button></>}
      />
      <HelpArticles articles={articles} topics={TOPICS} />
    </>
  );
}
