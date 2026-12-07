// Member 2 · Nafis — AI Money Assistant (Gemini). Conversations are stored per user; ?id= opens one.
import Link from "next/link";
import { Chat, DeleteThread } from "@/components/assistant/Chat";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, cx } from "@/components/ui/primitives";
import * as assistant from "@/server/ai/assistant";
import { fmtDay } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await pageUser();
  const { id } = await searchParams;
  const list = await assistant.threads(user.id);
  const open = id ? await assistant.thread(user.id, id).catch(() => null) : null;

  return (
    <>
      <TopBar search="Search conversations…" initials={initials(user.name)} />
      <PageHeader
        title="AI Money Assistant"
        subtitle="Plain answers about your own numbers — in Bangla or English"
        actions={<Button variant="soft" icon="plus" href="/assistant">New conversation</Button>}
      />
      <div className="mt-6 grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="!p-4 lg:self-start">
          <p className="caption px-1">Conversations</p>
          {list.threads.length === 0 && <p className="mt-2 px-1 text-sm text-secondary">None yet.</p>}
          <ul className="mt-2 max-h-[240px] space-y-1 overflow-y-auto lg:max-h-[520px]">
            {list.threads.map((t) => (
              <li key={t.id} className={cx("flex items-center gap-1 rounded-[12px] pr-1", t.id === open?.id ? "bg-active" : "hover:bg-white/60")}>
                <Link href={`/assistant?id=${t.id}`} className="min-w-0 flex-1 px-3 py-2">
                  <span className="block truncate text-sm">{t.title}</span>
                  <span className="block text-[11px] text-secondary">{fmtDay(t.updatedAt)}</span>
                </Link>
                <DeleteThread id={t.id} />
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-start gap-1.5 px-1 text-[11px] leading-4 text-secondary"><Icon name="lock" size={12} className="mt-0.5 shrink-0" />The assistant sees a masked summary only and can&apos;t change your data.</p>
        </Card>
        <Card>
          {/* key: a different conversation starts a fresh chat component */}
          <Chat key={open?.id ?? "new"} threadId={open?.id ?? null} initial={open?.messages ?? []} starters={list.starters} left={list.usage.left} mode={list.mode} />
        </Card>
      </div>
    </>
  );
}
