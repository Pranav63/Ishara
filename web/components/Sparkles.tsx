"use client";

import { useEffect, useRef } from "react";
import { usePreferences } from "@/components/Preferences";

type Mote = { x: number; y: number; depth: number; size: number; phase: number };
const ease = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// Glitter that waits until the page is scrolled: it bursts out of the orb (or the top of the
// page), settles into a field across the screen, and drifts with scrolling and the pointer.
// Nearer motes move more. Calm at the top, so the first screen stays quiet.
export function Sparkles() {
  const { prefs } = usePreferences();
  const canvas = useRef<HTMLCanvasElement>(null);
  const off = prefs.reducedMotion || prefs.textOnly || prefs.contrast;

  useEffect(() => {
    const el = canvas.current;
    if (off || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const motes: Mote[] = Array.from({ length: innerWidth < 600 ? 70 : 130 }, () => ({ x: Math.random(), y: Math.random(), depth: 0.2 + Math.random() * 0.8, size: 0.6 + Math.random() * 1.8, phase: Math.random() * Math.PI * 2 }));
    let w = 0, h = 0, dpr = 1, ox = 0, oy = 0, raf = 0, px = 0, py = 0, tx = 0, ty = 0;
    const measure = () => {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth; h = innerHeight;
      el.width = w * dpr; el.height = h * dpr;
      const orb = document.querySelector(".hero-orb")?.getBoundingClientRect();
      ox = orb ? orb.left + orb.width / 2 : w / 2;
      oy = orb ? orb.top + orb.height / 2 + scrollY : h * 0.2;
    };
    const move = (e: PointerEvent) => { tx = e.clientX / w - 0.5; ty = e.clientY / h - 0.5; };
    measure();
    const settle = setTimeout(measure, 700); // after fonts and the hero settle
    addEventListener("resize", measure);
    addEventListener("pointermove", move, { passive: true });

    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      const progress = scrollY / h;
      const appear = ease(0.06, 0.45, progress);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (appear === 0 || document.hidden) return;
      const spread = ease(0.06, 0.9, progress);
      px += (tx - px) * 0.05; py += (ty - py) * 0.05;
      const dark = document.documentElement.dataset.theme === "dark";
      const cx = ox, cy = oy - scrollY;
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      for (const m of motes) {
        // Where the mote rests: spread over the screen, scrolling past at its own depth, wrapping round.
        const restX = m.x * w - px * 60 * m.depth;
        const restY = ((m.y * h - scrollY * (0.15 + m.depth * 0.45)) % (h + 40) + h + 40) % (h + 40) - 20 - py * 40 * m.depth;
        const x = cx + (restX - cx) * spread, y = cy + (restY - cy) * spread;
        const twinkle = 0.45 + 0.55 * Math.sin(time * 0.002 + m.phase) ** 2;
        const alpha = twinkle * appear * (0.35 + m.depth * 0.65) * (dark ? 0.85 : 0.55);
        const s = m.size * (0.7 + m.depth) * (1 + (1 - spread) * 0.8);
        ctx.fillStyle = dark ? `rgba(${m.depth > 0.6 ? "210,235,255" : "120,200,255"},${alpha})` : `rgba(${m.depth > 0.6 ? "10,100,216" : "46,160,200"},${alpha})`;
        ctx.beginPath();
        if (s > 2.2) { // the larger ones are four-point stars
          ctx.moveTo(x, y - s * 2.2); ctx.quadraticCurveTo(x, y, x + s * 2.2, y); ctx.quadraticCurveTo(x, y, x, y + s * 2.2); ctx.quadraticCurveTo(x, y, x - s * 2.2, y); ctx.quadraticCurveTo(x, y, x, y - s * 2.2);
        } else ctx.arc(x, y, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { clearTimeout(settle); cancelAnimationFrame(raf); removeEventListener("resize", measure); removeEventListener("pointermove", move); };
  }, [off]);

  if (off) return null;
  return <canvas ref={canvas} className="sparkles" aria-hidden />;
}
