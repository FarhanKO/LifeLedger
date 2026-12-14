"use client";
// Sign-up form (common workflow), shown in the homepage pop-up (AuthPopup). A short multi-step form. Step 1: account. Step 2 (counsellors only):
// credentials and service details — the application waits for an admin to verify it.
// Calls POST /api/auth/register, which logs the new account in and says where to go next.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { LANGUAGES, SPECIALIZATIONS } from "@/components/counsellors/types";
import { AUTH, ctaClass } from "@/components/landing/Explained";
import { GoogleButton, OrDivider } from "@/components/landing/GoogleButton";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { cx, Notice } from "@/components/ui/primitives";

type Role = "USER" | "COUNSELLOR";

const ROLES: { role: Role; title: string; text: string; icon: string }[] = [
  { role: "USER", title: "I manage my money", text: "Track spending, plan ahead and get alerts. Free.", icon: "wallet" },
  { role: "COUNSELLOR", title: "I am a counsellor", text: "Offer paid sessions. An admin checks your credentials first.", icon: "badge-check" },
];

const input = cx(inputClass, "!h-12 !text-[15px]");

export function SignupForm({ initialRole, google }: { initialRole: Role; google: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<Role>(initialRole);
  const [account, setAccount] = useState({ name: "", email: "", phone: "", password: "" });
  const [app, setApp] = useState({ credential: "", experienceYears: "5", fee: "1000", about: "", specializations: [] as string[], languages: ["Bangla"] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const counsellor = role === "COUNSELLOR";

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const application = counsellor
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
    if (counsellor && step === 1) setStep(2);
    else submit();
  }

  // What the main button says, and the sentence under it that explains what happens next.
  const action = counsellor && step === 1
    ? { label: "Next: your credentials", hint: "Next you add your credential, fee, topics and languages. Nothing is sent until you finish." }
    : counsellor
      ? { label: "Send my application", hint: "Creates your account and sends your application to an admin. You can log in meanwhile and see its status." }
      : { label: "Create account", hint: "Next comes a short setup about your income and family (about 2 minutes), so your plan fits you." };

  return (
    <form onSubmit={next} className="space-y-5">
      <div>
        <p className="text-sm font-medium text-secondary">Step {step} of {counsellor ? 2 : 1}</p>
        <h1 id="auth-title" className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.025em]">{step === 1 ? "Create your account" : "Your counsellor application"}</h1>
        <p className="mt-2 text-[15px] leading-6 text-nav">
          {step === 1 ? "Free to start. We never ask for bank passwords or PINs." : "An admin checks your credentials before you are listed for users to book."}
        </p>
      </div>

      {step === 1 && (
        <>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-secondary">Which describes you?</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ROLES.map((r) => {
                const selected = role === r.role;
                return (
                  <button
                    type="button"
                    key={r.role}
                    onClick={() => setRole(r.role)}
                    aria-pressed={selected}
                    className={cx("flex gap-3 rounded-[18px] border p-3.5 text-left transition-colors", selected ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-card")}
                  >
                    <span className={cx("grid size-9 shrink-0 place-items-center rounded-[10px]", selected ? "bg-white/15" : "bg-card")}><Icon name={r.icon} size={17} /></span>
                    <span>
                      <span className="block text-sm font-semibold">{r.title}</span>
                      <span className={cx("mt-0.5 block text-xs leading-[18px]", selected ? "text-white/75" : "text-secondary")}>{r.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          {/* Google makes USER accounts only: a counsellor's application needs the credentials form below. */}
          {google && !counsellor && (
            <>
              <GoogleButton id="signup-google" label="Sign up with Google" hint="Uses your Google name and email; no password to remember. Next comes the same short setup." />
              <OrDivider />
            </>
          )}
          <Field label="Full name"><input className={input} required minLength={2} value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} autoComplete="name" /></Field>
          <Field label="Email"><input className={input} type="email" required value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} autoComplete="email" /></Field>
          <Field label="Mobile (optional)" hint="11 digits, e.g. 017XXXXXXXX"><input className={input} inputMode="tel" value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} autoComplete="tel" /></Field>
          <Field label="Password" hint="At least 8 characters"><input className={input} type="password" required minLength={8} value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} autoComplete="new-password" /></Field>
        </>
      )}

      {step === 2 && (
        <>
          <Field label="Credential" hint="e.g. FCA · Chartered Accountant, CFP, Ex-bank officer"><input className={input} required minLength={3} value={app.credential} onChange={(e) => setApp({ ...app, credential: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Years of experience"><input className={input} inputMode="numeric" required value={app.experienceYears} onChange={(e) => setApp({ ...app, experienceYears: e.target.value })} /></Field>
            <Field label="Session fee (৳)"><input className={input} inputMode="numeric" required value={app.fee} onChange={(e) => setApp({ ...app, fee: e.target.value })} /></Field>
          </div>
          <div><p className="mb-1.5 text-xs font-medium text-secondary">Specialisations (1–4)</p>
            <div className="flex flex-wrap gap-2">{SPECIALIZATIONS.map((s) => <button type="button" key={s} aria-pressed={app.specializations.includes(s)} onClick={() => setApp({ ...app, specializations: toggle(app.specializations, s) })} className={cx("h-9 rounded-full border px-3 text-[13px] font-medium", app.specializations.includes(s) ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-card")}>{s}</button>)}</div>
          </div>
          <div><p className="mb-1.5 text-xs font-medium text-secondary">Languages</p>
            <div className="flex flex-wrap gap-2">{LANGUAGES.map((l) => <button type="button" key={l} aria-pressed={app.languages.includes(l)} onClick={() => setApp({ ...app, languages: toggle(app.languages, l) })} className={cx("h-9 rounded-full border px-3 text-[13px] font-medium", app.languages.includes(l) ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-card")}>{l}</button>)}</div>
          </div>
          <Field label="About you (optional)"><textarea className={cx(inputClass, "h-24 py-2.5 !text-[15px]")} maxLength={600} value={app.about} onChange={(e) => setApp({ ...app, about: e.target.value })} /></Field>
        </>
      )}

      <Notice>{error}</Notice>

      <div>
        <div className="flex gap-2.5">
          {step === 2 && (
            <button type="button" onClick={() => setStep(1)} title="Back to your account details. What you typed is kept." className={cx(ctaClass, "border border-line bg-white px-5 text-primary hover:bg-card")}>
              <Icon name="chevron-left" size={18} />Back
            </button>
          )}
          <button disabled={busy} aria-describedby="signup-hint" className={cx(ctaClass, "flex-1 bg-ink text-white hover:bg-black disabled:opacity-60")}>
            {busy && <Icon name="loader" size={18} className="animate-spin" />}
            {busy ? "Creating your account…" : action.label}
          </button>
        </div>
        <p id="signup-hint" className="mt-2.5 text-[13px] leading-5 text-secondary">{action.hint}</p>
      </div>

      <p className="text-sm text-nav">
        Already have an account? <Link href={AUTH.login} scroll={false} className="font-semibold text-blue hover:underline">Log in</Link>
        <span className="text-secondary"> to open your dashboard.</span>
      </p>
    </form>
  );
}
