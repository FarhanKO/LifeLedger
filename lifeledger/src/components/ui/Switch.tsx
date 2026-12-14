"use client";
// On/off switch (role="switch"), used by the alert settings and Settings → Display.
import { cx } from "./primitives";

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-ink" : "bg-line")}>
      <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}
