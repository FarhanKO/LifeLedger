// LifeLedger's own AI mark, used everywhere the AI speaks (Explain this, the assistant, Ask LifeLedger AI).
// A speech bubble (the AI explains) holding the rising ledger line from our logo (your money), with an
// "insight" dot in the corner. Drawn on lucide's 24-unit grid with the same stroke, so it sits next to them.
// Use it as <Icon name="ai" />. With accent, the dot is violet: the colour of everything Educational.

export function AiMark({ size = 20, className, strokeWidth = 1.75, accent = false }: { size?: number; className?: string; strokeWidth?: number; accent?: boolean }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden
    >
      {/* The bubble, left open at the top right for the dot. */}
      <path d="M14.5 3.5H6A3.5 3.5 0 0 0 2.5 7v8A3.5 3.5 0 0 0 6 18.5h1.5V22l4.5-3.5h6a3.5 3.5 0 0 0 3.5-3.5v-3.5" />
      {/* The ledger line, rising like the logo. */}
      <path d="m6.5 14.5 3-3 2.5 2.5 3-3" />
      {/* The insight dot. */}
      <circle cx="19.5" cy="4.5" r="2.5" stroke="none" className={accent ? "fill-violet" : "fill-current"} />
    </svg>
  );
}
