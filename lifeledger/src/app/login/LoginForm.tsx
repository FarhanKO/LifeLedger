"use client";
// Login form. Calls POST /api/auth/login, which sets the session cookie and says where this role's home is.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { ctaClass } from "@/components/landing/Explained";
import { GoogleButton, OrDivider } from "@/components/landing/GoogleButton";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { cx, Notice } from "@/components/ui/primitives";

export function LoginForm({ google, initialError }: { google: boolean; initialError: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("rafi@lifeledger.test");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { home } = await api<{ home: string }>("/api/auth/login", { body: { email, password } });
      router.push(home);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.025em]">Welcome back</h1>
        <p className="mt-2 text-[15px] leading-6 text-nav">Log in to see your plan, what is safe to spend, and what is due next.</p>
      </div>

      {google && (
        <>
          <GoogleButton id="login-google" hint="Uses your Google account instead of a password. New here? It makes your account too." />
          <OrDivider />
        </>
      )}

      <Field label="Email">
        <input className={cx(inputClass, "!h-12 !text-[15px]")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
      </Field>
      <Field label="Password">
        <input className={cx(inputClass, "!h-12 !text-[15px]")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      </Field>

      <Notice>{error}</Notice>

      <div>
        <button disabled={busy} aria-describedby="login-hint" className={cx(ctaClass, "w-full bg-ink text-white hover:bg-black disabled:opacity-60")}>
          {busy && <Icon name="loader" size={18} className="animate-spin" />}
          {busy ? "Logging in…" : "Log in"}
        </button>
        <p id="login-hint" className="mt-2.5 text-[13px] leading-5 text-secondary">
          Opens your dashboard. Counsellors go to their workspace and admins to the admin panel.
        </p>
      </div>

      <div className="rounded-[20px] bg-card p-4">
        <p className="text-sm font-semibold">New to LifeLedger?</p>
        <p id="login-signup-hint" className="mt-1 text-[13px] leading-5 text-nav">Making an account is free and takes about two minutes. No bank details needed.</p>
        <Link href="/signup" aria-describedby="login-signup-hint" className="mt-3 inline-flex h-10 items-center gap-2 rounded-[12px] border border-line bg-white px-4 text-sm font-semibold hover:bg-active">
          <Icon name="user-plus" size={16} />Create a free account
        </Link>
      </div>

      <p className="text-xs leading-5 text-muted">Demo accounts are listed at the top of prisma/seed.ts.</p>
    </form>
  );
}
