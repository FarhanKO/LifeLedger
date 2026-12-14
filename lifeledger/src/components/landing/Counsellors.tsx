// "Talk to a real person": what booking a verified counsellor is like, the top-rated approved counsellors
// (read from the database), and the public emergency helplines from the admin-maintained Emergency Help Directory.
import Image from "next/image";
import talk from "@/assets/landing/counsellor-talk.jpg";
import { AVATAR } from "@/components/counsellors/types";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { CtaLink, h2 } from "./Explained";
import type { ShowcaseCounsellor } from "./Features";

export type Helpline = { id: string; title: string; subtitle: string; action: string; phone: string | null };

const POINTS = [
  { icon: "credit-card", text: "Pay by bKash, Nagad or card. You see the fee before you book." },
  { icon: "video", text: "Meet on Google Meet from home, then get a written action plan." },
  { icon: "lock", text: "Share your numbers only if you choose, for a set time. You can see every time they looked." },
];

export function Counsellors({ team, helplines }: { team: { count: number; topics: number; counsellors: ShowcaseCounsellor[] } | null; helplines: Helpline[] }) {
  return (
    <section id="counsellors" aria-labelledby="counsellors-title" className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 lg:pb-28">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="relative">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[40px] bg-card">
            <Image src={talk} alt="Two men in conversation at home, one listening closely as the other explains" fill placeholder="blur" sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
          </div>
          {team && team.count > 0 && (
            <div className="absolute inset-x-4 bottom-4 rounded-[22px] bg-white/95 p-4 shadow-[0_24px_48px_-20px_rgba(20,22,31,0.35)] backdrop-blur sm:inset-x-auto sm:bottom-[-28px] sm:right-6 sm:w-[280px]">
              <p className="flex items-center gap-2 text-sm font-semibold"><Icon name="badge-check" size={18} className="text-blue" />Verified Counsellor</p>
              <p className="mt-1 text-[13px] leading-5 text-secondary">
                {team.count} {team.count === 1 ? "counsellor" : "counsellors"} checked by our admins, covering {team.topics} {team.topics === 1 ? "topic" : "topics"}.
              </p>
            </div>
          )}
        </div>

        <div>
          <h2 id="counsellors-title" className={h2}>Talk to a real person when it matters</h2>
          <p className="mt-5 text-[17px] leading-7 text-nav">
            The app does the maths. For big decisions, like rescheduling a loan or planning for a new baby, book a counsellor.
            On LifeLedger, personal advice only comes from people whose credentials an admin has checked.
          </p>
          <ul className="mt-7 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p.icon} className="flex gap-3 text-[15px] leading-6">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-bg text-blue"><Icon name={p.icon} size={16} /></span>
                {p.text}
              </li>
            ))}
          </ul>

          {team && team.counsellors.length > 0 && (
            <ul className="mt-8 divide-y divide-line rounded-[24px] border border-line" aria-label="Top-rated counsellors">
              {team.counsellors.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-3.5">
                  <span className={cx("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold", AVATAR[c.tone] ?? AVATAR.blue)}>{c.initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[15px] font-semibold">{c.name}<Icon name="badge-check" size={15} className="text-blue" /></span>
                    <span className="block truncate text-xs text-secondary">{c.credential} · {c.experienceYears} years</span>
                  </span>
                  <span className="text-right">
                    <span className="flex items-center justify-end gap-1 text-sm font-semibold"><Icon name="star" size={13} className="fill-amber text-amber" />{c.rating}</span>
                    <span className="num block text-xs text-secondary">{c.feeText} / {c.minutes} min</span>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <CtaLink id="find-counsellor" href="/signup" icon="search" hint="Booking needs a free account, so your sessions, receipts and action plans stay in one place.">
              Find a counsellor
            </CtaLink>
            <CtaLink id="apply-counsellor" href="/signup?role=counsellor" variant="secondary" hint="For financial professionals. Add your credentials; an admin checks them before your profile goes live.">
              Apply as a counsellor
            </CtaLink>
          </div>
        </div>
      </div>

      {helplines.length > 0 && (
        <div className="mt-16 rounded-[32px] bg-red-bg/60 p-6 sm:p-8 lg:flex lg:items-start lg:justify-between lg:gap-12">
          <div className="max-w-md">
            <p className="flex items-center gap-2.5 text-lg font-semibold"><Icon name="heart-pulse" size={22} className="text-red" />In a crisis right now?</p>
            <p className="mt-2 text-sm leading-6 text-nav">
              These numbers work without an account. After you sign up, Emergency Help also has ready-made letters to your bank
              and books the right counsellor for the problem.
            </p>
          </div>
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:mt-0 lg:max-w-[600px]">
            {helplines.map((h) => (
              <li key={h.id}>
                <a href={`tel:${h.phone}`} aria-describedby={`helpline-${h.id}`} className="inline-flex h-12 items-center gap-2.5 rounded-[14px] bg-white px-5 text-[15px] font-semibold text-primary transition-colors hover:bg-red hover:text-white">
                  <Icon name="phone" size={17} />Call {h.title}
                </a>
                <p id={`helpline-${h.id}`} className="mt-2 text-[13px] leading-5 text-nav">{h.action}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
