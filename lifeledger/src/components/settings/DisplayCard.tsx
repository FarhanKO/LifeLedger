"use client";
// Settings → Display & language (PATCH /api/settings/display). Saved in the database; after saving, the page
// refreshes and the app layout applies them: Bangla menus, larger text, no animations, and the start page used at log-in.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Notice, cx } from "@/components/ui/primitives";
import { ViewToggle } from "@/components/ui/Reveal";
import { Switch } from "@/components/ui/Switch";
import { useAction } from "@/components/ui/useAction";
import type { Display, SettingsData } from "./types";
import { Picker } from "@/components/ui/Picker";

export function DisplayCard({ data }: { data: SettingsData }) {
  const [d, setD] = useState<Display>(data.display);
  const [saved, setSaved] = useState("");
  const { run, busy, error } = useAction();
  const changed = JSON.stringify(d) !== JSON.stringify(data.display);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    run(() => api("/api/settings/display", { method: "PATCH", body: d }), () => setSaved("Saved. The whole app now uses these settings."));
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Display &amp; language</h2>
      <p className="text-xs text-secondary">How LifeLedger looks on every page</p>

      <form onSubmit={save} className="mt-4 space-y-1 rounded-inner bg-white px-4">
        <Row icon="languages" label="Language" hint="Menus and navigation. Other screens stay in English for now.">
          <Options label="Language" value={d.language} onChange={(language) => setD({ ...d, language })} options={[{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }]} />
        </Row>
        <Row icon="eye" label="Text size" hint="Larger text makes text and spacing about 12% bigger.">
          <Options label="Text size" value={d.textSize} onChange={(textSize) => setD({ ...d, textSize })} options={[{ value: "normal", label: "Default" }, { value: "large", label: "Larger" }]} />
        </Row>
        <Row icon="pause" label="Reduce motion" hint="Turn off slide and fade animations.">
          <Switch label="Reduce motion" checked={d.reduceMotion} onChange={(reduceMotion) => setD({ ...d, reduceMotion })} />
        </Row>
        {/* Counsellors and admins always start on their own desk, so only money users pick a start page. */}
        {data.profile.role === "USER" && (
          <Row icon="dashboard" label="Start page" hint="The page that opens when you log in.">
            <Picker variant="field" label="Start page" value={d.startPage} onChange={(v) => setD({ ...d, startPage: v as Display["startPage"] })} buttonClassName="!h-9 !w-44 !rounded-[10px] text-sm" options={data.startPages.map((p) => ({ value: p.href, label: p.label }))} />
          </Row>
        )}
        <Row icon="list-checks" label="Amount of detail" hint="Simple shows headline numbers first. Changes right away, also in the top bar.">
          <ViewToggle />
        </Row>
        <div className="space-y-3 py-4">
          <Notice>{error}</Notice>
          <Notice tone="green">{saved}</Notice>
          <div className="flex justify-end">
            <Button variant="primary" icon="check" disabled={busy || !changed}>{busy ? "Saving…" : "Save display settings"}</Button>
          </div>
        </div>
      </form>
    </Card>
  );
}

function Row({ icon, label, hint, children }: { icon: string; label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card"><Icon name={icon} size={17} /></span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-secondary">{hint}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** A two- or three-choice pill (radio group): the chosen option is white on the periwinkle track. */
function Options<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-card p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("h-8 rounded-full px-3.5 text-sm transition-colors", value === o.value ? "bg-white font-semibold text-primary shadow-sm" : "text-secondary hover:text-primary")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
