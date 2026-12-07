// Community Forum (Member 4 · Shifat): topic boards, anonymous questions, verified-counsellor answers.
import { Forum } from "@/components/community/Forum";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { BOARDS, type Board } from "@/server/modules/forum/rules";

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const user = await pageUser();
  const { board } = await searchParams;
  const valid = BOARDS.includes(board as Board) ? (board as Board) : undefined;
  const posts = await forum.posts(user.id, { board: valid });
  return (
    <>
      <TopBar search="Search the community…" initials={initials(user.name)} />
      <PageHeader
        title="Community"
        subtitle="Money questions and experiences — post anonymously; verified counsellors answer too"
        actions={user.role === "USER" ? <Button variant="soft" icon="users" href="/counsellors">Find a counsellor</Button> : undefined}
      />
      <Forum initial={posts} initialBoard={valid ?? ""} canPost />
    </>
  );
}
