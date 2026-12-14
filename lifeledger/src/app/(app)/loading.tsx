// Shown instantly while a signed-in page loads its data on the server (React Suspense via loading.js).
// The sidebar stays (it is in layout.tsx); only the content column shows grey placeholder shapes
// in the page's usual layout: top bar, title, a row of tiles, then two cards.
const block = "rounded-[20px] bg-card motion-safe:animate-pulse";

export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading this page">
      <div className="flex items-center justify-between gap-4">
        <div className={`${block} h-11 w-full max-w-[420px] rounded-full`} />
        <div className={`${block} size-11 shrink-0 rounded-full`} />
      </div>
      <div className="mt-8 space-y-3">
        <div className={`${block} h-8 w-56 rounded-[12px]`} />
        <div className={`${block} h-4 w-80 max-w-full rounded-[8px]`} />
      </div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`${block} h-28`} />)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className={`${block} h-72 sm:rounded-outer`} />
        <div className={`${block} h-72 sm:rounded-outer`} />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
