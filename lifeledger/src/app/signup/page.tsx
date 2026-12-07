"use client";
// Sign-up (common workflow), a short multi-step form. Step 1: account. Step 2 (counsellors only):
// credentials and service details — the application waits for an admin to verify it.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { LANGUAGES, SPECIALIZATIONS } from "@/components/counsellors/types";
import { Logo } from "@/components/shell/Sidebar";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, cx } from "@/components/ui/primitives";

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<"USER" | "COUNSELLOR">("USER");
  const [account, setAccount] = useState({ name: "", email: "", phone: "", password: "" });
  const [app, setApp] = useState({ credential: "", experienceYears: "5", fee: "1000", about: "", specializations: [] as string[], languages: ["Bangla"] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const application = role === "COUNSELLOR"
        ? { credential: app.credential, experienceYears: Number(app.experienceYears), fee: Number(app.fee), about: app.about || undefined, specializations: app.specializations, languages: app.languages }
        : undefined;
      const { home } = await api<{ home: string }>("/api/auth/register", { body: { ...account, phone: account.phone || undefined, role, application } });
      router.push(home);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function next(e: React.FormEvent) {
    e.preventDefault();
    if (role === "COUNSELLOR" && step === 1) setStep(2);
    else submit();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-white px-4 py-8">
      <div className="w-full max-w-md">
        <Logo />
        <form onSubmit={next} className="mt-8 space-y-4 rounded-outer bg-card p-6">
          <div>
            <p className="caption">Step {step} of {role === "COUNSELLOR" ? 2 : 1}</p>
            <h1 className="mt-1 text-2xl font-bold">{step === 1 ? "Create your account" : "Your counsellor application"}</h1>
            <p className="mt-1 text-sm text-secondary">{step === 1 ? "Your financial co-pilot for life in Bangladesh." : "An admin checks your credentials before you are listed."}</p>
          </div>

          {step === 1 && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {([["USER", "I manage my money"], ["COUNSELLOR", "I am a counsellor"]] as const).map(([r, label]) => (
                  <button type="button" key={r} onClick={() => setRole(r)} className={cx("rounded-[14px] px-3 py-3 text-sm font-semibold", role === r ? "bg-ink text-white" : "bg-white")}>{label}</button>
                ))}
              </div>
              <Field label="Full name"><input className={inputClass} required minLength={2} value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} autoComplete="name" /></Field>
              <Field label="Email"><input className={inputClass} type="email" required value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} autoComplete="email" /></Field>
              <Field label="Mobile (optional)" hint="11 digits, e.g. 017XXXXXXXX"><input className={inputClass} inputMode="tel" value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} autoComplete="tel" /></Field>
              <Field label="Password" hint="At least 8 characters"><input className={inputClass} type="password" required minLength={8} value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} autoComplete="new-password" /></Field>
            </>
          )}

          {step === 2 && (
            <>
              <Field label="Credential" hint="e.g. FCA · Chartered Accountant, CFP, Ex-bank officer"><input className={inputClass} required minLength={3} value={app.credential} onChange={(e) => setApp({ ...app, credential: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Years of experience"><input className={inputClass} inputMode="numeric" required value={app.experienceYears} onChange={(e) => setApp({ ...app, experienceYears: e.target.value })} /></Field>
                <Field label="Session fee (৳)"><input className={inputClass} inputMode="numeric" required value={app.fee} onChange={(e) => setApp({ ...app, fee: e.target.value })} /></Field>
              </div>
              <div><p className="mb-1.5 text-xs font-medium text-secondary">Specialisations (1–4)</p>
                <div className="flex flex-wrap gap-2">{SPECIALIZATIONS.map((s) => <button type="button" key={s} onClick={() => setApp({ ...app, specializations: toggle(app.specializations, s) })} className={cx("h-9 rounded-full px-3 text-[13px] font-medium", app.specializations.includes(s) ? "bg-ink text-white" : "bg-white")}>{s}</button>)}</div>
              </div>
              <div><p className="mb-1.5 text-xs font-medium text-secondary">Languages</p>
                <div className="flex flex-wrap gap-2">{LANGUAGES.map((l) => <button type="button" key={l} onClick={() => setApp({ ...app, languages: toggle(app.languages, l) })} className={cx("h-9 rounded-full px-3 text-[13px] font-medium", app.languages.includes(l) ? "bg-ink text-white" : "bg-white")}>{l}</button>)}</div>
              </div>
              <Field label="About you (optional)"><textarea className={cx(inputClass, "h-20 py-2.5")} maxLength={600} value={app.about} onChange={(e) => setApp({ ...app, about: e.target.value })} /></Field>
            </>
          )}

          {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <div className="flex gap-2">
            {step === 2 && <Button type="button" onClick={() => setStep(1)}>Back</Button>}
            <Button variant="primary" className="flex-1" disabled={busy} icon={busy ? "loader" : undefined}>{role === "COUNSELLOR" && step === 1 ? "Next" : "Create account"}</Button>
          </div>
          <p className="text-center text-sm text-secondary">Already have an account? <Link href="/login" className="font-semibold text-blue">Log in</Link></p>
        </form>
      </div>
    </main>
  );
}
