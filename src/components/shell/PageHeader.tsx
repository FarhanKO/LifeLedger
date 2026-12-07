// Page title + subtitle on the left, action buttons on the right (primary action last).
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle: string; actions?: React.ReactNode }) {
  return (
    <div className="mt-6 flex flex-col gap-4 sm:mt-7 xl:flex-row xl:items-end xl:justify-between">
      <div>
        <h1 className="text-[26px] font-bold leading-tight sm:text-[28px]">{title}</h1>
        <p className="mt-1 text-[15px] text-secondary">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-3 xl:shrink-0">{actions}</div>}
    </div>
  );
}
