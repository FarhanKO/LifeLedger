"use client";
// My support requests, with the "Contact support" form. /support?new=1 opens the form straight away
// (the Help Center's "Contact support" links use it).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Empty } from "@/components/ui/primitives";
import { NewTicket } from "./NewTicket";
import { STATUS_TEXT, type TicketSummary } from "./types";

export function SupportRequests({ tickets, categories, startOpen }: { tickets: TicketSummary[]; categories: Record<string, string>; startOpen: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(startOpen);

  function close() {
    setCreating(false);
    if (startOpen) router.replace("/support"); // drop ?new=1 so a refresh does not reopen it
  }

  return (
    <>
      <div className="mt-6 flex justify-end">
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>New request</Button>
      </div>
      <Card className="mt-4">
        {tickets.length === 0 ? (
          <Empty icon="inbox" text="You have not contacted support yet. Most answers are already in the Help Center — and if not, a person replies here.">
            <Button variant="soft" icon="search" href="/help">Search the Help Center</Button>
          </Empty>
        ) : (
          <ul className="space-y-2">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/support/${t.id}`} className="flex flex-col gap-2 rounded-inner bg-white p-4 transition-colors hover:bg-active sm:flex-row sm:items-center">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-secondary">
                      <span className="font-semibold text-nav">{t.ref}</span>· {t.categoryLabel} · opened {t.opened}
                    </span>
                    <span className="mt-1 block truncate text-[15px] font-semibold">{t.subject}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {t.status === "ANSWERED" && <Icon name="message" size={16} className="text-blue" />}
                    <Chip tone={STATUS_TEXT[t.status].tone} dot>{STATUS_TEXT[t.status].label}</Chip>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {creating && <NewTicket categories={categories} onClose={close} />}
    </>
  );
}
