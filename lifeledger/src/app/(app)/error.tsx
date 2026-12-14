"use client";
// Error boundary for every signed-in page: if a page throws while rendering (e.g. the database is down),
// the sidebar stays and this card replaces the page instead of Next.js's crash screen.
// "Try again" re-renders the page; the reference code matches the server log line (error.digest).
import { useEffect } from "react";
import { Button } from "@/components/ui/primitives";
import { StatusPanel } from "@/components/ui/StatusPanel";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <StatusPanel
      icon="alert"
      tone="red"
      className="mt-6"
      title="This page could not load"
      text={`Something went wrong on our side, and none of your data was changed. Try again in a moment.${digest ? ` Reference: ${digest}` : ""}`}
    >
      <Button variant="primary" icon="refresh" onClick={() => retry()}>Try again</Button>
      <Button href="/" icon="house">Go to my home page</Button>
    </StatusPanel>
  );
}
