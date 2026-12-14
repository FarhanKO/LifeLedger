"use client";
// The feature explorer: four group buttons (tabs) and, under them, the chosen group's features with a preview.
// Each tab button carries its own one-line explanation. Arrow keys move between tabs, as screen-reader users expect.
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";

export type FeatureGroup = {
  key: string;
  title: string;
  about: string; // shown inside the tab button
  icon: string;
  features: { name: string; text: string; icon: string }[];
};

export function FeatureTabs({ groups, previews }: { groups: FeatureGroup[]; previews: Record<string, React.ReactNode> }) {
  const [active, setActive] = useState(groups[0].key);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const group = groups.find((g) => g.key === active) ?? groups[0];

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + groups.length) % groups.length;
    setActive(groups[next].key);
    tabs.current[next]?.focus();
  }

  return (
    <>
      <div role="tablist" aria-label="Feature groups" className="-mx-5 flex snap-x scroll-px-5 gap-3 [scrollbar-width:none] overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {groups.map((g, i) => {
          const selected = g.key === group.key;
          return (
            <button
              key={g.key}
              ref={(el) => { tabs.current[i] = el; }}
              type="button"
              role="tab"
              id={`tab-${g.key}`}
              aria-selected={selected}
              aria-controls={`panel-${g.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(g.key)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cx(
                "flex w-[74%] shrink-0 snap-start items-center gap-3.5 rounded-[24px] p-4 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue sm:w-auto",
                selected ? "bg-ink text-white" : "bg-card text-primary hover:bg-active",
              )}
            >
              <span className={cx("grid size-11 shrink-0 place-items-center rounded-[14px]", selected ? "bg-white/12 text-white" : "bg-white text-primary")}>
                <Icon name={g.icon} size={19} />
              </span>
              <span>
                <span className="block text-base font-semibold">{g.title}</span>
                <span className={cx("mt-0.5 block text-sm leading-5", selected ? "text-white/70" : "text-secondary")}>{g.about}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* key= remounts the panel, so the fade plays each time the group changes. */}
      <div key={group.key} role="tabpanel" id={`panel-${group.key}`} aria-labelledby={`tab-${group.key}`} className="mt-5 grid animate-fade-in gap-5 lg:grid-cols-[1fr_1.05fr]">
        <ul className="grid content-start gap-2 rounded-[32px] bg-card p-2.5 sm:p-3">
          {group.features.map((f) => (
            <li key={f.name} className="flex gap-4 rounded-[22px] bg-white p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-card text-primary"><Icon name={f.icon} size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">{f.name}</h3>
                <p className="mt-1 text-sm leading-[22px] text-nav">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="hero flex flex-col justify-center rounded-[32px] p-4 sm:p-7">{previews[group.key]}</div>
      </div>
    </>
  );
}
