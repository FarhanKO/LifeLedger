"use client";
// Login (common workflow). Calls POST /api/auth/login, which sets the session cookie.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Logo } from "@/components/shell/Sidebar";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("rafi@lifeledger.test");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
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
    <main className="grid min-h-screen place-items-center bg-white px-4">
      <div className="w-full max-w-sm">
        <Logo />
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-outer bg-card p-6">
          <div>
            <h1 className="text-2xl font-bold">Welcome back</h1>
            <p className="mt-1 text-sm text-secondary">Your financial co-pilot for life in Bangladesh.</p>
          </div>
          <Field label="Email">
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
          </Field>
          <Field label="Password">
            <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <Button variant="primary" className="w-full" disabled={busy} icon={busy ? "loader" : undefined}>
            Log in
          </Button>
          <p className="text-center text-sm text-secondary">New here? <Link href="/signup" className="font-semibold text-blue">Create an account</Link></p>
          <p className="text-xs text-muted">Demo accounts are listed at the top of prisma/seed.ts.</p>
        </form>
      </div>
    </main>
  );
}
