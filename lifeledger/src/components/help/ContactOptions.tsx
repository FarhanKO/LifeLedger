// "Still need help?" — the ways to get a person, chosen by role. Server component.
// The reply times come from support/rules (RESPONSE_HOURS), the same numbers that set each ticket's due time.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { RESPONSE_HOURS } from "@/server/modules/support/rules";

type Option = { href: string; icon: string; title: string; text: string };

export function ContactOptions({ role, openTickets }: { role: string; openTickets: number }) {
  const support: Option = {
    href: "/support?new=1", icon: "mail", title: "Contact support",
    text: `A person replies within ${RESPONSE_HOURS.NORMAL} support hours (Sun–Thu, 9 am–5 pm). Money or account problems: within ${RESPONSE_HOURS.HIGH}.`,
  };
  const requests: Option = {
    href: "/support", icon: "inbox", title: "Your requests",
    text: openTickets > 0 ? `${openTickets} open — see replies and answer them.` : "See past requests and their replies.",
  };
  const byRole: Record<string, Option[]> = {
    USER: [
      support, requests,
      { href: "/emergency-help", icon: "alert", title: "Money emergency?", text: "Helplines, legal aid and the fastest counsellor slot, in one place." },
      { href: "/counsellors", icon: "users", title: "Talk to a counsellor", text: "Personal advice comes only from admin-verified counsellors." },
      { href: "/community", icon: "community", title: "Ask the community", text: "Questions from other people in Bangladesh, answered by members and counsellors." },
    ],
    COUNSELLOR: [support, requests, { href: "/community", icon: "community", title: "Community", text: "Answer questions; your replies carry the Verified Counsellor badge." }],
    ADMIN: [
      { href: "/admin/support", icon: "inbox", title: "Support queue", text: "Answer requests, most urgent first." },
      { href: "/admin/help", icon: "pencil", title: "Manage articles", text: "Write, edit and hide Help Center articles." },
    ],
  };

  return (
    <section className="mt-10" aria-labelledby="contact-heading">
      <h2 id="contact-heading" className="text-[20px] font-semibold">{role === "ADMIN" ? "Support tools" : "Still need help?"}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(byRole[role] ?? byRole.USER).map((o) => (
          <Link key={o.href} href={o.href} className="group flex gap-3 rounded-[20px] border border-line bg-white p-4 transition-colors hover:bg-card">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-active text-blue"><Icon name={o.icon} size={18} /></span>
            <span>
              <span className="flex items-center gap-1 text-[15px] font-semibold">{o.title}<Icon name="arrow-right" size={14} className="opacity-0 transition-opacity group-hover:opacity-100" /></span>
              <span className="mt-0.5 block text-[13px] leading-5 text-nav">{o.text}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
