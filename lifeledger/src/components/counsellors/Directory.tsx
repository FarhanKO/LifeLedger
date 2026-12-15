"use client";
// Figma 07: search + filters, Smart Match, counsellor cards and the booking panel.
// Every filter change calls GET /api/counsellors; the panel books through POST /api/bookings.
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandChevron, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { BookingPanel } from "./BookingPanel";
import { AVATAR, LANGUAGES, SPECIALIZATIONS, type CounsellorCard, type Profile, type SearchResult } from "./types";
import { Picker } from "@/components/ui/Picker";

const FEES = [
  { label: "Any fee" },
  { label: "Up to ৳1,000", max: 1000 },
  { label: "৳500–2,000", min: 500, max: 2000 },
  { label: "৳2,000+", min: 2000 },
];
const RATINGS = [0, 4, 4.5, 4.8];

// Filter pills: soft grey, dark once a filter is set. (! overrides the picker's own pill look.)
const pill = "!h-11 !rounded-[14px] !border-transparent !px-4 text-sm";
const ON = "!bg-ink !text-white [&_svg]:!text-white";

export function Directory({ initial, initialProfile, initialSelected, days, today }: { initial: SearchResult; initialProfile: Profile | null; initialSelected: string; days: { value: string; label: string }[]; today: string }) {
  const [result, setResult] = useState(initial);
  const [q, setQ] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [language, setLanguage] = useState("");
  const [fee, setFee] = useState(0);
  const [rating, setRating] = useState(0);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(initialSelected);
  const [viewing, setViewing] = useState<string | null>(null);
  const lastQuery = useRef(""); // the server already searched with no filters
  const panel = useRef<HTMLDivElement>(null);

  // Re-run the search when a filter changes (typing waits 300 ms).
  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (specialization) params.set("specialization", specialization);
    if (language) params.set("language", language);
    if (FEES[fee].min !== undefined) params.set("minFee", String(FEES[fee].min));
    if (FEES[fee].max !== undefined) params.set("maxFee", String(FEES[fee].max));
    if (rating) params.set("minRating", String(rating));
    if (date) params.set("date", date);
    if (params.toString() === lastQuery.current) return;
    lastQuery.current = params.toString();
    const timer = setTimeout(() => {
      setLoading(true);
      api<SearchResult>(`/api/counsellors?${params}`)
        .then((r) => { setResult(r); setError(""); if (!r.counsellors.some((c) => c.id === selected)) setSelected(r.counsellors[0]?.id ?? ""); })
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, specialization, language, fee, rating, date]);

  const chosen = result.counsellors.find((c) => c.id === selected);
  // Re-run the current search (after a booking the "next open slot" moves on).
  const refresh = () => api<SearchResult>(`/api/counsellors?${lastQuery.current}`).then(setResult).catch(() => {});
  function book(id: string) {
    setSelected(id);
    if (window.innerWidth < 1024) setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2">
        <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-[14px] bg-card px-3.5 text-sm text-secondary sm:max-w-[230px]">
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or topic" className="min-w-0 flex-1 bg-transparent text-primary outline-none placeholder:text-secondary" aria-label="Search by name or topic" />
        </label>
        <Picker label="Specialisation" value={specialization} onChange={setSpecialization} buttonClassName={cx(pill, specialization ? ON : "!bg-card")}
          options={[{ value: "", label: "All specialisations" }, ...SPECIALIZATIONS.map((s) => ({ value: s, label: s }))]} />
        <Picker label="Language" value={language} onChange={setLanguage} buttonClassName={cx(pill, language ? ON : "!bg-card")}
          options={[{ value: "", label: "Bangla, English" }, ...LANGUAGES.map((l) => ({ value: l, label: `${l} only` }))]} />
        <Picker label="Fee range" value={fee} onChange={(v) => setFee(Number(v))} buttonClassName={cx(pill, fee > 0 ? ON : "!bg-card")}
          options={FEES.map((f, i) => ({ value: String(i), label: f.label }))} />
        <Picker label="Minimum rating" value={rating} onChange={(v) => setRating(Number(v))} buttonClassName={cx(pill, rating > 0 ? ON : "!bg-card")}
          options={RATINGS.map((r) => ({ value: String(r), label: r ? `Rating ${r}+` : "Any rating" }))} />
        <Picker label="Available date" value={date} onChange={setDate} buttonClassName={cx(pill, date ? ON : "!bg-card")}
          options={[{ value: "", label: "Any day (2 weeks)" }, ...days.map((d) => ({ value: d.value, label: d.label }))]} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <Card hero className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-white text-blue"><Icon name="user-check" size={20} /></span>
            <div>
              <p className="caption !text-blue">Smart match</p>
              <p className="mt-1 text-[13px] text-nav">{result.smartMatch.message}</p>
            </div>
          </Card>

          {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <p className="flex items-center gap-2 text-xs text-secondary">{loading && <Icon name="loader" size={14} className="animate-spin" />}{result.count} verified counsellor{result.count === 1 ? "" : "s"}</p>

          {result.counsellors.length === 0 ? (
            <Card className="py-10 text-center text-sm text-secondary">No counsellor matches these filters. Try another day or a wider fee range.</Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {result.counsellors.map((c) => (
                <CounsellorTile key={c.id} c={c} selected={c.id === selected} onBook={() => book(c.id)} onView={() => setViewing(c.id)} />
              ))}
            </div>
          )}
        </div>

        <div ref={panel} className="scroll-mt-20">
          {chosen ? (
            <BookingPanel key={chosen.id} counsellor={chosen} initial={initialProfile?.id === chosen.id ? initialProfile : null} today={today} onBooked={refresh} />
          ) : (
            <Card className="text-center text-sm text-secondary">Choose a counsellor to see open slots.</Card>
          )}
        </div>
      </div>
      {viewing && <ProfileModal id={viewing} onClose={() => setViewing(null)} onBook={() => { book(viewing); setViewing(null); }} />}
    </>
  );
}

// Name, rating, fee and Book stay in view; topics, languages and the next open slot open on hover or click.
function CounsellorTile({ c, selected, onBook, onView }: { c: CounsellorCard; selected: boolean; onBook: () => void; onView: () => void }) {
  return (
    <ExpandCard hover className={cx("flex flex-col", selected && "ring-2 ring-ink")}>
      <button onClick={onView} className="flex items-start gap-3 text-left" title="View profile and reviews">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold", AVATAR[c.tone])}>{c.initials}</span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-semibold">{c.name}<Icon name="badge-check" size={16} className="text-blue" />{c.bestMatch && <Chip tone="ink">Best match</Chip>}</span>
          <span className="block truncate text-xs text-secondary">{c.credential} · {c.experienceYears} yrs</span>
        </span>
      </button>
      <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-secondary">
        <span className="flex items-center gap-1"><Icon name="star" size={14} className="fill-amber text-amber" /><b className="text-primary">{c.rating}</b> ({c.reviews} reviews)</span>
        <WhenOpen inline className="flex items-center gap-1"><Icon name="languages" size={14} />{c.languages}</WhenOpen>
        <ExpandChevron label="topics and next slot" className="ml-auto" />
      </p>
      <WhenOpen>
        <div className="mt-3 flex flex-wrap gap-1.5">{c.specializations.map((s) => <Chip key={s}>{s}</Chip>)}</div>
        <p className="mt-3 flex items-center gap-2 rounded-[12px] bg-white px-3 py-2 text-xs"><Icon name="clock" size={14} className="text-green" />Next open slot: {c.nextSlot}</p>
      </WhenOpen>
      <div className="mt-auto flex items-center justify-between pt-3">
        <p><b className="num text-lg">{c.feeText}</b> <span className="text-xs text-secondary">/ session</span></p>
        {selected ? <Button variant="primary" icon="check" onClick={onBook}>Selected</Button> : <Button onClick={onBook}>Book</Button>}
      </div>
    </ExpandCard>
  );
}

/** Credentials, about, experience and the latest reviews. */
function ProfileModal({ id, onClose, onBook }: { id: string; onClose: () => void; onBook: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Profile>(`/api/counsellors/${id}`).then(setP).catch((e) => setError(e.message)); }, [id]);
  return (
    <Modal title={p ? p.name : "Counsellor profile"} onClose={onClose} wide>
      {error && <p className="text-sm text-red">{error}</p>}
      {!p && !error && <p className="flex items-center gap-2 text-sm text-secondary"><Icon name="loader" size={16} className="animate-spin" />Loading…</p>}
      {p && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className={cx("grid size-14 place-items-center rounded-full text-base font-semibold", AVATAR[p.tone])}>{p.initials}</span>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="badge-check" size={16} className="text-blue" />Credentials checked by LifeLedger admins</p>
              <p className="text-sm text-secondary">{p.credential} · {p.experienceYears} years&apos; experience</p>
            </div>
          </div>
          {p.about && <p className="text-sm text-nav">{p.about}</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Info label="Specialisations" value={p.specializations.join(", ")} />
            <Info label="Languages" value={p.languages} />
            <Info label="Session" value={`${p.minutes} min · Google Meet · ${p.feeText}`} />
          </div>
          <div>
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon name="star" size={16} className="fill-amber text-amber" />{p.rating} <span className="text-sm font-normal text-secondary">average of {p.reviews} reviews</span></p>
            <div className="mt-2 space-y-2">
              {p.reviewList.length === 0 && <p className="text-sm text-secondary">No reviews yet.</p>}
              {p.reviewList.map((r, i) => (
                <div key={i} className="rounded-inner bg-card p-3">
                  <p className="flex items-center justify-between text-xs text-secondary"><span className="text-amber">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span>{r.when} · {r.topic}</p>
                  {r.review && <p className="mt-1 text-sm">{r.review}</p>}
                </div>
              ))}
            </div>
          </div>
          <Button variant="primary" icon="calendar" className="w-full" onClick={onBook}>See open slots</Button>
        </div>
      )}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-inner bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-secondary">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>;
}
