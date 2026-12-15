"use client";
// Settings → Password & sign-in: change the password (POST /api/settings/password), or set a first one
// on an account made with "Continue with Google", and see which sign-in methods the account has.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type { SettingsData } from "./types";

export function SignInCard({ profile }: { profile: SettingsData["profile"] }) {
  const empty = { current: "", next: "", repeat: "" };
  const [form, setForm] = useState(empty);
  const [saved, setSaved] = useState("");
  const { run, busy, error, setError } = useAction();
  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    if (form.next !== form.repeat) return setError("The two new passwords don't match");
    const body = profile.hasPassword ? { current: form.current, next: form.next } : { next: form.next };
    run(() => api("/api/settings/password", { body }), () => {
      setForm(empty);
      setSaved(profile.hasPassword ? "Password changed." : "Password set. You can now also log in with your email.");
    });
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Password &amp; sign-in</h2>
      <p className="text-xs text-secondary">How you get into LifeLedger</p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Method icon="mail" label="Email and password" on={profile.hasPassword} />
        <Method icon="globe" label="Continue with Google" on={profile.googleLinked} hint={profile.googleLinked ? undefined : "Links itself the first time you use it with this email"} />
      </div>

      <form onSubmit={save} className="mt-5 space-y-4">
        <p className="text-sm font-medium">{profile.hasPassword ? "Change password" : "Set a password"}</p>
        {profile.hasPassword && (
          <Field label="Current password">
            <input className={inputClass} type="password" value={form.current} onChange={set("current")} required autoComplete="current-password" />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" hint="At least 8 characters, with letters and numbers">
            <input className={inputClass} type="password" value={form.next} onChange={set("next")} required minLength={8} maxLength={72} autoComplete="new-password" />
          </Field>
          <Field label="Repeat new password">
            <input className={inputClass} type="password" value={form.repeat} onChange={set("repeat")} required minLength={8} maxLength={72} autoComplete="new-password" />
          </Field>
        </div>
        <Notice>{error}</Notice>
        <Notice tone="green">{saved}</Notice>
        <div className="flex justify-end">
          <Button variant="primary" icon="lock" disabled={busy || !form.next}>{busy ? "Saving…" : profile.hasPassword ? "Change password" : "Set password"}</Button>
        </div>
      </form>
    </Card>
  );
}

function Method({ icon, label, on, hint }: { icon: string; label: string; on: boolean; hint?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-inner bg-white p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card"><Icon name={icon} size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <Chip tone={on ? "green" : "neutral"} dot className="mt-1">{on ? "On" : "Not set up"}</Chip>
        {hint && <p className="mt-1 text-xs text-secondary">{hint}</p>}
      </div>
    </div>
  );
}
