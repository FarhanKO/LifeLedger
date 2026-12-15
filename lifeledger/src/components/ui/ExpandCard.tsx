"use client";
// A card that shows its headline only and opens the rest when you click (or tap) anywhere on it.
// Simple view starts it closed, Detailed view starts it open. Pieces that go inside it:
//   <WhenOpen>…</WhenOpen>   shown only while the card is open (smooth height animation; `inline` = no animation)
//   <ExpandChevron />        the small arrow button: shows it can open, and is the keyboard way to open it
//   <ExpandLink label="…" /> a blue "See all…" link that does the same
// `hover`: on a computer, pointing at the card opens it too and moving away closes it again — unless it was clicked.
import { createContext, useContext } from "react";
import { Icon } from "./Icon";
import { cardClass, cx } from "./primitives";
import { Collapse, useViewState } from "./Reveal";

const ExpandContext = createContext<{ open: boolean; toggle: () => void } | null>(null);

type Props = {
  children: React.ReactNode;
  className?: string;
  hero?: boolean;
  bare?: boolean; // no card background or padding: the caller styles it
  hover?: boolean;
  as?: "section" | "li" | "div";
  id?: string;
};

export function ExpandCard({ children, className, hero = false, bare = false, hover = false, as: Tag = "section", id }: Props) {
  // open: shown or not · peek: opened by pointing at it only, so it closes again when the pointer leaves
  const [state, setState] = useViewState((mode) => ({ open: mode === "detailed", peek: false }));
  // A click while peeking keeps it open; otherwise a click opens or closes it.
  const toggle = () => setState(state.peek ? { open: true, peek: false } : { open: !state.open, peek: false });

  function onClick(e: React.MouseEvent) {
    const target = e.target as HTMLElement;
    // Opened by pointing at it: any click inside keeps it open, so it doesn't close while you use what's in it.
    if (state.peek) return setState({ open: true, peek: false });
    // Buttons, links and fields inside do their own job; the open part can be read or selected without closing.
    if (target.closest("a, button, input, select, textarea, label, [data-expand-keep]")) return;
    if (window.getSelection()?.toString()) return; // the user is selecting text
    toggle();
  }

  return (
    <ExpandContext.Provider value={{ open: state.open, toggle }}>
      <Tag
        id={id}
        onClick={onClick}
        onPointerEnter={hover ? (e) => { if (e.pointerType === "mouse" && !state.open) setState({ open: true, peek: true }); } : undefined}
        onPointerLeave={hover ? () => { if (state.peek) setState({ open: false, peek: false }); } : undefined}
        className={cx("cursor-pointer", !bare && cardClass({ hero }), className)}
      >
        {children}
      </Tag>
    </ExpandContext.Provider>
  );
}

/** Children shown only while the surrounding ExpandCard is open (always shown outside one). */
export function WhenOpen({ children, className, inline = false }: { children: React.ReactNode; className?: string; inline?: boolean }) {
  const open = useContext(ExpandContext)?.open ?? true;
  if (inline) return open ? <span data-expand-keep className={className}>{children}</span> : null;
  return <Collapse open={open}><div data-expand-keep className={className}>{children}</div></Collapse>;
}

/** The round arrow button that opens and closes the card. */
export function ExpandChevron({ className, label = "details" }: { className?: string; label?: string }) {
  const ctx = useContext(ExpandContext);
  if (!ctx) return null;
  return (
    <button type="button" onClick={ctx.toggle} aria-expanded={ctx.open} aria-label={`${ctx.open ? "Hide" : "Show"} ${label}`}
      className={cx("grid size-7 shrink-0 place-items-center rounded-full text-secondary transition-colors hover:bg-white hover:text-primary", className)}>
      <Icon name="chevron-down" size={16} className={cx("transition-transform", ctx.open && "rotate-180")} />
    </button>
  );
}

/** A blue text link ("See all 4 transfers…") that opens and closes the card, like a click anywhere on it. */
export function ExpandLink({ label, hideLabel = "Show less", className }: { label: string; hideLabel?: string; className?: string }) {
  const ctx = useContext(ExpandContext);
  if (!ctx) return null;
  return (
    <button type="button" onClick={ctx.toggle} aria-expanded={ctx.open}
      className={cx("inline-flex items-center gap-1 text-[13px] font-semibold text-blue hover:underline", className)}>
      {ctx.open ? hideLabel : label}
      <Icon name="chevron-down" size={15} className={cx("transition-transform", ctx.open && "rotate-180")} />
    </button>
  );
}
