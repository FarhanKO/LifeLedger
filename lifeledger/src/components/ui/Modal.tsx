"use client";
// Simple dialog: dark overlay + white card. Closes on Escape or the ✕ button.
import { useEffect } from "react";
import { Icon } from "./Icon";

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-0 sm:place-items-center sm:p-6" role="dialog" aria-modal aria-label={title}>
      <div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-white p-6 sm:rounded-outer ${wide ? "sm:max-w-3xl" : "sm:max-w-md"}`}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-card" aria-label="Close">
            <Icon name="x" size={18} />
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
