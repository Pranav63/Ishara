"use client";

import { animate, m, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { usePreferences } from "@/components/Preferences";

const EASE = [0.16, 1, 0.3, 1] as const;

// True when the resident asked for less motion, in the app or the system.
export function useStill() {
  const { prefs } = usePreferences();
  const [still, setStill] = useState(false);
  useEffect(() => setStill(prefs.reducedMotion || prefs.textOnly || window.matchMedia("(prefers-reduced-motion: reduce)").matches), [prefs.reducedMotion, prefs.textOnly]);
  return still;
}

// A number that counts up once it scrolls into view. Screen readers get the final value.
export function CountUp({ to, decimals = 0, prefix = "", suffix = "" }: { to: number; decimals?: number; prefix?: string; suffix?: string }) {
  const still = useStill();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  const value = useMotionValue(0);
  const text = useTransform(value, v => prefix + v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (!seen) return;
    const run = animate(value, to, { duration: still ? 0 : 1.4, ease: EASE });
    return () => run.stop();
  }, [seen, still, to, value]);
  return <span ref={ref} className="num"><span className="sr-only">{prefix + to.toFixed(decimals) + suffix}</span><m.span aria-hidden>{text}</m.span></span>;
}

// A ring that fills to a percentage when it comes into view.
export function Ring({ pct, children }: { pct: number; children: React.ReactNode }) {
  const still = useStill();
  return <div className="ring">
    <svg viewBox="0 0 48 48" aria-hidden>
      <circle className="ring-track" cx="24" cy="24" r="20" />
      <m.circle className="ring-fill" cx="24" cy="24" r="20" initial={{ pathLength: still ? pct / 100 : 0 }} whileInView={{ pathLength: pct / 100 }} viewport={{ once: true }} transition={{ duration: 1.4, ease: EASE }} />
    </svg>
    <div className="ring-label">{children}</div>
  </div>;
}

// A horizontal bar that grows from `from` to `pct` when it comes into view.
export function Bar({ pct, from = 0, tone }: { pct: number; from?: number; tone?: "green" | "rose" | "muted" }) {
  const still = useStill();
  return <span className="bar" aria-hidden><m.span className={`bar-fill${tone ? ` ${tone}` : ""}`} initial={{ scaleX: (still ? pct : from) / 100 }} whileInView={{ scaleX: pct / 100 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE, delay: 0.1 }} /></span>;
}
