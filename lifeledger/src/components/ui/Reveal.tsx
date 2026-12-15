"use client";
// Progressive disclosure: pages show a few headline numbers first and open the details only when asked.
// - ViewModeProvider holds the app-wide "Simple" / "Detailed" choice (saved in the `ll_view` cookie).
// - ViewToggle is the switch in the top bar.
// - Reveal hides a breakdown behind a "Show details" button (open by default in Detailed mode).
// - ShowMore lists the first few items and hides the rest behind "Show N more".
// - The `simple:` Tailwind variant (globals.css) styles anything for Simple mode only, e.g. `simple:hidden` on an
//   explanation sentence. It reads the data-view attribute set here, so it works in server and client components.
// Nothing is removed from the page in Simple mode: every figure is still one click away.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  return (
    <ViewContext.Provider value={{ mode, setMode }}>
      {/* display: contents — this div adds no box, it only carries the mode for the `simple:` variant */}
      <div data-view={mode} className="contents">{children}</div>
    </ViewContext.Provider>
  );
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
 * Like ExpandCard, the card around it works too: on a computer, pointing at the card opens it (moving away closes it
 * again, unless it was clicked), and a click anywhere on the card that isn't a button, link or field opens or closes it.
 */
export function Reveal({ label = "Show details", hideLabel = "Hide details", id, children, className }: { label?: string; hideLabel?: string; id?: string; children: React.ReactNode; className?: string }) {
  // Open in Detailed mode, closed in Simple mode; switching the mode opens or closes every breakdown at once.
  // peek: opened only by pointing at the card, so it closes again when the pointer leaves.
  const [state, setState] = useViewState((mode) => ({ open: mode === "detailed", peek: false }));
  const open = state.open;
  const setOpen = (value: boolean) => setState({ open: value, peek: false });
  // A click while peeking keeps it open; otherwise a click opens or closes it.
  const toggle = () => setState(state.peek ? { open: true, peek: false } : { open: !state.open, peek: false });
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ state, setState, toggle });
  useLayoutEffect(() => { latest.current = { state, setState, toggle }; });

  // The surrounding card (<section>) opens on hover and toggles on click.
  useEffect(() => {
    const card = box.current?.parentElement?.closest("section");
    if (!card) return;
    const enter = (e: PointerEvent) => {
      const { state, setState } = latest.current;
      if (e.pointerType === "mouse" && !state.open) setState({ open: true, peek: true });
    };
    const leave = () => { const { state, setState } = latest.current; if (state.peek) setState({ open: false, peek: false }); };
    const click = (e: MouseEvent) => {
      const { state, setState, toggle } = latest.current;
      if (state.peek) return setState({ open: true, peek: false });
      if ((e.target as HTMLElement).closest("a, button, input, select, textarea, label, [data-expand-keep]")) return;
      if (window.getSelection()?.toString()) return; // the user is selecting text
      toggle();
    };
    card.classList.add("cursor-pointer");
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("click", click);
    return () => {
      card.classList.remove("cursor-pointer");
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
      card.removeEventListener("click", click);
    };
  }, []);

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
    <div ref={box} id={id} className={cx("scroll-mt-24", className)}>
      <button
        onClick={toggle}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-full text-[13px] font-semibold text-blue hover:underline"
      >
        {open ? hideLabel : label}
        <Icon name="chevron-down" size={15} className={cx("transition-transform", open && "rotate-180")} />
      </button>
      <Collapse open={open}><div data-expand-keep className="pt-3">{children}</div></Collapse>
    </div>
  );
}

/**
 * Opens and closes its children with a smooth height animation instead of a jump.
 * How: a one-row grid whose row animates 0fr → 1fr (keyframes `expand` / `collapse` in globals.css); the inner div
 * clips what doesn't fit yet (grid-cols-1 + min-w-0 let long text truncate instead of widening the box). Content that starts open doesn't animate, and closed content is removed from the page
 * once the closing animation ends (so hidden charts aren't rendered).
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  type Phase = "closed" | "opening" | "open" | "closing";
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");
  // Follow `open` during render (React's "adjust state when a prop changes" pattern).
  if (open && (phase === "closed" || phase === "closing")) setPhase("opening");
  if (!open && (phase === "open" || phase === "opening")) setPhase("closing");

  if (phase === "closed") return null;
  const moving = phase === "opening" || phase === "closing";
  return (
    <div
      className={cx("grid min-w-0 grid-cols-1", phase === "opening" && "animate-expand", phase === "closing" && "animate-collapse")}
      onAnimationEnd={(e) => {
        if (e.target !== e.currentTarget) return; // ignore animations inside the content
        setPhase(phase === "closing" ? "closed" : "open");
      }}
    >
      <div className={cx("min-h-0 min-w-0", moving && "overflow-hidden")}>{children}</div>
    </div>
  );
}

/** Shows the first `initial` items; the rest open with "Show N more" (or `moreLabel`). Detailed mode shows all of them. */
export function ShowMore({ items, initial = 3, noun = "more", moreLabel, className }: { items: React.ReactNode[]; initial?: number; noun?: string; moreLabel?: string; className?: string }) {
  const [all, setAll] = useViewState((mode) => mode === "detailed");

  const hidden = items.length - initial;
  const shown = all || hidden <= 0 ? items : items.slice(0, initial);
  const boxRef = useHeightTransition<HTMLDivElement>(all);
  return (
    <>
      <div ref={boxRef} className={className}>{shown}</div>
      {hidden > 0 && (
        <button onClick={() => setAll(!all)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-blue hover:underline">
          {all ? "Show less" : (moreLabel ?? `Show ${hidden} ${noun}`)}
          <Icon name="chevron-down" size={15} className={cx("transition-transform", all && "rotate-180")} />
        </button>
      )}
    </>
  );
}

/** False when the OS asks for less motion, or Settings → "Reduce motion" is on (data-motion="reduce" on the shell). */
export function motionAllowed(el: Element) {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !el.closest('[data-motion="reduce"]');
}

/**
 * Smoothly grows or shrinks a box when `trigger` changes (more rows shown, a group opened, Simple ↔ Detailed…).
 * Put the returned ref on the box. A ResizeObserver remembers the box's latest height; when `trigger` changes, the
 * box animates from that remembered height to its new one (Web Animations API, overflow hidden only while it moves).
 * Because it remembers the height itself, it also works when the change comes from elsewhere (the view-mode toggle).
 */
export function useHeightTransition<T extends HTMLElement>(trigger: unknown) {
  const ref = useRef<T>(null);
  const lastHeight = useRef<number | null>(null);
  const running = useRef<Animation | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => { lastHeight.current = el.offsetHeight; });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Runs after React has updated the page but before the browser paints it, so the jump is never seen.
  useLayoutEffect(() => {
    const el = ref.current;
    const start = lastHeight.current;
    if (!el || start === null) return; // first render: nothing to animate from
    running.current?.cancel(); // clicked again mid-way: measure the real new height, then carry on from where it was
    const end = el.offsetHeight;
    if (start === end || !motionAllowed(el)) return;
    running.current = el.animate(
      [{ height: `${start}px`, overflow: "hidden" }, { height: `${end}px`, overflow: "hidden" }],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [trigger]);

  return ref;
}

