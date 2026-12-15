// "How it works": the four steps from pressing "Create free account" to using the plan every day.
// The steps really are a sequence, so they are numbered and joined by a dashed line on wide screens.
import { Icon } from "@/components/ui/Icon";
import { AUTH, CtaLink, h2 } from "./Explained";

const STEPS = [
  { title: "Create your account", text: "Your name, email and a password. Counsellors also add their credentials for an admin to check.", time: "About 1 minute", icon: "user-plus" },
  { title: "Tell us about your life", text: "How you earn, who relies on you and what you must pay each month. This sets your safety target.", time: "About 2 minutes", icon: "list-checks" },
  { title: "Add your money", text: "Type in your wallet balances or import a bank or bKash statement. Put bills and EMIs on the calendar.", time: "At your own pace", icon: "wallet" },
  { title: "Follow your plan", text: "Your dashboard shows what is safe to spend, what is due next and one useful thing to do today.", time: "A minute a day", icon: "list-checks" },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="border-y border-line bg-card/50">
      <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
          <h2 id="how-title" className={h2}>From sign-up to your first plan in four steps</h2>
          <p className="max-w-[34rem] text-[17px] leading-7 text-nav">
            No paperwork and no bank login. This is what happens after you press Create free account.
          </p>
        </div>

        <ol className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Dashed guide joining the step numbers (wide screens only). */}
          <span aria-hidden className="absolute left-6 right-[calc(25%-96px)] top-6 hidden border-t-2 border-dashed border-line lg:block" />
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative">
              <span className="relative grid size-12 place-items-center rounded-full bg-ink text-base font-bold text-white ring-8 ring-[#f6f8fc]">{i + 1}</span>
              <h3 className="mt-6 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-6 text-nav">{s.text}</p>
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-nav">
                <Icon name={s.icon} size={14} />{s.time}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-14 max-w-[22rem]">
          <CtaLink id="steps-signup" href={AUTH.signup} hint="Opens step 1, the short sign-up form. It's free, and you can change your answers later.">
            Start with step 1
          </CtaLink>
        </div>
      </div>
    </section>
  );
}
