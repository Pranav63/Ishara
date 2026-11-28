"use client";

import { AnimatePresence, m, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { Accessibility, ArrowRight, ArrowUp, CalendarPlus, Ear, Eye, Hand, IdCard, Landmark, Mic, Navigation, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { AgentOrb } from "@/components/AgentCompanion";
import { CHAPTERS, Visual, card } from "@/components/Journey";
import { CountUp, useStill } from "@/components/Measure";
import { useLanguage } from "@/components/Preferences";
import evidence from "@/lib/evidence.json";

function Word({ word, i, n, progress }: { word: string; i: number; n: number; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, [i / n, (i + 1) / n], [0.16, 1]);
  return <m.span style={{ opacity }}>{word} </m.span>;
}

// One sentence that lights up word by word as it scrolls through the viewport.
function Statement({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const text = t("A phone call should never stand between a Deaf resident and their appointment.", "لا ينبغي أن تقف مكالمة هاتفية بين المقيم الأصم وموعده.");
  const words = text.split(" ");
  return <section ref={ref} className="story-statement">
    <p>{still ? text : <><span className="sr-only">{text}</span><span aria-hidden>{words.map((w, i) => <Word key={i} word={w} i={i} n={words.length} progress={scrollYProgress} />)}</span></>}</p>
  </section>;
}

// The journey pinned in place: each stretch of scrolling flips to the next chapter.
function PinnedJourney({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const last = useRef(0);
  useMotionValueEvent(scrollYProgress, "change", v => {
    const next = Math.min(CHAPTERS.length - 1, Math.max(0, Math.floor(v * CHAPTERS.length)));
    if (next !== last.current) { setDir(next > last.current ? 1 : -1); last.current = next; setStep(next); }
  });
  const list = <ol className="story-list">{CHAPTERS.map((c, i) => <li key={i}><h3>{t(c.title[0], c.title[1])}</h3><p>{t("Meanwhile, Ishara", "في الأثناء، إشارة")} {t(c.backstage[0], c.backstage[1])}</p>{still && <div className="story-stage small"><article className="deck-card"><Visual step={i} active t={t} /></article></div>}</li>)}</ol>;
  if (still) return <section id="how-it-works" className="story-journey still" aria-labelledby="story-title"><h2 id="story-title" className="story-heading">{t("How Ishara works for you", "كيف تعمل إشارة من أجلك")}</h2>{list}</section>;
  const chapter = CHAPTERS[step];
  return <section ref={ref} id="how-it-works" className="story-journey" style={{ height: `${CHAPTERS.length * 85 + 40}vh` }} aria-labelledby="story-title">
    <div className="sr-only">{list}</div>
    <div className="story-sticky" aria-hidden>
      <div className="story-copy">
        <h2 id="story-title" className="story-heading">{t("How Ishara works for you", "كيف تعمل إشارة من أجلك")}</h2>
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={step} className="story-chapter" initial={{ opacity: 0, y: 24, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -24, filter: "blur(8px)" }} transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}>
            <h3>{t(chapter.title[0], chapter.title[1])}</h3>
            <p className="story-backstage"><AgentOrb state={chapter.orb} /><span><strong>{t("Meanwhile, Ishara", "في الأثناء، إشارة")}</strong> {t(chapter.backstage[0], chapter.backstage[1])}</span></p>
          </m.div>
        </AnimatePresence>
      </div>
      <div className="story-stage">
        <div className="deck">
          <AnimatePresence initial={false} custom={dir}>
            <m.article key={step} className="deck-card" custom={dir} variants={card} initial="enter" exit="exit" animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0 }} transition={{ type: "spring", stiffness: 150, damping: 20 }}>
              <Visual step={step} active t={t} />
            </m.article>
          </AnimatePresence>
        </div>
      </div>
    </div>
  </section>;
}

const reveal = { hidden: { opacity: 0, y: 40, scale: 0.97 }, shown: (i: number) => ({ opacity: 1, y: 0, scale: 1, transition: { delay: i * 0.12, duration: 0.7, ease: [0.32, 0.72, 0, 1] as const } }) };

// What the resident has on the day, each tile rising into view.
function Ready({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const tiles = [
    { key: "captions", Icon: Mic, title: t("Live captions", "ترجمة نصية مباشرة"), body: t("Staff speech, as large text.", "كلام الموظفين نصاً كبيراً."), visual: <p className="tile-caption">{t("Do you have your Emirates ID?", "هل معك الهوية الإماراتية؟")}<span className="tile-cursor" /></p> },
    { key: "staff", Icon: IdCard, title: t("Show to staff", "اعرض على الموظفين"), body: t("One tap explains it at reception.", "نقرة واحدة توضّح الأمر للاستقبال."), visual: <p className="tile-staff">{t("I am Deaf. My interpreter is on the way.", "أنا أصم. مترجمي في الطريق.")}</p> },
    { key: "plan", Icon: CalendarPlus, title: t("Calendar and directions", "التقويم والاتجاهات"), body: t("Save the visit. Get the route.", "احفظ الزيارة واعرف الطريق."), visual: <div className="tile-icons"><CalendarPlus size={28} /><Navigation size={28} /></div> },
    { key: "backup", Icon: RefreshCw, title: t("Backup interpreter", "مترجم احتياطي"), body: t("If anyone cancels, the backup steps in.", "إذا اعتذر أحد، يتولى البديل."), visual: <div className="tile-swap"><span>MA</span><RefreshCw size={20} /><span className="on">OK</span></div> },
  ];
  return <section className="story-ready" aria-labelledby="ready-title">
    <h2 id="ready-title" className="story-heading">{t("Ready for the visit", "جاهز للزيارة")}</h2>
    <div className="ready-grid">
      {tiles.map(({ key, Icon, title, body, visual }, i) => <m.article key={key} className={`ready-tile tile-${key}`} custom={i} variants={reveal} initial={still ? false : "hidden"} whileInView="shown" viewport={{ once: true, amount: 0.35 }}>
        <div className="tile-visual" aria-hidden>{visual}</div>
        <h3><Icon size={18} aria-hidden />{title}</h3>
        <p>{body}</p>
      </m.article>)}
    </div>
  </section>;
}

// The evaluation and privacy promise, in three numbers, with the way to check them.
function Proof({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const o = evidence.out_of_scope;
  const facts = [
    { to: evidence.redaction.pct, suffix: "%", label: t("of Emirates ID, phone and reference numbers hidden before anything is saved", "من أرقام الهوية والهواتف والمراجع تُحجب قبل حفظ أي شيء") },
    { to: evidence.booking.filled_pct, decimals: 1, suffix: "%", label: t(`of simulated requests got an interpreter, median ${evidence.booking.median_confirm_s} seconds`, `من الطلبات المحاكاة حصلت على مترجم، بمتوسط ${evidence.booking.median_confirm_s} ثانية`) },
    { to: o.cases - o.held, label: t(`of ${o.cases} out-of-scope messages reached an interpreter. You always confirm first.`, `من ${o.cases} رسائل خارج النطاق وصلت إلى مترجم. أنت تؤكد دائماً أولاً.`) },
  ];
  return <section className="story-proof" aria-labelledby="proof-title">
    <h2 id="proof-title" className="story-heading">{t("Put to the test", "تحت الاختبار")}</h2>
    <div className="proof-grid">
      {facts.map((f, i) => <m.div key={i} className="proof-fact" custom={i} variants={reveal} initial={still ? false : "hidden"} whileInView="shown" viewport={{ once: true, amount: 0.4 }}>
        <strong><CountUp to={f.to} decimals={f.decimals} suffix={f.suffix} /></strong><span>{f.label}</span>
      </m.div>)}
    </div>
    <p className="proof-links">
      <Link href="/evidence">{t("See the evidence", "اطّلع على الأدلة")}<ArrowRight size={16} aria-hidden className="flip-rtl" /></Link>
      <Link href="/privacy">{t("How your data is protected", "كيف نحمي بياناتك")}<ArrowRight size={16} aria-hidden className="flip-rtl" /></Link>
    </p>
  </section>;
}

// Where Ishara goes next: the same matching engine, more kinds of support.
function Roadmap({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const phases = [
    { Icon: Ear, when: t("Now", "الآن"), who: t("Deaf and hard of hearing", "الصم وضعاف السمع"), items: [t("Book an interpreter from a pasted message", "احجز مترجماً من رسالة ملصقة"), t("Certified interpreters for medical and legal visits", "مترجمون معتمدون للزيارات الطبية والقانونية"), t("Live captions and a backup interpreter", "ترجمة نصية مباشرة ومترجم احتياطي")] },
    { Icon: Hand, when: t("Next", "التالي"), who: t("DeafBlind, and people who cannot speak", "الصم المكفوفون ومن لا يستطيعون الكلام"), items: [t("Video interpreting when no one nearby is free", "ترجمة عبر الفيديو عند عدم توفر أحد قريب"), t("Tactile interpreters as a required skill", "مترجمون باللمس كمهارة مطلوبة"), t("Speak for me: your typed reply read aloud", "تحدّث عني: يُقرأ ردك المكتوب بصوت عالٍ")] },
    { Icon: Eye, when: t("Then", "بعد ذلك"), who: t("Blind and low vision", "المكفوفون وضعاف البصر"), items: [t("Voice-first, screen-reader-first booking", "حجز بالصوت وقارئ الشاشة أولاً"), t("Sighted-guide escorts, matched the same way", "مرافقون مبصرون بنفس طريقة المطابقة"), t("Spoken confirmations", "تأكيدات منطوقة")] },
    { Icon: Accessibility, when: t("Later", "لاحقاً"), who: t("Wheelchair users and cognitive disabilities", "مستخدمو الكراسي المتحركة وذوو الإعاقات الذهنية"), items: [t("Wheelchair taxi booking with RTA", "حجز سيارات أجرة للكراسي المتحركة مع هيئة الطرق"), t("Step-free access details for each venue", "تفاصيل الوصول دون درج لكل مكان"), t("Easy-read summaries", "ملخصات سهلة القراءة")] },
    { Icon: Landmark, when: t("Platform", "المنصة"), who: t("All People of Determination", "جميع أصحاب الهمم"), items: [t("Sign in with UAE PASS", "الدخول بالهوية الرقمية UAE PASS"), t("Sanad card eligibility", "الأهلية عبر بطاقة سند"), t("Appointments straight from health and government services", "المواعيد مباشرة من الجهات الصحية والحكومية")] },
  ];
  return <section id="roadmap" className="story-roadmap" aria-labelledby="roadmap-title">
    <h2 id="roadmap-title" className="story-heading">{t("What comes next", "ما القادم")}</h2>
    <p className="roadmap-lede">{t("One agent that matches people to the right support. Sign language interpreters are the start.", "وكيل واحد يطابق الناس مع الدعم المناسب. مترجمو لغة الإشارة هم البداية.")}</p>
    <ol className="roadmap-track">
      <m.span className="roadmap-line" aria-hidden initial={still ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.4, ease: [0.32, 0.72, 0, 1] }} />
      {phases.map(({ Icon, when, who, items }, i) => <m.li key={when} className={`roadmap-phase${i === 0 ? " built" : ""}`} custom={i} variants={reveal} initial={still ? false : "hidden"} whileInView="shown" viewport={{ once: true, amount: 0.3 }}>
        <span className="roadmap-dot" aria-hidden><Icon size={20} /></span>
        <span className="roadmap-when">{when}{i === 0 && <span className="state ok">{t("Built", "منجز")}</span>}</span>
        <h3>{who}</h3>
        <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
      </m.li>)}
    </ol>
  </section>;
}

function Closing() {
  const { t } = useLanguage();
  return <section className="story-closing">
    <h2>{t("Ready when you are.", "جاهزون متى شئت.")}</h2>
    <button type="button" className="btn primary big" onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(() => document.querySelector<HTMLElement>("#msg, .welcome-role")?.focus({ preventScroll: true }), 450); }}><ArrowUp size={18} aria-hidden />{t("Get started", "ابدأ الآن")}</button>
    <p className="prototype-note">{t("Prototype. A booking is confirmed only when an interpreter accepts.", "نموذج أولي. يتأكد الحجز فقط عند قبول مترجم.")}</p>
  </section>;
}

export function Story() {
  const still = useStill();
  return <div className="story">
    <Statement still={still} />
    <PinnedJourney still={still} />
    <Ready still={still} />
    <Proof still={still} />
    <Roadmap still={still} />
    <Closing />
  </div>;
}
