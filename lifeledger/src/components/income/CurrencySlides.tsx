"use client";
// One slide per currency (USD, EUR, SAR…). With several currencies the boxes sit side by side and
// scroll sideways (swipe on a phone); the currency tabs above jump to a box and show which one is in view.
import { useRef, useState } from "react";
import { cx } from "@/components/ui/primitives";

export function CurrencySlides({ currencies, children }: { currencies: string[]; children: React.ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  function go(i: number) {
    const slide = track.current?.children[i] as HTMLElement | undefined;
    if (slide && track.current) track.current.scrollTo({ left: slide.offsetLeft - track.current.offsetLeft, behavior: "smooth" });
  }

  // The slide whose left edge is closest to the track's left edge is the one in view.
  function onScroll() {
    const t = track.current;
    if (!t) return;
    const lefts = [...t.children].map((c) => Math.abs((c as HTMLElement).offsetLeft - t.offsetLeft - t.scrollLeft));
    setActive(lefts.indexOf(Math.min(...lefts)));
  }

  if (currencies.length === 1) return <>{children}</>;
  return (
    <>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Currencies">
        {currencies.map((c, i) => (
          <button key={c} role="tab" aria-selected={active === i} onClick={() => go(i)} className={cx("h-8 rounded-full px-3.5 text-[13px] font-semibold transition-colors", active === i ? "bg-ink text-white" : "bg-card text-nav hover:bg-active")}>
            {c}
          </button>
        ))}
      </div>
      <div ref={track} onScroll={onScroll} className="mt-3 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]">
        {children.map((child, i) => (
          <div key={currencies[i]} className="w-[88%] shrink-0 snap-start sm:w-[calc(50%-8px)]">{child}</div>
        ))}
      </div>
    </>
  );
}
