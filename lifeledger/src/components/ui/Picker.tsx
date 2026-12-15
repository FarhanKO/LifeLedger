"use client";
// LifeLedger's drop-down, used everywhere instead of the browser's plain <select>. A button that opens a floating
// list (icons, a hint such as a wallet balance, a tick on the chosen one). On a phone the list slides up from the
// bottom as a sheet. Three looks: "field" (full-width form box, like the inputs in dialogs), "pill" (small rounded
// button, for filters and chat cards) and "plain" (just the text and a chevron, inside a row or a sentence).
// The list is drawn on top of the whole page (a portal), so a dialog's scrolling box can never cut it off.
// Keyboard: ↓ or ↑ opens it, ↑ ↓ Home End move, Enter or Space picks, Esc closes only the list, a letter jumps to it.
// Screen readers hear a list box with options (the ARIA "listbox" pattern).
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { cx } from "./primitives";

export type PickerOption = { value: string; label: string; hint?: string; icon?: string };
type Spot = { left: number; width: number; top?: number; bottom?: number } | "sheet";

export function Picker({ label, value, options, onChange, disabled, placeholder = "Choose…", variant = "pill", className, buttonClassName }: {
  label: string; // what is being picked, e.g. "Wallet": the button's accessible name and the phone sheet's title
  value: string | number;
  options: PickerOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string; // shown when nothing is chosen yet
  variant?: "field" | "pill" | "plain";
  className?: string; // the outer box (width, margins)
  buttonClassName?: string; // extra classes for the button (use ! to override the look)
}) {
  const [spot, setSpot] = useState<Spot | null>(null); // where the open list is drawn; null = closed
  const [active, setActive] = useState(0); // the option the keyboard is on
  const list = useRef<HTMLUListElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const open = spot !== null;
  const chosen = options.find((o) => o.value === String(value));

  /** Where the list goes: a sheet on phones; else under the button, or above it when there is no room below. */
  function measure(): Spot {
    if (window.innerWidth < 640) return "sheet";
    const box = button.current!.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - 110; // keep clear of bars pinned to the bottom (the chat box)
    const height = Math.min(options.length * 46 + 14, 300); // about how tall the list will be
    const width = Math.max(box.width, 200);
    const left = Math.min(box.left, window.innerWidth - width - 12);
    return below < height && box.top > below ? { left, width, bottom: window.innerHeight - box.top + 6 } : { left, width, top: box.bottom + 6 };
  }
  function show() {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === String(value))));
    setSpot(measure());
  }
  function close(focusButton = true) {
    setSpot(null);
    if (focusButton) button.current?.focus();
  }
  function pick(i: number) {
    onChange(options[i].value);
    close();
  }

  // While open: the list takes the keyboard, a press outside closes it, and it follows its button when the page or
  // a dialog scrolls (scrolling inside the list itself is left alone).
  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (!button.current?.contains(e.target as Node) && !list.current?.parentElement?.contains(e.target as Node)) close(false);
    };
    const follow = (e: Event) => { if (!list.current?.contains(e.target as Node)) setSpot((s) => (s === "sheet" || !s ? s : measure())); };
    const resize = () => close(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", resize);
    };
    // measure/close only read refs and props that can't change while the list is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the keyboard's option in view in a long list.
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  function onListKey(e: React.KeyboardEvent) {
    const last = options.length - 1;
    const move = (i: number) => { e.preventDefault(); setActive(Math.min(last, Math.max(0, i))); };
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(last);
    else if ((e.key === "Enter" || e.key === " ") && options.length > 0) { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } // not the dialog behind
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1) {
      // Type-ahead: the next option starting with that letter.
      const letter = e.key.toLowerCase();
      const order = [...options.keys()].map((k) => (active + 1 + k) % options.length);
      const hit = order.find((i) => options[i].label.toLowerCase().startsWith(letter));
      if (hit !== undefined) setActive(hit);
    }
  }

  const items = (
    <ul
      ref={list}
      id={`${id}-list`}
      role="listbox"
      aria-label={label}
      tabIndex={-1}
      aria-activedescendant={options.length ? `${id}-${active}` : undefined}
      onKeyDown={onListKey}
      className="max-h-72 overflow-y-auto overscroll-contain outline-none [scrollbar-width:thin]"
    >
      {options.length === 0 && <li className="px-3 py-2.5 text-sm text-secondary">Nothing to choose yet</li>}
      {options.map((o, i) => {
        const selected = o.value === chosen?.value;
        return (
          <li
            key={o.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={selected}
            onPointerMove={() => setActive(i)}
            onClick={() => pick(i)}
            className={cx(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-1.5 text-sm transition-colors duration-100",
              i === active ? "bg-card" : "bg-transparent",
              selected && "font-semibold",
            )}
          >
            {o.icon && (
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-[10px] transition-colors", selected ? "bg-ink text-white" : "bg-active text-primary")}>
                <Icon name={o.icon} size={16} />
              </span>
            )}
            <span className="min-w-0 flex-1">{o.label}</span>
            {o.hint && <span className="shrink-0 text-xs font-medium tabular-nums text-secondary">{o.hint}</span>}
            <Icon name="check" size={16} className={cx("shrink-0 text-blue transition-opacity", selected ? "opacity-100" : "opacity-0")} />
          </li>
        );
      })}
    </ul>
  );

  const looks = {
    field: cx(
      "h-11 w-full gap-2.5 rounded-[14px] border bg-white px-3.5 text-sm text-primary transition-[border-color,box-shadow] duration-150 hover:border-[#cdd5e6]",
      open ? "border-blue shadow-[0_0_0_3px_var(--color-blue-bg)]" : "border-line",
    ),
    pill: cx(
      "h-9 max-w-full gap-2 rounded-full border bg-white py-1 pl-1.5 pr-3 text-[13px] font-medium text-primary transition-[border-color,box-shadow,background-color] duration-150 hover:border-[#cdd5e6]",
      open ? "border-blue shadow-[0_0_0_4px_rgba(59,111,224,0.12)]" : "border-line",
      !chosen?.icon && "pl-3.5",
    ),
    plain: "gap-1 rounded-[8px] text-inherit transition-colors hover:text-primary",
  }[variant];

  return (
    <div className={cx("relative min-w-0", variant === "field" ? "block w-full" : "inline-block", className)}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${chosen?.label ?? placeholder}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); show(); } }}
        className={cx(
          "flex items-center text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue/15 disabled:cursor-not-allowed disabled:opacity-50",
          looks,
          buttonClassName,
        )}
      >
        {chosen?.icon && variant !== "plain" && (
          <span className={cx("grid shrink-0 place-items-center rounded-full bg-active text-primary", variant === "field" ? "size-7" : "size-6")}>
            <Icon name={chosen.icon} size={variant === "field" ? 14 : 13} />
          </span>
        )}
        <span className={cx("min-w-0 flex-1 truncate", !chosen && "text-muted")}>{chosen?.label ?? placeholder}</span>
        {chosen?.hint && variant === "field" && <span className="hidden shrink-0 text-xs tabular-nums text-secondary sm:inline">{chosen.hint}</span>}
        <Icon name="chevron-down" size={variant === "plain" ? 14 : 16} className={cx("shrink-0 text-secondary transition-transform duration-200", open && "rotate-180")} />
      </button>

      {open && createPortal(
        spot === "sheet" ? (
          <div className="fixed inset-0 z-[60]">
            <div className="absolute inset-0 animate-fade-in bg-ink/30" onClick={() => close(false)} aria-hidden />
            <div className="absolute inset-x-0 bottom-0 animate-sheet-up rounded-t-[28px] bg-white px-3 pb-[max(env(safe-area-inset-bottom),16px)] pt-2 shadow-[0_-12px_40px_-12px_rgba(20,22,31,0.25)]">
              <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line" aria-hidden />
              <p className="mb-1 px-2.5 text-xs font-semibold uppercase tracking-wide text-secondary">{label}</p>
              {items}
            </div>
          </div>
        ) : (
          <div
            style={{ left: spot.left, minWidth: spot.width, top: spot.top, bottom: spot.bottom }}
            className={cx(
              "fixed z-[60] w-max max-w-[min(22rem,90vw)] animate-menu-in rounded-[18px] border border-line bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(20,22,31,0.22),0_2px_6px_rgba(20,22,31,0.05)]",
              spot.top !== undefined ? "origin-top-left" : "origin-bottom-left [--menu-shift:4px]",
            )}
          >
            {items}
          </div>
        ),
        document.body,
      )}
    </div>
  );
}

/** Wallet icons: the wallet's type when known, else a guess from its name. */
export function walletIcon(w: { type?: string; name: string }): string {
  const byType: Record<string, string> = { CASH: "banknote", MOBILE: "smartphone", BANK: "landmark" };
  if (w.type && byType[w.type]) return byType[w.type];
  if (/bkash|nagad|rocket|upay|mobile/i.test(w.name)) return "smartphone";
  if (/bank|dbbl|brac|city|ebl|card/i.test(w.name)) return "landmark";
  if (/cash|hand/i.test(w.name)) return "banknote";
  return "wallet";
}

/** A list of the user's wallets as picker options: name, balance on the right, icon. */
export function walletOptions(wallets: { id: string; name: string; type?: string; balanceText?: string }[]): PickerOption[] {
  return wallets.map((w) => ({ value: w.id, label: w.name, hint: w.balanceText, icon: walletIcon(w) }));
}
