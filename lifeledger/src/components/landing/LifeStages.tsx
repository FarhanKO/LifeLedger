// "Built around your stage of life": four photo cards, one per life stage the onboarding assessment knows.
// Each says, in one line, what LifeLedger does differently for that stage. Phones swipe sideways; wider screens show a grid.
// Hovering a card lifts it a little and slowly zooms its photo.
import Image, { type StaticImageData } from "next/image";
import family from "@/assets/landing/stage-family.jpg";
import freelancer from "@/assets/landing/stage-freelancer.jpg";
import parents from "@/assets/landing/stage-parents.jpg";
import student from "@/assets/landing/stage-student.jpg";
import { Icon } from "@/components/ui/Icon";
import { h2 } from "./Explained";

const STAGES: { title: string; text: string; change: string; icon: string; image: StaticImageData; alt: string }[] = [
  {
    title: "Students and first jobs",
    text: "A simple monthly budget, your first month of savings, and tips that explain the basics without jargon.",
    change: "Starts with a 3-month goal",
    icon: "graduation-cap",
    image: student,
    alt: "A student working on a laptop on a park bench",
  },
  {
    title: "Freelancers and changing income",
    text: "Your plan is built on your lowest month of the last six, so one slow month never breaks it.",
    change: "+3 months for changing income",
    icon: "laptop",
    image: freelancer,
    alt: "A smiling young woman working on a laptop in a café",
  },
  {
    title: "Families with children",
    text: "Rent, school fees, Eid and Puja shopping planned ahead, with a budget you can share at home.",
    change: "Festival money set aside early",
    icon: "users",
    image: family,
    alt: "A mother and her young daughter in festive clothes, laughing together",
  },
  {
    title: "Supporting your parents",
    text: "Money you send home every month is planned as a fixed cost, and remittances from abroad are tracked.",
    change: "+1 month per person you support",
    icon: "heart-handshake",
    image: parents,
    alt: "Grandparents standing together, holding their grandchild",
  },
];

export function LifeStages() {
  return (
    <section aria-labelledby="stages-title" className="mx-auto max-w-[1200px] px-5 pt-20 sm:px-8 lg:pt-28">
      <div className="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
        <h2 id="stages-title" className={h2}>Built around your stage of life</h2>
        <p className="max-w-[34rem] text-[17px] leading-7 text-nav">
          Answer a few questions once. LifeLedger then sets your safety target, reminders and tips to match how you earn
          and who you look after, and changes them when your life does.
        </p>
      </div>

      <ul className="-mx-5 mt-12 flex snap-x snap-mandatory scroll-px-5 gap-4 [scrollbar-width:none] overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 lg:gap-5">
        {STAGES.map((s) => (
          <li key={s.title} className="w-[80%] shrink-0 snap-start sm:w-auto">
            <article className="group relative flex aspect-[2/3] flex-col justify-end overflow-hidden rounded-[28px] bg-ink text-white transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_32px_60px_-28px_rgba(20,22,31,0.55)]">
              <Image src={s.image} alt={s.alt} fill placeholder="blur" sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 80vw" className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]" />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#14161f]/90 via-[#14161f]/35 to-transparent transition-opacity duration-500 group-hover:opacity-90" />
              <span className="absolute left-4 top-4 grid size-10 place-items-center rounded-full bg-white/90 text-ink backdrop-blur"><Icon name={s.icon} size={18} /></span>
              <div className="relative p-5">
                <h3 className="text-lg font-semibold leading-snug">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-white/85">{s.text}</p>
                <p className="mt-4 inline-flex rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur">{s.change}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
