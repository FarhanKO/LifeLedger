"use client";
// Simple dialog: dark overlay + white card. Closes on Escape, the black ✕ button, or a click on the dark area outside it.
// It animates in (pop on desktop, slide-up sheet on phones) and, when it closes itself, animates out first.
// A parent that removes it directly (e.g. after Save) skips the exit animation — that's fine, the page updates instead.
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  const pressedOutside = useRef(false);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosing(true);
    window.addEventListener("keydown", onKey);
    // Stop the page behind from scrolling while the dialog is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 grid place-items-end bg-ink/40 p-0 sm:place-items-center sm:p-6 ${closing ? "animate-fade-out" : "animate-fade-in"}`}
      role="dialog"
      aria-modal
      aria-label={title}
      // The card's exit animation is the last to end; only then is the dialog really removed.
      onAnimationEnd={(e) => { if (closing && e.target !== e.currentTarget) closeRef.current(); }}
      // A press that starts and ends on the dark area (not on the card) closes it. Checking where it started means
      // selecting text inside the card and letting go outside it doesn't close the dialog by accident.
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressedOutside.current && e.target === e.currentTarget) setClosing(true); }}
    >
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-xl sm:rounded-outer ${wide ? "sm:max-w-3xl" : "sm:max-w-md"} ${
          closing ? "animate-sheet-down sm:animate-pop-out" : "animate-sheet-up sm:animate-pop-in"
        }`}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button onClick={() => setClosing(true)} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white transition-transform hover:scale-105" aria-label="Close">
            <Icon name="x" size={18} strokeWidth={2.5} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Label + control, styled like the Figma form rows. */
export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-secondary">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-[14px] border border-line bg-white px-3.5 text-sm text-primary outline-none focus:border-blue focus:ring-2 focus:ring-blue-bg";
