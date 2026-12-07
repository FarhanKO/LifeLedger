"use client";
// Runs one call to our API from a button or form: tracks "busy", keeps the error message to show,
// and refreshes the server-rendered page afterwards so every number on screen is re-read from the database.
import { useRouter } from "next/navigation";
import { useState } from "react";

export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run<T>(call: () => Promise<T>, after?: (result: T) => void): Promise<T | null> {
    setBusy(true);
    setError("");
    try {
      const result = await call();
      after?.(result);
      router.refresh();
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy, error, setError };
}
