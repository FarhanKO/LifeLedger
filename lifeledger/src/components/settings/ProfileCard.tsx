"use client";
// Settings → Profile: name and phone (PATCH /api/settings/profile). The email is the sign-in id, so it is shown, not edited.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type { SettingsData } from "./types";

export function ProfileCard({ profile }: { profile: SettingsData["profile"] }) {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [saved, setSaved] = useState("");
  const { run, busy, error } = useAction();
  const changed = name.trim() !== profile.name || phone.trim() !== profile.phone;

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    run(() => api("/api/settings/profile", { method: "PATCH", body: { name, phone } }), () => setSaved("Profile saved."));
  }

  return (
    <Card>
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-blue-bg text-lg font-semibold text-blue">{initials(profile.name)}</span>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{profile.name}</h2>
          <p className="truncate text-sm text-secondary">{profile.email}</p>
        </div>
      </div>

      <form onSubmit={save} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoComplete="name" />
          </Field>
          <Field label="Mobile number" hint="Optional. 11 digits, Bangladeshi mobile.">
            <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="017XXXXXXXX" autoComplete="tel" />
          </Field>
        </div>
        <Field label="Email" hint="Your sign-in email. Ask support if you need to change it.">
          <input className={`${inputClass} bg-card text-secondary`} value={profile.email} readOnly />
        </Field>

        {/* The life-stage assessment is for money users; counsellors and admins have none. */}
        {profile.role === "USER" && (
          <div className="flex flex-wrap items-center gap-3 rounded-inner bg-white p-3">
            <span className="grid size-9 place-items-center rounded-[10px] bg-violet-bg text-violet"><Icon name="milestone" size={17} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-secondary">Life stage</p>
              <p className="text-sm font-medium">{profile.lifeStage ?? "Not assessed yet"}</p>
            </div>
            <Button size="sm" variant="soft" icon="refresh" href="/onboarding">{profile.lifeStage ? "Retake assessment" : "Start assessment"}</Button>
          </div>
        )}

        <Notice>{error}</Notice>
        <Notice tone="green">{saved}</Notice>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Chip>Member since {new Date(`${profile.memberSince}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</Chip>
          <Button variant="primary" icon="check" disabled={busy || !changed}>{busy ? "Saving…" : "Save profile"}</Button>
        </div>
      </form>
    </Card>
  );
}
