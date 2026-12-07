// One community question with its replies.
import { notFound } from "next/navigation";
import { PostThread } from "@/components/community/PostThread";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { ApiError } from "@/server/core/http";
import { pageUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  const { id } = await params;
  const thread = await forum.post(user.id, id).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  return (
    <>
      <TopBar search="Search the community…" initials={initials(user.name)} />
      <PageHeader title={`${thread.board} board`} subtitle="Community answers are general information, not personal advice" />
      <PostThread initial={thread} isCounsellor={user.role === "COUNSELLOR"} />
    </>
  );
}
