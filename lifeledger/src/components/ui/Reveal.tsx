"use client";
// Progressive disclosure: pages show a few headline numbers first and open the details only when asked.
// - ViewModeProvider holds the app-wide "Simple" / "Detailed" choice (saved in the `ll_view` cookie).
// - ViewToggle is the switch in the top bar.
// - Reveal hides a breakdown behind a "Show details" button (open by default in Detailed mode).
// - ShowMore lists the first few items and hides the rest behind "Show N more".
// Nothing is removed from the page in Simple mode: every figure is still one click away.
import { createContext, useContext, useEffect, useState } from "react";
import { Icon } from "./Icon";
import { cx } from "./primitives";

export type ViewMode = "simple" | "detailed";
export const VIEW_COOKIE = "ll_view";

const ViewContext = createContext<{ mode: ViewMode; setMode: (m: ViewMode) => void }>({ mode: "simple", setMode: () => {} });

export function ViewModeProvider({ initial, children }: { initial: ViewMode; children: React.ReactNode }) {
  const [mode, setModeState] = useState<ViewMode>(initial);
  function setMode(m: ViewMode) {
    setModeState(m);
    document.cookie = `${VIEW_COOKIE}=${m}; path=/; max-age=31536000; samesite=lax`; // remembered for a year
  }
  return <ViewContext.Provider value={{ mode, setMode }}>{children}</ViewContext.Provider>;
}

export const useViewMode = () => useContext(ViewContext);

/**
 * Local state that starts from the view mode and starts again whenever the mode (or `resetKey`) changes.
 * Example: a list shows 10 rows in Simple mode and all rows in Detailed mode; "Load more" changes it locally.
 * The reset happens during render (React's pattern for "adjust state when an input changes"), not in an effect.
 */
export function useViewState<T>(initial: (mode: ViewMode) => T, resetKey: unknown = null) {
  const { mode } = useViewMode();
  const [state, setState] = useState(() => ({ mode, resetKey, value: initial(mode) }));
  let current = state;
  if (state.mode !== mode || state.resetKey !== resetKey) {
    current = { mode, resetKey, value: initial(mode) };
    setState(current);
  }
  return [current.value, (value: T) => setState({ mode, resetKey, value })] as const;
}

/** Two-option pill: Simple (headlines only) or Detailed (every breakdown open). */
export function ViewToggle({ className }: { className?: string }) {
  const { mode, setMode } = useViewMode();
  const options: { key: ViewMode; label: string; icon: string }[] = [
    { key: "simple", label: "Simple", icon: "eye" },
    { key: "detailed", label: "Detailed", icon: "list-checks" },
  ];
  return (
    <div className={cx("flex shrink-0 rounded-full bg-card p-1", className)} role="radiogroup" aria-label="How much to show">
      {options.map((o) => (
        <button
          key={o.key}
          role="radio"
          aria-checked={mode === o.key}
          onClick={() => setMode(o.key)}
          title={o.key === "simple" ? "Show the key numbers only" : "Open every breakdown"}
          className={cx("flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors", mode === o.key ? "bg-ink text-white" : "text-nav hover:text-primary")}
        >
          <Icon name={o.icon} size={14} />
          <span className="hidden sm:inline">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A "Show details" button that opens its children below it. Closed by default in Simple mode, open in Detailed mode.
 * Give it an `id` and any link to `#id` (for example a headline tile) scrolls here and opens it.
 */
export function Reveal({ label = "Show details", hideLabel = "Hide details", id, children, className }: { label?: string; hideLabel?: string; id?: string; children: React.ReactNode; className?: string }) {
  // Open in Detailed mode, closed in Simple mode; switching the mode opens or closes every breakdown at once.
  const [open, setOpen] = useViewState((mode) => mode === "detailed");

  // Opening via a link: /dashboard#cashflow-details opens the Reveal with id "cashflow-details".
  useEffect(() => {
    if (!id) return;
    const check = () => { if (window.location.hash === `#${id}`) setOpen(true); };
    // Also catch a second click on the same link, which doesn't change the hash.
    const onClick = (e: MouseEvent) => { if ((e.target as Element).closest?.(`a[href="#${id}"]`)) setOpen(true); };
    const frame = requestAnimationFrame(check); // page opened with the hash already in the URL
    window.addEventListener("hashchange", check);
    document.addEventListener("click", onClick);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", check); document.removeEventListener("click", onClick); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- setOpen is recreated each render but always sets this Reveal

  return (
    <div id={id} className={cx("scroll-mt-24", className)}>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-full text-[13px] font-semibold text-blue hover:underline"
      >
        {open ? hideLabel : label}
        <Icon name="chevron-down" size={15} className={cx("transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** Shows the first `initial` items; the rest open with "Show N more". Detailed mode shows all of them. */
export function ShowMore({ items, initial = 3, noun = "more", className }: { items: React.ReactNode[]; initial?: number; noun?: string; className?: string }) {
  const [all, setAll] = useViewState((mode) => mode === "detailed");

  const hidden = items.length - initial;
  const shown = all || hidden <= 0 ? items : items.slice(0, initial);
  return (
    <>
      <div className={className}>{shown}</div>
      {hidden > 0 && (
        <button onClick={() => setAll(!all)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-blue hover:underline">
          {all ? "Show less" : `Show ${hidden} ${noun}`}
          <Icon name="chevron-down" size={15} className={cx("transition-transform", all && "rotate-180")} />
        </button>
      )}
    </>
  );
}
