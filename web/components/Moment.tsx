"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, EyeOff, MessageSquareText, RefreshCw } from "lucide-react";
import { useRef } from "react";
import { useLanguage } from "@/components/Preferences";

gsap.registerPlugin(useGSAP, ScrollTrigger);

type T = (en: string, ar: string) => string;

// The SMS, word for word. Spans marked `f` are read into the card; spans marked `s` are hidden.
function Sms({ t, ar }: { t: T; ar: boolean }) {
  const f = (k: string, text: string) => <span className="m-f" data-k={k}>{text}</span>;
  const s = (text: string) => <span className="m-s"><span>{text}</span><i>{t("hidden", "محجوب")}</i></span>;
  return <article className="m-sms">
    <header><MessageSquareText size={16} aria-hidden />{t("SMS · Rashid Hospital", "رسالة · مستشفى راشد")}</header>
    {!ar
      ? <p>Dear patient, your Cardiology appointment at {f("place", "Rashid Hospital")}, {f("area", "Oud Metha")} is on {f("when", "Thu 8 Jan, 10:30")}. Emirates ID {s("784-1990-1234567-1")}. Ref {s("88213409")}. Please arrive 15 minutes early.</p>
      : <p>عزيزنا المراجع، موعدك في قسم القلب في {f("place", "مستشفى راشد")}، {f("area", "عود ميثاء")} يوم {f("when", "الخميس 8 يناير، 10:30")}. الهوية الإماراتية {s("784-1990-1234567-1")}. المرجع {s("88213409")}. يرجى الحضور قبل 15 دقيقة.</p>}
  </article>;
}

