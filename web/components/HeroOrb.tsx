"use client";

import { AnimatePresence, animate, m, useAnimationFrame, useInView, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { CalendarCheck2, Check, Hand, Mail, MapPin, MessageCircle, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Orb from "@/components/Orb";
import { useLanguage, usePreferences } from "@/components/Preferences";

const FLOAT = { stiffness: 90, damping: 14, mass: 0.8 };
const WAVE = [0, -22, 18, -14, 10, -4, 0];
const TURN = 0.00009; // radians per millisecond: one orbit in about 70 seconds
// Messages come in on the left (SMS, email, WhatsApp); the booking goes out on the right.
const NODES = [
  { key: "sms", Icon: MessageSquare }, { key: "mail", Icon: Mail }, { key: "wa", Icon: MessageCircle },
  { key: "pin", Icon: MapPin }, { key: "mariam", label: "MA" }, { key: "cal", Icon: CalendarCheck2 },
];
const angleOf = (i: number, time: number) => Math.PI / 2 + (i * 2 * Math.PI) / NODES.length + time * TURN;

// One node on the orbit. Nodes in front of the orb are larger and brighter; behind it they fade.
function Satellite({ i, time, rx, ry }: { i: number; time: MotionValue<number>; rx: MotionValue<number>; ry: MotionValue<number> }) {
  const node = NODES[i];
  const depth = useTransform(time, t => Math.sin(angleOf(i, t)));
  const x = useTransform(() => Math.cos(angleOf(i, time.get())) * rx.get());
  const y = useTransform(() => Math.sin(angleOf(i, time.get())) * ry.get());
  const scale = useTransform(depth, d => 0.72 + 0.28 * (d + 1) / 2);
  const opacity = useTransform(depth, d => 0.45 + 0.55 * (d + 1) / 2);
  const zIndex = useTransform(depth, d => (d > 0 ? 3 : 0));
  return <m.span className={`orbit-node node-${node.key}`} style={{ x, y, scale, opacity, zIndex }}>
    {node.Icon ? <node.Icon size={18} strokeWidth={2} /> : <b>{node.label}</b>}
  </m.span>;
}

// Ishara's agent on the home screen: the React Bits Orb with the journey circling it.
// Messages fly in, the agent waves, a booking pops out. Tap it for a burst.
export function HeroOrb({ awake }: { awake: boolean }) {
  const { prefs } = usePreferences();
  const { t } = useLanguage();
  const still = prefs.reducedMotion;
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref);
  const [bg, setBg] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [pulses, setPulses] = useState<number[]>([]);
  const [note, setNote] = useState<number | null>(null);
  const px = useMotionValue(0), py = useMotionValue(0), wave = useMotionValue(0);
  const time = useMotionValue(0), spread = useMotionValue(1), size = useMotionValue(200), room = useMotionValue(400);
  const packetX = useMotionValue(0), packetY = useMotionValue(0), packetO = useMotionValue(0);
  const x = useSpring(useTransform(px, [-1, 1], [-16, 16]), FLOAT);
  const y = useSpring(useTransform(py, [-1, 1], [-12, 12]), FLOAT);
  const rotateX = useSpring(useTransform(py, [-1, 1], [16, -16]), FLOAT);
  const rotateY = useSpring(useTransform(px, [-1, 1], [-16, 16]), FLOAT);
  const handX = useTransform(x, v => v * 0.8), handY = useTransform(y, v => v * 0.8);
  // The orbit is wide and flat, and the pointer leans it.
  const rx = useTransform(() => Math.min(size.get() * 1.35, room.get()) * spread.get());
  const ry = useTransform(() => size.get() * (0.3 + py.get() * 0.08) * spread.get());
  const pathW = useTransform(() => rx.get() * 2), pathH = useTransform(() => ry.get() * 2);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setBg(getComputedStyle(root).getPropertyValue("--bg").trim());
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => { size.set(el.offsetWidth); room.set(innerWidth / 2 - 30); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    addEventListener("resize", measure);
    return () => { observer.disconnect(); removeEventListener("resize", measure); };
  }, [size, room]);

  useEffect(() => {
    if (still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const follow = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      px.set(clamp((e.clientX - r.left - r.width / 2) / (innerWidth / 2)));
      py.set(clamp((e.clientY - r.top - r.height / 2) / (innerHeight / 2)));
    };
    const rest = () => { px.set(0); py.set(0); };
    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => { window.removeEventListener("pointermove", follow); document.documentElement.removeEventListener("pointerleave", rest); };
  }, [still, px, py]);

  useAnimationFrame((_, delta) => { if (!still && visible) time.set(time.get() + Math.min(delta, 50)); });

  const hello = () => animate(wave, WAVE, { duration: 1, ease: "easeInOut" });
  useEffect(() => { if (awake && !still) hello(); }, [awake, still]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every few seconds a message flies in from SMS, email or WhatsApp and a booking step pops out.
  useEffect(() => {
    if (still || !visible) return;
    let k = 0;
    const id = setInterval(() => {
      const from = k % 3, a = angleOf(from, time.get());
      packetX.set(Math.cos(a) * rx.get()); packetY.set(Math.sin(a) * ry.get()); packetO.set(1);
      animate(packetX, 0, { duration: 0.9, ease: [0.5, 0, 0.75, 0] });
      animate(packetY, 0, { duration: 0.9, ease: [0.5, 0, 0.75, 0], onComplete: () => {
        packetO.set(0); setFlash(true); hello(); setNote(k % 3); k++;
        setTimeout(() => setFlash(false), 900);
        setTimeout(() => setNote(null), 2600);
      } });
    }, 4800);
    return () => clearInterval(id);
  }, [still, visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const burst = () => {
    if (still) return;
    hello();
    setPulses(p => [...p, Date.now()]);
    animate(spread, [1, 1.32, 1], { duration: 1.1, ease: [0.34, 1.56, 0.64, 1] });
    animate(time, time.get() + 900, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
  };

  const notes = [t("Rashid Hospital · Thu 10:30", "مستشفى راشد · الخميس 10:30"), t("Mariam A. accepted", "قبلت مريم أ."), t("Backup ready", "البديل جاهز")];
  if (prefs.textOnly) return null;
  return <m.div ref={ref} className={`hero-orb${awake ? " awake" : ""}`} aria-hidden onPointerDown={burst}
    style={still ? undefined : { x, y, rotateX, rotateY, transformPerspective: 700 }}>
    <div className="orbit">
      <m.svg className="orbit-path" viewBox="-100 -100 200 200" preserveAspectRatio="none" style={{ width: pathW, height: pathH }}><ellipse cx="0" cy="0" rx="100" ry="100" /></m.svg>
      {NODES.map((n, i) => <Satellite key={n.key} i={i} time={time} rx={rx} ry={ry} />)}
      <m.span className="orbit-packet" style={{ x: packetX, y: packetY, opacity: packetO }} />
    </div>
    {bg && <Orb colors={["#3d8bff", "#2ec5d3", "#0a3a9e"]} backgroundColor={bg} size={0.8} forceHoverState={awake || flash} speed={awake || flash ? 1.6 : 0.7} hoverIntensity={1.5} wobble={1.6} trail={1.5} glow={1.2} paused={still} dpr={1.5} />}
    {pulses.map(id => <m.span key={id} className="orb-pulse" initial={{ scale: 0.7, opacity: 0.7 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} onAnimationComplete={() => setPulses(p => p.filter(v => v !== id))} />)}
    <m.span className="hero-orb-mark" style={still ? undefined : { x: handX, y: handY }}><m.span className="hero-orb-hand" style={{ rotate: wave }}><Hand strokeWidth={1.8} /></m.span></m.span>
    <AnimatePresence>{note !== null && <m.span key={note} className="orb-note glass" initial={{ opacity: 0, y: 14, scale: 0.8, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, y: -10, filter: "blur(6px)" }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>
      <Check size={14} strokeWidth={3} />{notes[note]}
    </m.span>}</AnimatePresence>
  </m.div>;
}

// "for your hospital visit / court hearing / …": the places Ishara helps with, one at a time.
export function HeroWords() {
  const { t } = useLanguage();
  const { prefs } = usePreferences();
  const words = [t("hospital visit", "زيارة المستشفى"), t("court hearing", "جلسة المحكمة"), t("visa interview", "مقابلة التأشيرة"), t("school meeting", "اجتماع المدرسة"), t("job interview", "مقابلة العمل")];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (prefs.reducedMotion || prefs.textOnly) return;
    const id = setInterval(() => setI(v => (v + 1) % 5), 2600);
    return () => clearInterval(id);
  }, [prefs.reducedMotion, prefs.textOnly]);
  return <p className="hero-words" aria-hidden>
    {t("for your ", "لـ")}
    <span className="hero-words-slot"><AnimatePresence mode="wait" initial={false}>
      <m.span key={words[i]} className="hero-word" initial={{ opacity: 0, y: "0.6em", filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: "-0.6em", filter: "blur(8px)" }} transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}>{words[i]}</m.span>
    </AnimatePresence></span>
  </p>;
}
