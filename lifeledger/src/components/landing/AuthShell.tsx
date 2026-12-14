// Shared frame for /login and /signup: a photo panel with what you get (wide screens) and the form on the right.
// Phones see a short photo banner above the form instead. "Back to home" returns to the homepage.
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Logo } from "@/components/shell/Sidebar";
import { Icon } from "@/components/ui/Icon";

export function AuthShell({ image, alt, title, points, children }: {
  image: StaticImageData;
  alt: string;
  title: string;
  points: string[];
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden lg:block">
        <div className="sticky top-0 h-screen p-4">
          <div className="relative h-full overflow-hidden rounded-[36px] bg-ink">
            <Image src={image} alt={alt} fill priority placeholder="blur" sizes="50vw" className="object-cover" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#14161f]/90 via-[#14161f]/35 to-[#14161f]/10" />
            <Link href="/" className="absolute left-8 top-8 flex items-center gap-3 text-white">
              <span className="grid size-9 place-items-center rounded-[10px] bg-white text-ink"><Icon name="trending-up" size={20} /></span>
              <span className="text-xl font-semibold">LifeLedger</span>
            </Link>
            <div className="absolute inset-x-0 bottom-0 p-10 text-white xl:p-12">
              <h2 className="max-w-md text-[32px] font-bold leading-[1.1] tracking-[-0.025em]">{title}</h2>
              <ul className="mt-6 space-y-3">
                {points.map((p) => (
                  <li key={p} className="flex gap-3 text-[15px] leading-6 text-white/85">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="check" size={12} strokeWidth={2.5} /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </aside>

      <section className="flex min-h-screen flex-col px-5 py-5 sm:px-10 sm:py-8">
        <div className="flex items-center justify-between gap-4">
          <span className="lg:invisible"><Logo /></span>
          <Link href="/" className="inline-flex h-10 items-center gap-1.5 rounded-[12px] px-3 text-sm font-semibold text-nav hover:bg-card hover:text-primary" title="Go back to the LifeLedger homepage. Nothing you typed here is saved.">
            <Icon name="chevron-left" size={16} />Back to home
          </Link>
        </div>

        <div className="relative mt-6 aspect-[16/7] overflow-hidden rounded-[28px] bg-card lg:hidden">
          <Image src={image} alt={alt} fill placeholder="blur" sizes="(max-width: 1023px) 100vw, 1px" className="object-cover" />
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-10">{children}</div>
      </section>
    </main>
  );
}
