// Small building blocks from the Figma design system: Card, Chip, Button, Progress.
import Link from "next/link";
import { Icon } from "./Icon";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** Outer periwinkle card (radius 32) or the white inner card (radius 20). */
/** The classes of a card: inner (white, small radius), hero (blue gradient) or the default periwinkle. */
export const cardClass = ({ inner = false, hero = false }: { inner?: boolean; hero?: boolean } = {}) =>
  cx(inner ? "rounded-inner bg-white p-4" : "rounded-[24px] p-5 sm:rounded-outer sm:p-6", !inner && (hero ? "hero" : "bg-card"));

export function Card({ children, className, inner = false, hero = false }: { children: React.ReactNode; className?: string; inner?: boolean; hero?: boolean }) {
  return (
    <section className={cx(cardClass({ inner, hero }), className)}>
      {children}
    </section>
  );
}

export type Tone = "neutral" | "blue" | "green" | "amber" | "red" | "violet" | "ink";

const CHIP_TONES: Record<Tone, string> = {
  neutral: "bg-white text-nav",
  blue: "bg-blue-bg text-blue",
  green: "bg-green-bg text-green",
  amber: "bg-amber-bg text-amber",
  red: "bg-red-bg text-red",
  violet: "bg-violet-bg text-violet",
  ink: "bg-ink text-white",
};

const DOT: Record<Tone, string> = {
  neutral: "bg-muted", blue: "bg-blue", green: "bg-green", amber: "bg-amber", red: "bg-red", violet: "bg-violet", ink: "bg-white",
};

/** Pill chip, 24px high, optional leading dot. */
export function Chip({ children, tone = "neutral", dot = false, className }: { children: React.ReactNode; tone?: Tone; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium", CHIP_TONES[tone], className)}>
      {dot && <span className={cx("size-1.5 rounded-full", DOT[tone])} />}
      {children}
    </span>
  );
}

/** Buckets always use the same colours: Essentials blue, Discretionary amber, Debt red, Savings green, Goals violet. */
export const BUCKET_TONE: Record<string, Tone> = { ESSENTIALS: "blue", DISCRETIONARY: "amber", DEBT: "red", SAVINGS: "green", GOALS: "violet" };
export const BUCKET_BAR: Record<string, string> = { ESSENTIALS: "bg-blue", DISCRETIONARY: "bg-amber", DEBT: "bg-red", SAVINGS: "bg-green", GOALS: "bg-violet" };

type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";
const BUTTON: Record<ButtonVariant, string> = {
  primary: "bg-ink text-white hover:bg-black",
  secondary: "bg-white text-primary border border-line hover:bg-card",
  soft: "bg-active text-primary hover:bg-[#cfdcf7]",
  ghost: "text-primary hover:bg-card",
  danger: "bg-red-bg text-red hover:bg-[#fbd3d3]",
};

type ButtonProps = {
  children: React.ReactNode;
  variant?: ButtonVariant;
  icon?: string;
  href?: string;
  size?: "md" | "sm";
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">;

export function Button({ children, variant = "secondary", icon, href, size = "md", className, ...rest }: ButtonProps) {
  const classes = cx(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[14px] font-semibold transition-[color,background-color,scale] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100",
    size === "md" ? "h-11 px-4 text-[15px]" : "h-9 px-3 text-sm",
    BUTTON[variant],
    className,
  );
  const content = (
    <>
      {icon && <Icon name={icon} size={size === "md" ? 18 : 16} />}
      {children}
    </>
  );
  if (href) return <Link href={href} className={classes}>{content}</Link>;
  return <button className={classes} {...rest}>{content}</button>;
}

/** Thin progress bar (black by default, like the Figma bars). */
export function Progress({ value, className, barClass = "bg-ink" }: { value: number; className?: string; barClass?: string }) {
  return (
    <div className={cx("h-2 w-full overflow-hidden rounded-full bg-white", className)}>
      <div className={cx("h-full rounded-full", barClass)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/** Round icon tile used in rows (white square with an icon). */
export function IconTile({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx("grid size-10 shrink-0 place-items-center rounded-[12px] bg-white text-primary", className)}>
      <Icon name={name} size={18} />
    </span>
  );
}

export { cx };

/** A coloured message line: red for errors, green for success, amber for warnings. */
export function Notice({ children, tone = "red", className }: { children: React.ReactNode; tone?: "red" | "green" | "amber" | "blue"; className?: string }) {
  if (!children) return null;
  const colours = { red: "bg-red-bg text-red", green: "bg-green-bg text-green", amber: "bg-amber-bg text-amber", blue: "bg-blue-bg text-blue" };
  return <p className={cx("rounded-[12px] px-3 py-2 text-sm", colours[tone], className)}>{children}</p>;
}

/** Empty state inside a card: an icon, one sentence and an optional action. */
export function Empty({ icon, text, children }: { icon: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-3 rounded-inner bg-white px-4 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-[14px] bg-card"><Icon name={icon} size={22} /></span>
      <p className="max-w-sm text-sm text-secondary">{text}</p>
      {children}
    </div>
  );
}
