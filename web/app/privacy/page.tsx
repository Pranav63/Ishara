"use client";

import { AnimatePresence, m } from "motion/react";
import { Check, CheckCircle2, ClipboardPaste, Clock, EyeOff, Minus, Server, Trash2, UserCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { InfoPage } from "@/components/InfoPage";
import { useStill } from "@/components/Measure";
import { useLanguage } from "@/components/Preferences";
import evidence from "@/lib/evidence.json";

const ROLES = ["you", "interpreter", "coordinator"] as const;
type Role = typeof ROLES[number];

export default function Privacy() {
  const { t } = useLanguage();
  const still = useStill();
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [role, setRole] = useState<Role>("interpreter");
  const red = evidence.redaction;

  const steps = [
    { Icon: ClipboardPaste, title: t("You paste the message", "تلصق الرسالة"), body: t("From SMS, email or WhatsApp. No account, no phone call.", "من رسالة نصية أو بريد أو واتساب. بلا حساب ولا مكالمة.") },
    { Icon: EyeOff, title: t("Private numbers are hidden first", "تُحجب الأرقام الخاصة أولاً"), body: t("Emirates ID, phone, email and long reference numbers are removed before the message is saved or read by any model.", "تُزال أرقام الهوية والهاتف والبريد وأرقام المراجع الطويلة قبل حفظ الرسالة أو قراءتها بأي نموذج."), example: true },
    { Icon: UserCheck, title: t("You confirm", "تؤكد أنت"), body: t("Nobody is contacted until you check the place, time and sign language.", "لا يُتصل بأحد حتى تتحقق من المكان والوقت ولغة الإشارة.") },
    { Icon: CheckCircle2, title: t("The interpreter gets a briefing", "يتلقى المترجم ملخصاً"), body: t("Place, time, visit type and your name. Never your message.", "المكان والوقت ونوع الزيارة واسمك. وليس رسالتك أبداً.") },
    { Icon: Trash2, title: t(`Deleted after ${evidence.retention_days} days`, `يُحذف بعد ${evidence.retention_days} يوماً`), body: t("Everything about the request is erased automatically after the visit. Or delete it yourself at any time.", "يُمحى كل ما يخص الطلب تلقائياً بعد الزيارة. أو احذفه بنفسك في أي وقت.") },
  ];
  // The story plays by itself until the reader picks a step.
  useEffect(() => {
    if (still || touched) return;
    const id = setInterval(() => setStep(s => (s + 1) % steps.length), 3800);
    return () => clearInterval(id);
  }, [still, touched, steps.length]);
  const go = (i: number) => { setTouched(true); setStep(i); };
  const S = steps[step];

  // What each person can see. true = shown, false = never shown.
  const data: [string, string, Record<Role, boolean>][] = [
    ["Your message (numbers hidden)", "رسالتك (بعد حجب الأرقام)", { you: true, interpreter: false, coordinator: true }],
    ["Your name, if you add one", "اسمك إن أضفته", { you: true, interpreter: true, coordinator: true }],
    ["Place, time and visit type", "المكان والوقت ونوع الزيارة", { you: true, interpreter: true, coordinator: true }],
    ["Interpreter's name and arrival time", "اسم المترجم ووقت وصوله", { you: true, interpreter: true, coordinator: true }],
    ["Your mobile or email, from sign-up", "جوالك أو بريدك من التسجيل", { you: true, interpreter: false, coordinator: true }],
    ["Emirates ID, phone, email inside your message", "الهوية والهاتف والبريد داخل رسالتك", { you: false, interpreter: false, coordinator: false }],
  ];
  const roleName: Record<Role, string> = { you: t("You", "أنت"), interpreter: t("Interpreter", "المترجم"), coordinator: t("Coordinator", "المنسق") };

  return <InfoPage wide>
    <header className="ev-hero">
      <p className="ev-kicker">{t("Privacy", "الخصوصية")}</p>
      <h1>{t("Your message, and nothing more", "رسالتك، ولا شيء أكثر")}</h1>
      <p className="info-lede">{t("Appointment messages can hold sensitive details. Follow one through Ishara.", "قد تحتوي رسائل المواعيد على تفاصيل حساسة. تابع رسالة واحدة عبر إشارة.")}</p>
    </header>

    <section className="pv-journey" aria-labelledby="pv-journey">
      <h2 id="pv-journey" className="sr-only">{t("What happens to your message", "ما يحدث لرسالتك")}</h2>
      <ol className="pv-rail">
        <m.span className="pv-rail-fill" aria-hidden animate={{ scaleX: step / (steps.length - 1) }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        {steps.map((s, i) => <li key={i}><button type="button" aria-current={i === step ? "step" : undefined} className={i <= step ? "on" : undefined} onClick={() => go(i)} aria-label={s.title}><s.Icon size={18} aria-hidden /></button></li>)}
      </ol>
      <AnimatePresence mode="wait" initial={false}>
        <m.div key={step} className="pv-step" aria-live="polite" initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.28 }}>
          <p className="ev-kicker">{t(`Step ${step + 1} of ${steps.length}`, `الخطوة ${step + 1} من ${steps.length}`)}</p>
          <h3>{S.title}</h3>
          <p>{S.body}</p>
          {S.example && <p className="ev-msg ev-redact" dir="ltr">{red.example.after.split(" ").map((w, i) => <span key={i} className={w.startsWith("[") ? "ev-mask" : undefined}>{w} </span>)}</p>}
        </m.div>
      </AnimatePresence>
    </section>

    <section className="pv-who" aria-labelledby="pv-who">
      <div className="ev-panel-head">
        <h2 id="pv-who">{t("Who sees what", "من يرى ماذا")}</h2>
        <div className="ev-tabs compact" role="group" aria-label={t("Choose a person", "اختر شخصاً")}>
          {ROLES.map(r => <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}>
            {role === r && <m.span layoutId="pv-role" className="seg-thumb" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span>{roleName[r]}</span>
          </button>)}
        </div>
      </div>
      <ul className="pv-matrix">{data.map(([en, ar, who]) => <li key={en} className={who[role] ? "shown" : "hidden"}>
        <m.span key={`${role}-${en}`} className="pv-mark" initial={still ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }} aria-hidden>{who[role] ? <Check size={16} /> : <Minus size={16} />}</m.span>
        <span>{t(en, ar)}</span>
        <span className="sr-only">{who[role] ? t("shown", "ظاهر") : t("not shown", "غير ظاهر")}</span>
      </li>)}</ul>
      <p className="small muted">{t("Coordinators sign in to see requests. Identity numbers are removed before saving, so nobody can see them, including us.", "يسجل المنسقون الدخول لرؤية الطلبات. تُزال أرقام الهوية قبل الحفظ، فلا يراها أحد، ولا نحن.")}</p>
    </section>

    <section className="pv-facts">
      <div><Clock size={20} aria-hidden /><strong>{evidence.retention_days} {t("days", "يوماً")}</strong><span>{t("after the visit, everything is deleted. Only anonymous counts remain.", "بعد الزيارة يُحذف كل شيء. تبقى الأعداد المجهولة فقط.")}</span></div>
      <div><Trash2 size={20} aria-hidden /><strong>{t("Delete now", "احذف الآن")}</strong><span>{t("Open your request and choose Delete my request. The booking is cancelled and everything is removed at once.", "افتح طلبك واختر «احذف طلبي». يُلغى الحجز ويُحذف كل شيء فوراً.")}</span></div>
      <div><Server size={20} aria-hidden /><strong>{t("Prototype hosting", "استضافة تجريبية")}</strong><span>{t("Runs on cloud servers outside the UAE with fictional data. A real pilot would keep data and model processing in the UAE.", "يعمل على خوادم سحابية خارج الإمارات ببيانات خيالية. أي تجربة حقيقية ستُبقي البيانات والمعالجة داخل الإمارات.")}</span></div>
    </section>

    <p className="info-foot"><Link href="/evidence#privacy">{t(`Redaction is tested: ${red.caught} of ${red.planted} planted identifiers removed`, `الحجب مُختبر: أُزيل ${red.caught} من ${red.planted} معرّفاً مزروعاً`)}</Link></p>
  </InfoPage>;
}
