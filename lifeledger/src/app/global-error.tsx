"use client";
// Last-resort error page: used only when the root layout itself fails, so it brings its own <html> and <body>.
// Everything else is caught closer to the page by (app)/error.tsx.
import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-screen place-items-center bg-white px-4 font-sans">
        <section role="alert" className="w-full max-w-[560px] rounded-[32px] bg-card px-6 py-14 text-center">
          <h1 className="text-xl font-semibold">LifeLedger could not load</h1>
          <p className="mt-2 text-sm leading-6 text-secondary">Something went wrong on our side, and none of your data was changed.</p>
          <button onClick={() => retry()} className="mt-5 h-11 rounded-[14px] bg-ink px-5 text-[15px] font-semibold text-white">Try again</button>
        </section>
      </body>
    </html>
  );
}