function Card({ t }: { t: T }) {
  const rows: [string, string, string][] = [
    ["place", t("Place", "المكان"), t("Rashid Hospital", "مستشفى راشد")],
    ["area", t("Area", "المنطقة"), t("Oud Metha, Dubai", "عود ميثاء، دبي")],
    ["when", t("When", "الموعد"), t("Thu 8 Jan · 10:30", "الخميس 8 يناير · 10:30")],
    ["type", t("Visit", "الزيارة"), t("Medical · certified interpreter", "طبية · مترجم معتمد")],
    ["lang", t("Sign language", "لغة الإشارة"), t("Emirati Sign Language", "لغة الإشارة الإماراتية")],
  ];
  return <article className="m-card">
    <header>{t("Ishara read", "قرأت إشارة")}</header>
    <dl>{rows.map(([k, label, value]) => <div key={k} className="m-row" data-k={k}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="m-hid"><EyeOff size={14} aria-hidden />{t("2 private numbers hidden before saving", "حُجب رقمان خاصان قبل الحفظ")}</p>
  </article>;
}

function Phone({ t }: { t: T }) {
  return <div className="m-phone">
    <div className="m-screen">
      <p className="m-offer-tag">{t("New offer · reply in 45 s", "عرض جديد · الرد خلال 45 ث")}</p>
      <div className="m-offer">
        <strong>{t("Rashid Hospital", "مستشفى راشد")}</strong>
        <span>{t("Thu 8 Jan · 10:30 · medical", "الخميس 8 يناير · 10:30 · طبية")}</span>
        <ul><li>{t("8 min away", "8 د")}</li><li>{t("certified", "معتمدة")}</li><li>{t("medical experience", "خبرة طبية")}</li></ul>
        <span className="m-accept">{t("Accept", "قبول")}</span>
      </div>
      <div className="m-done">
        <span className="m-tick"><Check size={30} strokeWidth={3} aria-hidden /></span>
        <strong>{t("Mariam A. accepted", "قبلت مريم أ.")}</strong>
        <span>{t("Briefing sent. Confirmation sent in English and Arabic.", "أُرسل الملخص. وأُرسل التأكيد بالعربية والإنجليزية.")}</span>
        <span className="m-backup"><RefreshCw size={14} aria-hidden />{t("Backup ready: Omar K.", "بديل جاهز: عمر ك.")}</span>
      </div>
    </div>
  </div>;
}

// The special moment: one hospital SMS becomes a confirmed interpreter as you scroll.
// The section is pinned; scrolling scrubs a timeline. With reduced motion it is a still, four-part picture.
export function Moment({ still }: { still: boolean }) {
  const { t, lang } = useLanguage();
  const root = useRef<HTMLElement>(null);
  const steps = [
    [t("A message arrives", "تصل رسالة"), t("Paste it, or add a screenshot. It is read on your phone.", "الصقها أو أرفق لقطة شاشة. تُقرأ على هاتفك.")],
    [t("Ishara reads it", "إشارة تقرؤها"), t("Place, area, time, visit type and sign language.", "المكان والمنطقة والوقت ونوع الزيارة ولغة الإشارة.")],
    [t("Private numbers disappear", "تختفي الأرقام الخاصة"), t("Emirates ID and references are hidden before anything is saved.", "تُحجب الهوية والمراجع قبل حفظ أي شيء.")],
    [t("The right interpreter is offered", "يُعرض على المترجم المناسب"), t("Certified for medical visits, close by and reliable.", "معتمد للزيارات الطبية، قريب وموثوق.")],
    [t("Accepted, with a backup", "مقبول، مع بديل"), t("You get a confirmation. A second interpreter waits, just in case.", "يصلك تأكيد. ومترجم ثانٍ ينتظر احتياطاً.")],
  ];

  useGSAP(() => {
    if (still) return;
    const q = gsap.utils.selector(root);
    const stage = q(".m-stage")[0] as HTMLElement;
    const setStep = (i: number) => root.current?.setAttribute("data-step", String(i));
    // Each read value starts where its words sit in the SMS, then flies into its row.
    const from = (k: string, axis: "x" | "y") => () => {
      const word = stage.querySelector(`.m-f[data-k="${k}"]`), row = stage.querySelector(`.m-row[data-k="${k}"] dd`);
      if (!word || !row) return 0;
      const a = word.getBoundingClientRect(), b = row.getBoundingClientRect();
      return axis === "x" ? a.left - b.left : a.top - b.top;
    };
    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: { trigger: q(".m-pin")[0], start: "top top", end: "+=360%", pin: true, scrub: 0.6, invalidateOnRefresh: true,
        onUpdate: s => setStep(Math.min(4, Math.floor(s.progress * 5))) },
    });
    tl.to(q(".m-f"), { backgroundSize: "100% 100%", duration: 0.5, stagger: 0.12 }, 0.3)
      .from(q(".m-card"), { opacity: 0, y: 30, duration: 0.4 }, "<0.2")
      .from(q(".m-row dt"), { opacity: 0, duration: 0.3, stagger: 0.06 }, "<");
    for (const k of ["place", "area", "when"]) tl.from(q(`.m-row[data-k="${k}"] dd`), { x: from(k, "x"), y: from(k, "y"), duration: 0.7, ease: "power3.out" }, "<0.08");
    tl.from(q('.m-row[data-k="type"] dd, .m-row[data-k="lang"] dd'), { opacity: 0, x: -12, duration: 0.4, stagger: 0.1 }, "<0.3")
      .to(q(".m-s > span"), { filter: "blur(7px)", opacity: 0.35, duration: 0.5 }, "+=0.3")
      .to(q(".m-s > i"), { opacity: 1, duration: 0.4 }, "<0.2")
      .from(q(".m-hid"), { opacity: 0, y: 8, duration: 0.4 }, "<")
      .to(q(".m-sms"), { y: -12, opacity: 0, duration: 0.6 }, "+=0.4")
      .to(q(".m-card"), { scale: 0.55, y: 40, opacity: 0, duration: 0.7 }, "<0.1")
      // The phone waits until the card has gone, so the two never overlap on a narrow screen.
      .from(q(".m-phone"), { yPercent: 40, opacity: 0, duration: 0.8, ease: "power3.out" }, ">-0.05")
      .to(q(".m-accept"), { backgroundColor: "#ffd43b", duration: 0.3 }, "+=0.4")
      .set(q(".m-accept"), { color: "#0e1a1a" }, "<0.15")
      .to(q(".m-offer, .m-offer-tag"), { opacity: 0, y: -16, duration: 0.4 }, "+=0.1")
      .from(q(".m-done"), { opacity: 0, scale: 0.92, duration: 0.5, ease: "back.out(1.6)" }, "<0.15")
      .from(q(".m-backup"), { opacity: 0, y: 10, duration: 0.4 }, "+=0.15")
      .to({}, { duration: 0.5 });
  }, { scope: root, dependencies: [still, lang], revertOnUpdate: true });

  return <section ref={root} id="how-it-works" className={`moment${still ? " still" : ""}`} data-step="0" aria-labelledby="moment-title">
    <div className="m-pin">
      <div className="m-copy">
        <p className="m-kicker">{t("How it works", "كيف تعمل")}</p>
        <h2 id="moment-title">{t("From one message to a confirmed interpreter", "من رسالة واحدة إلى مترجم مؤكَّد")}</h2>
        <ol className="m-steps">{steps.map(([title, body], i) => <li key={i} data-i={i}><span className="m-num" aria-hidden>{`0${i + 1}`}</span><span><strong>{title}</strong><small>{body}</small></span></li>)}</ol>
      </div>
      <div className="m-stage" aria-hidden>
        <Sms t={t} ar={lang === "ar"} />
        <Card t={t} />
        <Phone t={t} />
      </div>
    </div>
  </section>;
}
