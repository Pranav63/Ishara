"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { HELLO_PATHS } from "@/components/Hands";
import { WORD_PATHS } from "@/components/Logo";
import { useLanguage, usePreferences } from "@/components/Preferences";

const COUNT = 1000;
const GRID = 260; // the shapes are sampled on a canvas this size
type Dot = { x: number; y: number; vx: number; vy: number; phase: number; size: number; hue: number };

// Points spread evenly over whatever `draw` paints, as fractions of the box.
function sample(draw: (ctx: CanvasRenderingContext2D) => void): [number, number][] {
  const c = document.createElement("canvas");
  c.width = c.height = GRID;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  draw(ctx);
  const data = ctx.getImageData(0, 0, GRID, GRID).data, pts: [number, number][] = [];
  for (let y = 0; y < GRID; y += 2) for (let x = 0; x < GRID; x += 2) if (data[(y * GRID + x) * 4 + 3] > 120) pts.push([x / GRID, y / GRID]);
  for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
  return Array.from({ length: COUNT }, (_, i) => pts[i % Math.max(1, pts.length)] ?? [0.5, 0.5]);
}

const HAND = (ctx: CanvasRenderingContext2D) => {
  const k = GRID * 0.64 / 24;
  ctx.setTransform(k, 0, 0, k, GRID / 2 - 12.5 * k, GRID / 2 - 12.8 * k);
  ctx.lineWidth = 1.9; ctx.lineCap = ctx.lineJoin = "round";
  for (const d of HELLO_PATHS) ctx.stroke(new Path2D(d));
};
const WORD = (ctx: CanvasRenderingContext2D) => {
  const k = GRID * 0.92 / 2509; // the word's outline box: x 19 to 2528, y -269 to 840 (y up)
  for (const { x, y, d } of WORD_PATHS) {
    ctx.setTransform(k, 0, 0, -k, GRID / 2 + (x - 19 - 1254.5) * k, GRID / 2 - (y - 285.5) * k);
    ctx.fill(new Path2D(d));
  }
};

// The home screen's centrepiece: a cloud of glitter that gathers into a waving hand ("hello"),
// scatters, and gathers again into إشارة. It drifts away from the pointer; a tap scatters it.
export function HeroOrb({ awake }: { awake: boolean }) {
  const { prefs } = usePreferences();
  const { t } = useLanguage();
  const still = prefs.reducedMotion;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState(0);
  const live = useRef({ shape: 0, awake: false, kick: 0, since: 0 });
  live.current.awake = awake;

  useEffect(() => {
    live.current.shape = shape;
    live.current.kick = 1;
  }, [shape]);

  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setShape(s => (s + 1) % 2), 5600);
    return () => clearInterval(id);
  }, [still]);

  useEffect(() => {
    const el = canvas.current, holder = box.current;
    const ctx = el?.getContext("2d");
    if (!el || !holder || !ctx) return;
    const targets = [sample(HAND), sample(WORD)];
    let w = 0, side = 0, dpr = 1, raf = 0, visible = true, mx = -1e4, my = -1e4;
    const dots: Dot[] = Array.from({ length: COUNT }, () => ({ x: Math.random(), y: Math.random(), vx: 0, vy: 0, phase: Math.random() * Math.PI * 2, size: 0.6 + Math.random() * 0.9, hue: Math.random() }));
    const measure = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = el.offsetWidth; side = holder.offsetWidth;
      el.width = w * dpr; el.height = w * dpr;
      for (const d of dots) if (d.x <= 1) { d.x = w / 2 + (d.x - 0.5) * w; d.y = w / 2 + (d.y - 0.5) * w; }
    };
    measure();
    const resize = new ResizeObserver(measure); resize.observe(holder);
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); seen.observe(holder);
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; };
    const leave = () => { mx = my = -1e4; };
    addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);

    const paint = (time: number) => {
      const dark = document.documentElement.dataset.theme === "dark";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, w);
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      for (const d of dots) {
        const twinkle = 0.55 + 0.45 * Math.sin(time * 0.003 + d.phase);
        const a = (live.current.awake ? 0.95 : 0.8) * twinkle;
        // Blue to teal across the shape.
        ctx.fillStyle = dark ? `rgba(${120 + d.hue * 60},${200 + d.hue * 40},255,${a})` : `rgba(${10 + d.hue * 30},${90 + d.hue * 80},${216 - d.hue * 20},${a})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.size * (live.current.awake ? 1.15 : 1), 0, Math.PI * 2); ctx.fill();
      }
    };

    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      const target = targets[live.current.shape];
      const off = (w - side) / 2;
      if (live.current.kick) { // scatter a little before re-forming, so the change flows
        live.current.since = time;
        for (const d of dots) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5; d.vx += Math.cos(a) * s; d.vy += Math.sin(a) * s; }
        live.current.kick = 0;
      }
      const pull = live.current.awake ? 0.05 : 0.035;
      // The hand waves from the wrist for a couple of seconds after it forms.
      const age = time - live.current.since, turn = live.current.shape === 0 && age < 3200 ? Math.sin(age * 0.006) * 0.2 * (1 - age / 3200) : 0;
      const cos = Math.cos(turn), sin = Math.sin(turn);
      for (let i = 0; i < COUNT; i++) {
        const d = dots[i], [u0, v0] = target[i];
        const u = 0.5 + (u0 - 0.5) * cos - (v0 - 0.85) * sin, v = 0.85 + (u0 - 0.5) * sin + (v0 - 0.85) * cos;
        const tx = off + u * side + Math.sin(time * 0.0011 + d.phase) * 1.4, ty = off + v * side + Math.cos(time * 0.0013 + d.phase) * 1.4;
        d.vx += (tx - d.x) * pull; d.vy += (ty - d.y) * pull;
        const dx = d.x - mx, dy = d.y - my, dist2 = dx * dx + dy * dy;
        if (dist2 < 2200) { const f = (2200 - dist2) / 2200 * 1.6; const len = Math.sqrt(dist2) || 1; d.vx += dx / len * f; d.vy += dy / len * f; }
        d.vx *= 0.84; d.vy *= 0.84;
        d.x += d.vx; d.y += d.vy;
      }
      paint(time);
    };

    if (still) {
      const target = targets[0], off = (w - side) / 2;
      dots.forEach((d, i) => { d.x = off + target[i][0] * side; d.y = off + target[i][1] * side; });
      paint(0);
    } else raf = requestAnimationFrame(frame);
    const burst = () => { live.current.kick = 1; };
    holder.addEventListener("pointerdown", burst);
    return () => {
      cancelAnimationFrame(raf); resize.disconnect(); seen.disconnect();
      removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", leave);
      holder.removeEventListener("pointerdown", burst);
    };
  }, [still]);

  const label = shape === 0 ? t("Hello", "مرحبا") : t("Ishara means “sign”", "إشارة تعني «علامة»");
  if (prefs.textOnly) return null;
  return <div ref={box} className={`hero-orb${awake ? " awake" : ""}`} aria-hidden>
    <canvas ref={canvas} className="hero-glitter" />
    <AnimatePresence mode="wait" initial={false}>
      <m.span key={shape} className="hero-orb-label" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.4 }}>{label}</m.span>
    </AnimatePresence>
  </div>;
}
