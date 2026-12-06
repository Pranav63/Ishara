"use client";

import { Brain, Cog, Eye, Gauge, Monitor, Server, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { InfoPage } from "@/components/InfoPage";
import { useLanguage } from "@/components/Preferences";
import { api } from "@/lib/api";

type Where = "phone" | "server" | "ai";

// How Ishara works under the hood: what runs on the phone, on the server, and the one place a model helps.
// Every number here comes from the code: api/ishara/matcher.py, dispatcher.py and config.py.
export default function BehindTheScenes() {
  const { t } = useLanguage();
  const [model, setModel] = useState<string | null>(null);
  useEffect(() => { api.config().then(c => setModel(c.llm)).catch(() => {}); }, []);

  const where: Record<Where, { Icon: typeof Smartphone; label: string }> = {
    phone: { Icon: Smartphone, label: t("On the phone", "على الهاتف") },
    server: { Icon: Server, label: t("Server rules", "قواعد الخادم") },
    ai: { Icon: Brain, label: t("AI model", "نموذج ذكاء اصطناعي") },
  };

  const steps: { where: Where; title: string; body: string; code: string }[] = [
    { where: "phone", title: t("A screenshot becomes text", "لقطة الشاشة تصبح نصاً"), body: t("Tesseract reads Arabic and English in the browser. The picture is never uploaded.", "يقرأ Tesseract العربية والإنجليزية داخل المتصفح. لا تُرفع الصورة أبداً."), code: "web/lib/ocr.ts" },
    { where: "server", title: t("Private numbers are hidden", "تُحجب الأرقام الخاصة"), body: t("Emirates ID, phone, email and long numbers are removed before anything is saved or read by a model.", "تُزال أرقام الهوية والهاتف والبريد والأرقام الطويلة قبل الحفظ أو القراءة بأي نموذج."), code: "POST /api/requests · redact.py" },
    { where: "server", title: t("Rules read the message", "القواعد تقرأ الرسالة"), body: t("Word lists in English and Arabic find the place, area, date, time, visit type and sign language. Anything guessed is marked “assumed”.", "قوائم كلمات بالعربية والإنجليزية تجد المكان والمنطقة والتاريخ والوقت ونوع الزيارة ولغة الإشارة. وكل ما يُخمَّن يُعلَّم «مفترض»."), code: "parser.py · parse_rules" },
    { where: "ai", title: t("A model double-checks the reading", "نموذج يراجع القراءة"), body: t("It gets the already-hidden text and returns the same fields as JSON. If it is off, slow or wrong-shaped, the rules' reading stands.", "يتلقى النص بعد الحجب ويعيد الحقول نفسها بصيغة JSON. إن كان متوقفاً أو بطيئاً أو أعاد شكلاً خاطئاً، تبقى قراءة القواعد."), code: "parser.py · refine_with_llm" },
    { where: "phone", title: t("The resident confirms", "المقيم يؤكد"), body: t("Missing or assumed details are highlighted. A greeting, a taxi or a trip abroad has no place or time, so it is held here. No interpreter is contacted before this.", "تُبرز التفاصيل الناقصة أو المفترضة. التحية أو طلب سيارة أجرة أو رحلة خارج الدولة بلا مكان أو وقت، فتتوقف هنا. لا يُتصل بأي مترجم قبل ذلك."), code: "POST /api/r/{token}/approve" },
    { where: "server", title: t("Rules pick the interpreters", "القواعد تختار المترجمين"), body: t("Hard filters, then a score out of 100. Explained below.", "شروط إلزامية ثم درجة من 100. الشرح بالأسفل."), code: "matcher.py · rank" },
    { where: "server", title: t("Offers go out in waves", "العروض تُرسل على دفعات"), body: t("The top 2 get 45 seconds each. A timer checks every second; on a decline or timeout the next 2 get it. No one left: the coordinator queue.", "يحصل أفضل اثنين على 45 ثانية. مؤقت يفحص كل ثانية؛ عند الاعتذار أو انتهاء الوقت ينتقل العرض للاثنين التاليين. لا أحد: قائمة المنسق."), code: "dispatcher.py · _plan, tick" },
    { where: "phone", title: t("First to accept gets it", "أول من يقبل يحصل عليه"), body: t("The other offer is withdrawn, a briefing goes to the interpreter, a bilingual confirmation to the resident, and a backup is lined up.", "يُسحب العرض الآخر، ويُرسل ملخص للمترجم، وتأكيد بلغتين للمقيم، ويُجهَّز بديل."), code: "POST /api/i/{token}/offers/{id}/accept" },
    { where: "server", title: t("Every screen updates live", "كل الشاشات تتحدث مباشرة"), body: t("Resident, interpreter and coordinator pages listen to one event stream, so nobody refreshes.", "صفحات المقيم والمترجم والمنسق تستمع لتدفق أحداث واحد، فلا حاجة للتحديث."), code: "GET /api/stream" },
    { where: "ai", title: t("After the visit: a plain summary", "بعد الزيارة: ملخص بسيط"), body: t("The interpreter's notes become a short summary in English and Arabic. Without a model, the notes are shown as written.", "تتحول ملاحظات المترجم إلى ملخص قصير بالإنجليزية والعربية. دون نموذج تُعرض الملاحظات كما كُتبت."), code: "briefing.py · build_summary" },
    { where: "server", title: t("Deleted after 30 days", "الحذف بعد 30 يوماً"), body: t("An hourly job erases every request 30 days after its visit. Only counts remain.", "مهمة كل ساعة تمحو كل طلب بعد 30 يوماً من زيارته. تبقى الأعداد فقط."), code: "dispatcher.py · purge" },
  ];

  const weights: [string, number, string][] = [
    [t("Travel time", "وقت التنقل"), 40, t("0 min full, 60+ min none", "0 دقيقة كاملة، 60+ لا شيء")],
    [t("Visit-type experience", "خبرة نوع الزيارة"), 25, t("done this type: full, else 30%", "سبق له: كاملة، وإلا 30%")],
    [t("Reliability", "الموثوقية"), 20, t("learned from past offers", "تُتعلَّم من العروض السابقة")],
    [t("Certified", "معتمد"), 15, t("yes or no", "نعم أو لا")],
  ];
  // A worked example with the formula from matcher.py, for a medical visit.
  const example: [string, string, string][] = [
    ["Mariam A.", t("8 min · certified · medical · 90% reliable", "8 د · معتمدة · طبي · 90% موثوقية"), "93"],
    ["Omar K.", t("16 min · certified · no medical · 68% reliable", "16 د · معتمد · بلا طبي · 68% موثوقية"), "65"],
    ["Sana R.", t("not certified", "غير معتمدة"), t("skipped", "مستبعدة")],
  ];
  const learn: [string, string][] = [[t("Completed", "أكمل"), "100%"], [t("Declined", "اعتذر"), "80%"], [t("Let it expire", "تركه ينتهي"), "40%"], [t("Cancelled after accepting", "ألغى بعد القبول"), "0%"]];

  return <InfoPage wide>
    <h1>{t("Behind the scenes", "خلف الكواليس")}</h1>
    <p className="info-lede">{t("What runs where, from the first message to the visit. In short: AI helps read. Rules decide who is offered the job.", "ما الذي يعمل وأين، من أول رسالة حتى الزيارة. باختصار: الذكاء الاصطناعي يساعد في القراءة، والقواعد تقرر لمن يُعرض العمل.")}</p>

    <div className="bts-split">
      <section className="bts-card ai">
        <h2><Brain size={18} aria-hidden />{t("Where AI helps", "أين يساعد الذكاء الاصطناعي")}</h2>
        <ul><li>{t("Double-checking how a message was read", "مراجعة قراءة الرسالة")}</li><li>{t("Writing the plain summary after a visit", "كتابة الملخص البسيط بعد الزيارة")}</li></ul>
        <p>{t("Both are optional. If the model is off, Ishara still works on rules.", "كلاهما اختياري. إن توقف النموذج تعمل إشارة بالقواعد.")}{model && <> {t("On this server:", "على هذا الخادم:")} <strong dir="ltr">{model}</strong>.</>}</p>
      </section>
      <section className="bts-card rules">
        <h2><Cog size={18} aria-hidden />{t("Where rules decide (no AI)", "أين تقرر القواعد (بلا ذكاء اصطناعي)")}</h2>
        <ul><li>{t("Hiding private numbers", "حجب الأرقام الخاصة")}</li><li>{t("Choosing and ranking interpreters", "اختيار المترجمين وترتيبهم")}</li><li>{t("Offers, timers, backups, deletion", "العروض والمؤقتات والبدلاء والحذف")}</li></ul>
        <p>{t("Who gets the job must be the same every time and easy to explain, so every offer shows its reasons.", "يجب أن يكون اختيار المترجم ثابتاً وسهل الشرح، لذا يُظهر كل عرض أسبابه.")}</p>
      </section>
    </div>

    <h2 className="bts-h">{t("Step by step", "خطوة بخطوة")}</h2>
    <p className="bts-key">{(Object.keys(where) as Where[]).map(w => { const W = where[w]; return <span key={w} className={`bts-tag at-${w}`}><W.Icon size={14} aria-hidden />{W.label}</span>; })}</p>
    <ol className="bts-steps">
      {steps.map((s, i) => { const W = where[s.where]; return <li key={i} className={`at-${s.where}`}>
        <span className="bts-num" aria-hidden>{i + 1}</span>
        <div>
          <span className={`bts-tag at-${s.where}`}><W.Icon size={14} aria-hidden />{W.label}</span>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
          <code dir="ltr">{s.code}</code>
        </div>
      </li>; })}
    </ol>

    <h2 className="bts-h" id="matching">{t("How an interpreter is picked", "كيف يُختار المترجم")}</h2>
    <div className="bts-split">
      <section className="bts-card">
        <h3><Eye size={16} aria-hidden />{t("1. Must pass all of these", "1. يجب اجتياز كل هذه")}</h3>
        <ul><li>{t("Marked available", "متاح")}</li><li>{t("No overlapping job", "لا موعد متداخل")}</li><li>{t("Not already offered this request", "لم يُعرض عليه هذا الطلب")}</li><li>{t("Signs the language needed", "يجيد لغة الإشارة المطلوبة")}</li><li>{t("Certified, for medical and legal visits", "معتمد، للزيارات الطبية والقانونية")}</li></ul>
      </section>
      <section className="bts-card">
        <h3><Gauge size={16} aria-hidden />{t("2. Then a score out of 100", "2. ثم درجة من 100")}</h3>
        <ul className="bts-weights">{weights.map(([label, w, hint]) => <li key={label}><span><strong>{label}</strong> <small>{hint}</small></span><span className="bts-bar" aria-hidden><i style={{ width: `${w / 40 * 100}%` }} /></span><b>{w}%</b></li>)}</ul>
      </section>
    </div>
    <section className="bts-card">
      <h3><Monitor size={16} aria-hidden />{t("Example: a medical visit", "مثال: زيارة طبية")}</h3>
      <ul className="bts-example">{example.map(([name, why, score]) => <li key={name}><strong>{name}</strong><span>{why}</span><b>{score}</b></li>)}</ul>
      <p>{t("Mariam is offered first, with her reasons shown. Repeat visits: whoever already has one visit in the series goes to the top.", "يُعرض على مريم أولاً مع أسبابها. للزيارات المتكررة: من لديه زيارة في السلسلة يتصدر القائمة.")}</p>
    </section>
    <section className="bts-card">
      <h3>{t("Reliability learns from every outcome", "الموثوقية تتعلم من كل نتيجة")}</h3>
      <p>{t("Each result moves the score 15% of the way toward:", "كل نتيجة تحرك الدرجة 15% نحو:")}</p>
      <ul className="bts-example">{learn.map(([what, to]) => <li key={what}><strong>{what}</strong><span /><b>{to}</b></li>)}</ul>
      <p>{t("Saying no honestly costs little. Cancelling late costs the most.", "الاعتذار الصريح يكلف قليلاً. الإلغاء المتأخر يكلف أكثر.")}</p>
    </section>

    <p className="info-foot">{t("Built with Next.js on Vercel and FastAPI with SQLite on Railway. Measured results:", "مبني بـ Next.js على Vercel و FastAPI مع SQLite على Railway. النتائج المقاسة:")} <Link href="/evidence">{t("Evidence", "الأدلة")}</Link> · <Link href="/privacy">{t("Privacy", "الخصوصية")}</Link></p>
  </InfoPage>;
}
