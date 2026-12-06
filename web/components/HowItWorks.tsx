"use client";

import { AnimatePresence, m } from "motion/react";
import { ChevronDown, Hand, Pause, Play, Sparkles, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { AgentOrb } from "@/components/AgentCompanion";
import { CHAPTERS, Visual } from "@/components/Journey";
import { useStill } from "@/components/Measure";
import { useLanguage } from "@/components/Preferences";
import { Modal } from "@/components/ui";

const STEP_MS = 5200;
// Who passes what to whom in each chapter: 0 you, 1 Ishara, 2 interpreters.
const ROUTES = [[0, 1], [1, 0], [1, 2], [2, 0], [1, 1]];

export function HowItWorks({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useLanguage();
  const still = useStill();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const auto = playing && !still && open;
  useEffect(() => { if (open) { setStep(0); setPlaying(true); } }, [open]);
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => setStep(s => (s + 1) % CHAPTERS.length), STEP_MS);
    return () => clearTimeout(id);
  }, [auto, step]);
  const pick = (i: number) => { setStep(i); setPlaying(false); };
  const chapter = CHAPTERS[step];
  const [from, to] = ROUTES[step];
  const lanes = [[UserRound, t("You", "أنت")], [Sparkles, t("Ishara", "إشارة")], [Hand, t("Interpreters", "المترجمون")]] as const;
  const questions = [
    [t("Where does the appointment message come from?", "من أين تأتي رسالة الموعد؟"), t("From the clinic, hospital or office that booked you: usually an SMS, email or WhatsApp confirmation. Copy the text and paste it, or type the place, date and time yourself. If Ishara is on Telegram, you can forward the message to it instead.", "من العيادة أو المستشفى أو الجهة التي حجزت موعدك، وعادةً ما تكون رسالة تأكيد نصية أو بريداً إلكترونياً أو رسالة واتساب. انسخ النص وألصقه، أو اكتب المكان والتاريخ والوقت بنفسك. إذا كانت إشارة متاحة على تيليجرام، يمكنك إعادة توجيه الرسالة إليها.")],
    [t("How will I get updates?", "كيف تصلني التحديثات؟"), t("Your private request page updates live, and you can save it in Requests. On Telegram, Ishara messages you only when something needs you or changes: details to check, a confirmed interpreter, a replacement, coordinator help and your visit summary. Offers and declines are never sent to you.", "تتحدث صفحة طلبك الخاصة مباشرة، ويمكنك حفظها في الطلبات. على تيليجرام، لا تراسلك إشارة إلا عند الحاجة إليك أو عند حدوث تغيير: تفاصيل للمراجعة، أو تأكيد المترجم، أو بديل، أو دعم المنسق، أو ملخص زيارتك. لا تُرسل إليك العروض أو الاعتذارات.")],
    [t("What if nobody is available?", "ماذا لو لم يتوفر مترجم؟"), t("Your request goes to the coordinator queue. Remote video support is shown when available. If an interpreter cancels, matching starts again.", "ينتقل طلبك إلى قائمة انتظار المنسق. يظهر الدعم المرئي عن بُعد عند توفره. إذا اعتذر المترجم، تبدأ المطابقة مجدداً.")],
    [t("Who uses Coordinator?", "من يستخدم عرض المنسق؟"), t("Coordinators are the Ishara support team. They manage offers and support requests; you stay on your private request page. They sign in from Ishara team sign-in in the menu; the demo also lets you try their view.", "المنسقون هم فريق دعم إشارة. يديرون العروض وطلبات الدعم، وتبقى أنت في صفحة طلبك الخاصة. يسجّلون الدخول من «دخول فريق إشارة» في القائمة؛ ويتيح العرض التجريبي تجربة واجهتهم أيضاً.")],
    [t("How are interpreters matched?", "كيف تتم مطابقة المترجمين؟"), t("By sign language, availability and appointment type. Medical and legal appointments require certified interpreters.", "حسب لغة الإشارة والتوفر ونوع الموعد. تتطلب المواعيد الطبية والقانونية مترجمين معتمدين.")],
    [t("What about my privacy?", "ماذا عن خصوصيتي؟"), t("Phone numbers, email addresses and ID numbers are hidden before storage. Arrival times come from the interpreter, without GPS tracking. Share only the details needed for your appointment.", "تُحجب أرقام الهاتف وعناوين البريد وأرقام الهوية قبل التخزين. يشارك المترجم وقت الوصول دون تتبع الموقع. شارك فقط التفاصيل اللازمة لموعدك.")],
  ];
  return <Modal open={open} onClose={onClose} wide title={t("How Ishara works", "كيف تعمل إشارة")} closeLabel={t("Close guide", "إغلاق الدليل")}><div className="how">
    <div className="how-player">
      <ol className="how-steps" role="list">{CHAPTERS.map((c, i) => <li key={i}>
        <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => pick(i)}>
          <span className="how-step-number" aria-hidden>{i + 1}</span>
          <span className="how-step-text"><strong>{t(c.title[0], c.title[1])}</strong>{i === step && <span>{t("Meanwhile, Ishara", "في الأثناء، إشارة")} {t(c.backstage[0], c.backstage[1])}</span>}</span>
          {i === step && auto && <m.span key={`p-${step}`} className="how-progress" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: STEP_MS / 1000, ease: "linear" }} aria-hidden />}
        </button>
      </li>)}</ol>
      <div className="how-stage story-stage" aria-hidden>
        <div className="how-lanes">
          {lanes.map(([Icon, label], i) => <span key={label} className={`how-lane${i === from || i === to ? " on" : ""}`}><span className="how-lane-dot">{i === 1 ? <AgentOrb state={chapter.orb} /> : <Icon size={18} />}</span>{label}</span>)}
          {!still && from !== to && <m.span key={`${step}-dot`} className="how-packet" initial={{ left: `${from * 50}%`, opacity: 0 }} animate={{ left: [`${from * 50}%`, `${to * 50}%`], opacity: [0, 1, 1, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.4, ease: "easeInOut" }} />}
        </div>
        <div className="deck"><AnimatePresence mode="wait" initial={false}>
          <m.article key={step} className="deck-card" initial={still ? false : { opacity: 0, y: 24, scale: 0.94, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, y: -16, scale: 0.97, filter: "blur(6px)" }} transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}>
            <Visual step={step} active t={t} />
          </m.article>
        </AnimatePresence></div>
      </div>
    </div>
    {!still && <button type="button" className="btn small how-play" onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? t("Pause", "إيقاف مؤقت") : t("Play", "تشغيل")}</button>}
    <h3 className="how-faq-title">{t("Questions", "أسئلة")}</h3>
    <div className="how-questions">{questions.map(([question, answer]) => <details key={question} name="ishara-help-questions"><summary>{question}<ChevronDown size={16} aria-hidden /></summary><p>{answer}</p></details>)}</div>
  </div></Modal>;
}
