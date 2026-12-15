"use client";
// "News & reads" card on the dashboard: Bangladeshi business news from NewsData.io, with the user's own
// money topics first (the order and the "why" chip come from the Insights Engine's rules).
// The articles move slowly left to right in one row (useMovingRow below). People can drag it with the mouse or swipe
// it with a finger; 3 seconds after they let go it starts moving again from where they left it.
// "Show all" stops the row and lists every article. With "reduce motion" on, the row only moves by hand.
// Refresh asks the server to fetch now; the server allows that once every 30 minutes.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { motionAllowed } from "@/components/ui/Reveal";
import { Button, Chip, cx } from "@/components/ui/primitives";

export type NewsItem = { id: string; title: string; description: string | null; link: string; source: string; topic: string; why: string | null; imageUrl: string | null; publishedLabel: string };
export type NewsStatus = { mode: string; updatedLabel: string | null; waitMinutes: number };

export function NewsReads({ items, status }: { items: NewsItem[]; status: NewsStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [showAll, setShowAll] = useState(false);
  const rowRef = useMovingRow(showAll ? 0 : items.length);

  async function refresh() {
    setBusy(true);
    setMessage("");
    try {
      const r = await api<{ fetched: number }>("/api/insights/news", { method: "POST" });
      setMessage(`Fetched ${r.fetched} article${r.fetched === 1 ? "" : "s"}.`);
      router.refresh(); // re-render the dashboard with the new list
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const source = status.mode === "live" ? "NewsData.io" : "Sample feed (offline)";
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">News &amp; reads</h2>
          <p className="mt-0.5 text-sm text-secondary simple:hidden">
            Bangladesh business news, your money topics first · {source}
            {status.updatedLabel && ` · updated ${status.updatedLabel}`}
          </p>
        </div>
        <div className="flex gap-2">
          {items.length > 0 && (
            <Button size="sm" variant="soft" icon={showAll ? "chevron-left" : "dashboard"} onClick={() => setShowAll(!showAll)}>
              {showAll ? "Show less" : `Show all ${items.length}`}
            </Button>
          )}
          <Button size="sm" icon={busy ? "loader" : "refresh"} onClick={refresh} disabled={busy || status.waitMinutes > 0}
            title={status.waitMinutes > 0 ? `You can refresh again in ${status.waitMinutes} min` : "Fetch the latest news"}>
            {busy ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </div>
      {message && <p className="mt-2 text-xs text-blue">{message}</p>}

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-secondary">No news saved yet. Press Refresh to fetch today&apos;s headlines.</p>
      ) : showAll ? (
        <div className="mt-4 grid animate-fade-in gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((n) => <NewsCard key={n.id} item={n} />)}
        </div>
      ) : (
        // A scrollable row (scrollbar hidden). The list is drawn twice side by side so it can loop: the two copies
        // look the same, so jumping back by one copy's width is invisible. The copy is hidden from screen readers.
        <div
          ref={rowRef}
          className="mt-4 flex cursor-grab touch-pan-x select-none overflow-x-auto [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,transparent,black_32px,black_calc(100%-32px),transparent)]"
        >
          {items.map((n) => <NewsCard key={n.id} item={n} className="mr-3 w-[260px] shrink-0" />)}
          <div aria-hidden className="news-copy flex">
            {items.map((n) => <NewsCard key={n.id} item={n} className="mr-3 w-[260px] shrink-0" isCopy />)}
          </div>
        </div>
      )}
    </>
  );
}

/** One article: its picture (or a topic picture), headline, why it was picked, source and date. */
function NewsCard({ item: n, className, isCopy = false }: { item: NewsItem; className?: string; isCopy?: boolean }) {
  return (
    <a href={n.link} target="_blank" rel="noopener noreferrer" tabIndex={isCopy ? -1 : undefined} draggable={false}
      className={cx("group flex flex-col overflow-hidden rounded-inner bg-white", className)}>
      <NewsPicture url={n.imageUrl} topic={n.topic} />
      <span className="flex flex-1 flex-col p-3.5">
        <span className="line-clamp-2 text-sm font-semibold leading-5 group-hover:underline">{n.title}</span>
        <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2.5 text-xs text-secondary">
          {n.why ? <Chip tone="blue">{n.why}</Chip> : <Chip className="capitalize">{n.topic}</Chip>}
          <span className="truncate">{n.source} · {n.publishedLabel}</span>
        </span>
      </span>
    </a>
  );
}

/** A coloured picture with an icon for each news topic, used when an article has no photo (or it fails to load). */
const TOPIC_PICTURE: Record<string, { icon: string; className: string }> = {
  loans: { icon: "credit-card", className: "bg-red-bg text-red" },
  remittance: { icon: "globe", className: "bg-green-bg text-green" },
  prices: { icon: "shopping-cart", className: "bg-amber-bg text-amber" },
  tax: { icon: "receipt", className: "bg-violet-bg text-violet" },
  savings: { icon: "piggy-bank", className: "bg-green-bg text-green" },
  banking: { icon: "landmark", className: "bg-blue-bg text-blue" },
  work: { icon: "briefcase", className: "bg-active text-ink" },
  general: { icon: "trending-up", className: "bg-card text-nav" },
};

function NewsPicture({ url, topic }: { url: string | null; topic: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    const pic = TOPIC_PICTURE[topic] ?? TOPIC_PICTURE.general;
    return <span className={cx("grid aspect-[16/9] place-items-center", pic.className)}><Icon name={pic.icon} size={30} /></span>;
  }
  return (
    // A plain <img>: the photos come from many news sites, and next/image would need every site listed in next.config.
    // no-referrer: some news sites refuse pictures shown on other sites when they can see where the request came from.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} onError={() => setFailed(true)}
      className="aspect-[16/9] w-full bg-card object-cover" />
  );
}

const SPEED = 30; // pixels per second
const RESUME_AFTER_MS = 3000; // after a drag, swipe or wheel scroll, wait this long before moving again
const DRAG_THRESHOLD = 5; // pixels; a smaller mouse movement is a click on the article, not a drag

/**
 * Moves a scrollable row slowly left to right on its own (requestAnimationFrame lowers scrollLeft a little each frame).
 * - Mouse: drag the row (pointer events). Finger: the browser's own swipe scrolling. Trackpad: the wheel event.
 * - While held, and for RESUME_AFTER_MS after letting go, it stands still; then it moves on from where it was left.
 * - Loop: scrollLeft stays between 0 and half the row (one copy of the list); past either end it jumps by one copy.
 * - Reduce motion (OS or Settings): it never moves on its own and the copy is hidden (globals.css), so no loop.
 * Pass 0 when the row is not shown; any other change of `count` (a refresh) starts it again.
 */
function useMovingRow(count: number) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || count === 0) return;
    const loops = motionAllowed(el); // the copy is shown, so the row can loop and move on its own
    const copyWidth = () => el.scrollWidth / 2;
    const wrap = (x: number) => (!loops ? x : x <= 0 ? x + copyWidth() : x >= copyWidth() ? x - copyWidth() : x);

    let held = false; // a mouse button or finger is down on the row
    let pausedUntil = 0;
    let dragged = false;
    let startX = 0;
    let startScroll = 0;
    const pause = () => { pausedUntil = performance.now() + RESUME_AFTER_MS; };
    const release = () => { held = false; pause(); };

    const onPointerDown = (e: PointerEvent) => {
      held = true;
      dragged = false;
      startX = e.clientX;
      startScroll = el.scrollLeft;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!held || e.pointerType !== "mouse") return; // fingers and pens use the browser's own swipe scrolling
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) < DRAG_THRESHOLD) return;
      if (!dragged) el.setPointerCapture(e.pointerId); // keep the drag going when the mouse leaves the row
      dragged = true;
      const x = wrap(startScroll - dx);
      startScroll += x - (startScroll - dx); // if it looped, move the drag's starting point by the same amount
      el.scrollLeft = x;
    };
    // A drag ends with a click on whatever is under the mouse; it must not open that article.
    const onClick = (e: MouseEvent) => {
      if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release); // a finger swipe: the browser takes over and cancels the pointer
    el.addEventListener("touchend", release);
    el.addEventListener("wheel", pause, { passive: true });
    el.addEventListener("focusin", pause); // keyboard: tabbing to an article scrolls it into view
    el.addEventListener("click", onClick, true);

    let frame = 0;
    if (loops) {
      let pos = copyWidth(); // start on the copy, so there is room to move right
      el.scrollLeft = pos;
      let last = performance.now();
      let wasMoving = true;
      frame = requestAnimationFrame(function tick(nowMs) {
        const moving = !held && nowMs >= pausedUntil;
        if (moving) {
          if (!wasMoving) pos = el.scrollLeft; // carry on from where the person left it
          const ms = Math.min(nowMs - last, 100); // after the tab was in the background, don't jump ahead
          pos = wrap(pos - (SPEED * ms) / 1000);
          el.scrollLeft = pos;
        }
        wasMoving = moving;
        last = nowMs;
        frame = requestAnimationFrame(tick);
      });
    }

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointercancel", release);
      el.removeEventListener("touchend", release);
      el.removeEventListener("wheel", pause);
      el.removeEventListener("focusin", pause);
      el.removeEventListener("click", onClick, true);
    };
  }, [count]);

  return ref;
}
