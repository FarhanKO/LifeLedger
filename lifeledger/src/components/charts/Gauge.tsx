"use client";
// Semicircle gauge for the Resilience score (0–100), drawn with plain SVG.
// When the page opens, the arc and the number count up from 0 and overshoot a little before settling
// ("easeOutBack"), so the score jumps up into place. People who ask for less motion see the final value at once.
import { useEffect, useRef, useState } from "react";
import { motionAllowed } from "@/components/ui/Reveal";

const DURATION = 1100; // ms
/** 0 → 1 with a small overshoot past 1 near the end, then back to exactly 1. */
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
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
  const [shown, setShown] = useState(0); // the value drawn right now, while it counts up
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current || !motionAllowed(ref.current)) return setShown(value);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      setShown(value * easeOutBack(t));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ref]);

  const drawn = Math.max(0, Math.min(100, shown)); // the overshoot never draws past the ends of the arc
  const knob = point(drawn);
  return (
    <svg ref={ref} viewBox="0 0 300 170" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`Score ${value}, ${label}`}>
      <path d={arc(0, 100)} stroke="#E3E8F2" strokeWidth="18" fill="none" strokeLinecap="round" />
      <path d={arc(60, 80)} stroke="#DCE6FA" strokeWidth="18" fill="none" />
      <path d={arc(80, 100)} stroke="#DCF5E5" strokeWidth="18" fill="none" strokeLinecap="round" />
      {drawn > 0.5 && <path d={arc(0, drawn)} stroke="#14161F" strokeWidth="18" fill="none" strokeLinecap="round" />}
      <circle cx={knob.x} cy={knob.y} r="11" fill="#fff" stroke="#14161F" strokeWidth="4" />
      <text x={CX} y={CY - 10} textAnchor="middle" fontSize="44" fontWeight="700" fill="#1A1D29">{Math.round(shown)}</text>
      <text x={CX} y={CY + 18} textAnchor="middle" fontSize="13" fontWeight="500" className={labelClass}>{label}</text>
    </svg>
  );
}
