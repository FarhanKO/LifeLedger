// Buttons on the public pages always say what happens when you press them.
// - CtaLink: a large button-style link with one plain sentence under it (visible on every screen size).
// - Tip: a small dark note that appears when a compact button in the top bar is hovered or focused.
// Both connect the sentence to the button with aria-describedby, so screen readers read it too.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";

type Variant = "primary" | "secondary" | "light" | "outline-light";

const STYLES: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-black",
  secondary: "border border-line bg-white text-primary hover:bg-card",
  light: "bg-white text-ink hover:bg-active", // on dark or photo backgrounds
  "outline-light": "border border-white/45 text-white hover:bg-white/10",
};

/** Log in and sign up open as a pop-up over the homepage (see AuthPopup), so these links only add ?auth=… */
export const AUTH = {
  login: "/?auth=login",
  signup: "/?auth=signup",
  counsellor: "/?auth=signup&role=counsellor",
};

/** The homepage sections, for the top bar, its phone menu and the footer. */
export const SECTIONS = [
  { href: "#features", label: "Features", about: "Everything LifeLedger can do, in four groups" },
  { href: "#how-it-works", label: "How it works", about: "From sign-up to your first plan in four steps" },
  { href: "#calculator", label: "Try it", about: "See how long your savings would last" },
  { href: "#counsellors", label: "Counsellors", about: "Verified people you can book for advice" },
  { href: "#privacy", label: "Privacy", about: "Who can see your data, and what we never ask for" },
  { href: "#faq", label: "FAQ", about: "Short answers to common questions" },
];

/** Section heading size shared by the homepage sections. */
export const h2 = "text-[clamp(2rem,3.6vw,2.875rem)] font-bold leading-[1.08] tracking-[-0.03em] text-balance text-primary";

/** Shared look for the big homepage buttons (also used by plain <button>s such as the sign-up role picker). */
export const ctaClass =
  "inline-flex h-[52px] items-center justify-center gap-2.5 rounded-[16px] px-6 text-[15px] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue";

export function CtaLink({ id, href, hint, children, variant = "primary", icon, className }: {
  id: string; // unique on the page; the hint gets `${id}-hint`
  href: string;
  hint: React.ReactNode;
  children: React.ReactNode;
  variant?: Variant;
  icon?: string;
  className?: string;
}) {
  const onDark = variant === "light" || variant === "outline-light";
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      {/* scroll={false}: opening the pop-up must not jump the page back to the top */}
      <Link href={href} scroll={!href.startsWith("/?auth")} aria-describedby={`${id}-hint`} className={cx(ctaClass, STYLES[variant])}>
        {icon && <Icon name={icon} size={18} />}
        {children}
      </Link>
      <p id={`${id}-hint`} className={cx("text-[13px] leading-5", onDark ? "text-white/75" : "text-secondary")}>{hint}</p>
    </div>
  );
}

/** Wrap a compact button; `text` shows below it on hover or keyboard focus. Give the button aria-describedby={id}. */
export function Tip({ id, text, children, align = "right" }: { id: string; text: string; children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        id={id}
        className={cx(
          "pointer-events-none absolute top-full z-50 mt-2.5 w-64 translate-y-1 rounded-[14px] bg-ink px-3.5 py-3 text-left text-[13px] font-normal leading-5 text-white opacity-0 shadow-[0_16px_40px_-12px_rgba(20,22,31,0.45)] transition duration-150",
          "group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100",
          align === "right" ? "right-0" : "left-0",
        )}
      >
        {text}
      </span>
    </span>
  );
}
