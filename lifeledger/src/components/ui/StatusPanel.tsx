// One calm card for "this page could not be shown" moments: the error and not-found pages use it.
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";

export function StatusPanel({ icon, tone = "blue", title, text, children, className }: {
  icon: string;
  tone?: "blue" | "red";
  title: string;
  text: string;
  children?: React.ReactNode; // the action buttons
  className?: string;
}) {
  return (
    <section role={tone === "red" ? "alert" : undefined} className={cx("grid place-items-center gap-4 rounded-[24px] bg-card px-6 py-14 text-center sm:rounded-outer", className)}>
      <span className={cx("grid size-14 place-items-center rounded-[16px]", tone === "red" ? "bg-red-bg text-red" : "bg-white text-blue")}>
        <Icon name={icon} size={26} />
      </span>
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-secondary">{text}</p>
      </div>
      {children && <div className="flex flex-wrap justify-center gap-2.5">{children}</div>}
    </section>
  );
}
