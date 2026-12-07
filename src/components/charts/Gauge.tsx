// Semicircle gauge for the Resilience score (0–100), drawn with plain SVG.
const R = 120;
const CX = 150;
const CY = 140;

/** Point on the arc for a 0–100 value (0 = left end, 100 = right end). */
function point(value: number) {
  const angle = Math.PI * (1 - value / 100);
  return { x: CX + R * Math.cos(angle), y: CY - R * Math.sin(angle) };
}

function arc(from: number, to: number) {
  const a = point(from);
  const b = point(to);
  return `M ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y}`;
}

export function Gauge({ value, label, labelClass }: { value: number; label: string; labelClass: string }) {
  const knob = point(value);
  return (
    <svg viewBox="0 0 300 170" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`Score ${value}, ${label}`}>
      <path d={arc(0, 100)} stroke="#E3E8F2" strokeWidth="18" fill="none" strokeLinecap="round" />
      <path d={arc(60, 80)} stroke="#DCE6FA" strokeWidth="18" fill="none" />
      <path d={arc(80, 100)} stroke="#DCF5E5" strokeWidth="18" fill="none" strokeLinecap="round" />
      <path d={arc(0, value)} stroke="#14161F" strokeWidth="18" fill="none" strokeLinecap="round" />
      <circle cx={knob.x} cy={knob.y} r="11" fill="#fff" stroke="#14161F" strokeWidth="4" />
      <text x={CX} y={CY - 10} textAnchor="middle" fontSize="44" fontWeight="700" fill="#1A1D29">{value}</text>
      <text x={CX} y={CY + 18} textAnchor="middle" fontSize="13" fontWeight="500" className={labelClass}>{label}</text>
    </svg>
  );
}
