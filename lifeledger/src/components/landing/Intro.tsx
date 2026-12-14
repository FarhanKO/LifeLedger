// Intro screen shown while the homepage loads: the logo, the name and three bars growing (the same
// "money going up" idea as the phone in the hero). Pure CSS: it fades away by itself after about 1.4 s,
// even before the page's JavaScript has loaded. People who ask for less motion never see it.
import { Icon } from "@/components/ui/Icon";

export function Intro() {
  return (
    <div
      aria-hidden
      className="hero pointer-events-none fixed inset-0 z-[70] grid place-items-center animate-intro-out [animation-delay:1.4s] motion-reduce:hidden"
    >
      <div className="flex flex-col items-center text-center">
        <span className="grid size-16 place-items-center rounded-[20px] bg-ink text-white animate-pop-in">
          <Icon name="trending-up" size={32} />
        </span>
        <p className="mt-5 text-[32px] font-bold tracking-[-0.03em] text-primary animate-rise-in [animation-delay:150ms]">LifeLedger</p>
        <p className="mt-1.5 text-[15px] text-nav animate-rise-in [animation-delay:250ms]">Money planning for life in Bangladesh</p>
        <div className="mt-8 flex h-12 items-end gap-2">
          {[40, 65, 100].map((h, i) => (
            <span
              key={h}
              className={`w-3.5 origin-bottom animate-bar-grow rounded-full ${i === 2 ? "bg-green" : "bg-blue/50"}`}
              style={{ height: `${h}%`, animationDelay: `${350 + i * 120}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
