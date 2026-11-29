"use client";

import { AnimatePresence, m } from "motion/react";
import { IdCard, MessageSquareQuote, MessagesSquare, Trash2, Video, X } from "lucide-react";
import { use, useEffect, useRef, useState } from "react";
import { RequestHistory } from "@/components/RequestHistory";
import { forgetRequest, rememberRequest } from "@/lib/request-history";
import { MotionRoot } from "@/components/Motion";
import { Sparkles } from "@/components/Sparkles";
import Link from "next/link";
import { AgentTimeline } from "@/components/AgentTimeline";
import { usePreferences } from "@/components/Preferences";
import { SiteMenu } from "@/components/SiteMenu";
import { ReviewAppointment } from "@/components/ReviewAppointment";
import { StatusCard } from "@/components/StatusCard";
import { TextBridge } from "@/components/TextBridge";
import { VisitPrep, useVisitQuestions } from "@/components/VisitPrep";
import { api } from "@/lib/api";
import type { Lang } from "@/lib/preferences";
import { areaName } from "@/lib/locale";
import { initials } from "@/lib/format";
import { useLive } from "@/lib/live";
import type { Snapshot } from "@/lib/types";

const T = {
  en: {
    home: "Home", reviewing: "Review your appointment details", coordinator: "Coordinator support", queued: "Your request is in the coordinator queue. It has not been acknowledged yet.", acknowledged: "A coordinator has acknowledged your request.",
    your: "Your appointment", steps: ["Message received", "Finding your interpreter", "Interpreter confirmed", "Visit complete"], stages: ["Received", "Matching", "Confirmed", "Done"],
    replacing: "Finding a replacement", escalated: "No local interpreter is available", interpreter: "Your interpreter", lookFor: "Look for",
    arrives: "Planned arrival by", staff: "Show to Staff", talk: "Conversation", size: "Text size", contrast: "High contrast", alertsOn: "Flash and vibrate on updates",
    alertsOff: "Alerts off", lang: "العربية", messages: "Messages", summary: "Summary of your visit", you: "You", updated: "Update",
    pending: "Not confirmed yet. You do not need to do anything.", invalid: "Could not load your appointment. Check your connection or ask the coordinator to check your link.",
    loading: "Loading your appointment…", retry: "Try again", settings: "Display settings", progress: "Progress", close: "Close",
    textOnly: "Text-first mode", textHelp: "Text-first mode is on. Flashing, vibration and video are off. All updates remain available as text.",
    offline: "Connection lost. Showing the last saved update. Arrival estimates may be out of date.",
    eta: (n: number) => `Interpreter is about ${n} ${n === 1 ? "minute" : "minutes"} away`,
    arrived: "Your interpreter has reported that they have arrived.", overdue: "The estimated arrival time has passed. Waiting for a new update.",
    noEta: "Your interpreter has not shared an arrival estimate yet.", reported: "Reported by your interpreter at",
    remote: "Remote video interpreting", remoteOpen: "Open remote interpreter service", newTab: "opens in a new tab",
    remoteHelp: "Opens the remote interpreting provider. Sign-in and service availability may apply. Opening the service does not confirm an interpreter.",
    remoteUnavailable: "Remote interpreting is not configured. Ask staff to help arrange support.",
    remoteAbout: "About Sanad Relay", noLocal: "No in-person interpreter is confirmed. You can try remote support.",
    sign: "Signed confirmation", signTranscript: "An interpreter has been confirmed for your appointment. Read their name and your appointment details on this page.",
    signMissing: "A reviewed Emirati Sign Language confirmation video is not available yet. Your written confirmation is below.",
    signFailed: "The signed video could not be played. Your written confirmation is below.",
    signNote: "This clip confirms the booking status. The interpreter’s name, date and place are in your written confirmation.",
  },
  ar: {
    home: "الرئيسية", reviewing: "راجع تفاصيل موعدك", coordinator: "دعم المنسق", queued: "طلبك في قائمة انتظار المنسق. لم يتم استلامه بعد.", acknowledged: "أكد المنسق استلام طلبك.",
    your: "موعدك", steps: ["تم استلام الرسالة", "نبحث عن مترجمك", "تم تأكيد المترجم", "اكتملت الزيارة"], stages: ["الاستلام", "المطابقة", "التأكيد", "الاكتمال"],
    replacing: "نبحث عن مترجم بديل", escalated: "لا يتوفر مترجم محلي حالياً", interpreter: "مترجمك", lookFor: "ابحث عن",
    arrives: "وقت الوصول المخطط", staff: "اعرض على الموظفين", talk: "محادثة", size: "حجم النص", contrast: "تباين عالٍ", alertsOn: "وميض واهتزاز عند التحديث",
    alertsOff: "التنبيهات متوقفة", lang: "English", messages: "الرسائل", summary: "ملخص زيارتك", you: "أنت", updated: "تحديث",
    pending: "لم يتم التأكيد بعد. لا تحتاج إلى فعل أي شيء.", invalid: "تعذر تحميل موعدك. تحقق من اتصالك أو اطلب من المنسق التحقق من رابطك.",
    loading: "جارٍ تحميل موعدك…", retry: "حاول مرة أخرى", settings: "إعدادات العرض", progress: "التقدم", close: "إغلاق",
    textOnly: "وضع النص أولاً", textHelp: "وضع النص أولاً مفعّل. الوميض والاهتزاز والفيديو متوقفة. تبقى جميع التحديثات متاحة كنص.",
    offline: "انقطع الاتصال. نعرض آخر تحديث محفوظ. قد تكون تقديرات الوصول قديمة.",
    eta: (n: number) => `الوصول المتوقع للمترجم خلال ${new Intl.NumberFormat("ar-AE").format(n)} دقيقة تقريباً`,
    arrived: "أبلغ مترجمك عن وصوله.", overdue: "انقضى وقت الوصول المتوقع. بانتظار تحديث جديد.",
    noEta: "لم يشارك مترجمك تقديراً لوقت الوصول بعد.", reported: "أبلغ المترجم عن هذا التحديث الساعة",
    remote: "الترجمة المرئية عن بُعد", remoteOpen: "افتح خدمة الترجمة عن بُعد", newTab: "يفتح في علامة تبويب جديدة",
    remoteHelp: "يفتح مقدم خدمة الترجمة عن بُعد. قد يلزم تسجيل الدخول وتخضع الخدمة للتوفر. فتح الخدمة لا يؤكد حجز مترجم.",
    remoteUnavailable: "خدمة الترجمة عن بُعد غير مهيأة. اطلب من الموظفين المساعدة في ترتيب الدعم.",
    remoteAbout: "عن خدمة سند للتواصل المرئي", noLocal: "لم يتم تأكيد مترجم حضوري. يمكنك تجربة الدعم عن بُعد.",
    sign: "تأكيد بلغة الإشارة", signTranscript: "تم تأكيد مترجم لموعدك. اقرأ اسمه وتفاصيل موعدك في هذه الصفحة.",
    signMissing: "فيديو تأكيد مُراجع بلغة الإشارة الإماراتية غير متاح بعد. التأكيد المكتوب أدناه.",
    signFailed: "تعذر تشغيل فيديو الإشارة. التأكيد المكتوب أدناه.",
    signNote: "يؤكد هذا المقطع حالة الحجز. اسم المترجم والتاريخ والمكان في التأكيد المكتوب.",
  },
};

const fmt = (ts: number, lang: Lang, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-GB", { timeZone: "Asia/Dubai", hour12: false, ...opts }).format(ts * 1000);
const dayTime = (ts: number, lang: Lang) => fmt(ts, lang, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const time = (ts: number, lang: Lang) => fmt(ts, lang, { hour: "2-digit", minute: "2-digit" });

function stepIndex(s: Snapshot["status"]) {
  return { parsing: 0, reviewing: 0, dispatching: 1, replanning: 1, escalated: 1, confirmed: 2, completed: 3 }[s];
}

// Deaf users cannot hear a notification sound: flash the screen and vibrate instead.
function useVisualAlert(key: string | undefined, enabled: boolean) {
  const [flash, setFlash] = useState(0);
  const prev = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!key) return;
    if (prev.current && prev.current !== key && enabled) {
      setFlash((n) => n + 1);
      try { navigator.vibrate?.([220, 120, 220]); } catch {}
    }
    prev.current = key;
  }, [key, enabled]);
  return flash;
}

export default function Requester({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { data, error, refresh } = useLive(() => api.requester(token), { requesterToken: token });
  const { prefs } = usePreferences();
  const [historySaved, setHistorySaved] = useState(true);
  useEffect(() => { if (data) setHistorySaved(rememberRequest(data.token)); }, [data?.token]);
  const [staff, setStaff] = useState(false);
  const [bridge, setBridge] = useState(false);
  const [questions, setQuestions] = useVisitQuestions(token);
  const [failedVideo, setFailedVideo] = useState<string | null>(null);
  const t = T[prefs.lang];
  const flash = useVisualAlert(data ? `${data.status}:${data.assigned?.id ?? ""}:${data.arrival?.updated_at ?? ""}` : undefined, prefs.alerts && !prefs.textOnly && !prefs.reducedMotion);

  const [demo, setDemo] = useState(false);
  useEffect(() => { api.config().then(c => setDemo(c.demo)).catch(() => {}); }, []);
  const root = `phone requester-phone${data ? " is-reviewing" : ""}`;
  if (error && !data) return <main id="main" className={root} lang={prefs.lang} dir={prefs.lang === "ar" ? "rtl" : "ltr"}><div className="card"><h1>{t.invalid}</h1><button className="btn" onClick={refresh}>{t.retry}</button></div></main>;
  if (!data) return <main id="main" className={root} lang={prefs.lang} aria-busy="true"><p role="status">{t.loading}</p></main>;

  const a = data.appointment;
  const at = stepIndex(data.status);
  const who = data.assigned;
  const confirmed = data.status === "confirmed" || data.status === "completed";
  const statusText = data.status === "reviewing" ? t.reviewing : data.status === "replanning" ? t.replacing : data.status === "escalated" ? t.escalated : t.steps[at];
  // Never show a confirmation naming an interpreter who has since cancelled.
  const conf = confirmed && data.confirmation ? (prefs.lang === "ar" ? data.confirmation.ar ?? data.confirmation.en : data.confirmation.en) : null;
  const summary = data.summary ? (prefs.lang === "ar" ? data.summary.ar ?? data.summary.en : data.summary.en) : null;
  const message = data.message.replace(/\[([A-Z_]+)\]/g, () => prefs.lang === "ar" ? "(تم حجب بيانات خاصة)" : "(private detail hidden)");
  const arrival = data.status === "confirmed" ? data.arrival : null;
  const asked = (data.timeline ?? []).filter(e => e.kind === "offered").length;
  const ar = prefs.lang === "ar";
  const minutes = arrival ? Math.ceil((arrival.eta - data.now) / 60) : 0;
  let arrivalText = "";
  if (who && data.status === "confirmed" && !error) {
    if (!arrival) arrivalText = t.noEta;
    else if (arrival.arrived) arrivalText = t.arrived;
    else arrivalText = minutes > 0 ? t.eta(minutes) : t.overdue;
  }

  return (
    <MotionRoot>
      <Sparkles />
      <main id="main" className={root} dir={prefs.lang === "ar" ? "rtl" : "ltr"} lang={prefs.lang}>
        <AnimatePresence>
          {flash > 0 && prefs.alerts && !prefs.textOnly && !prefs.reducedMotion && (
            <m.div key={flash} className="flash" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: [0, 0.55, 0, 0.55, 0] }} transition={{ duration: 1.3, times: [0, 0.2, 0.45, 0.7, 1] }} />
          )}
        </AnimatePresence>

        <header className="requester-top glass"><Link className="brand" href="/book" aria-label={t.home}><span className="brand-name" translate="no">Ishara</span><span lang="ar">إشارة</span></Link><div className="requester-actions"><RequestHistory /><SiteMenu /></div></header>
        {!historySaved && <p className="small error" role="alert">{prefs.lang === "ar" ? "تعذر حفظ الرابط في هذا المتصفح. احتفظ برابط هذه الصفحة للرجوع إلى طلبك." : "This browser could not save your link. Keep this page’s private link to return to your request."}</p>}
        {prefs.textOnly && <p className="small">{t.textHelp}</p>}
        {error && <p className="error" role="alert">{t.offline}</p>}

        {data.status === "reviewing" && <div className="review-layout">
          <section className="card requester-review"><ReviewAppointment key={data.id} snap={data} onDone={refresh} primary /></section>
          <aside className="review-aside">
            <section className="review-message-card" aria-labelledby="review-message-title">
              <h2 id="review-message-title"><MessageSquareQuote size={16} aria-hidden />{prefs.lang === "ar" ? "رسالتك الأصلية" : "Your original message"}</h2>
              <p className="review-message" dir="auto">{message}</p>
            </section>
            <section className="review-next" aria-labelledby="review-next-title">
              <h2 id="review-next-title">{prefs.lang === "ar" ? "بعد التأكيد" : "After you confirm"}</h2>
              <ol>
                {(prefs.lang === "ar" ? [["البحث", "نعرض الطلب على أقرب المترجمين المعتمدين."], ["التأكيد", "تتابع الحالة مباشرة على هذه الصفحة."], ["الاحتياط", "إذا اعتذر المترجم، نجد بديلاً تلقائياً."]] : [["Search", "Offered to the closest certified interpreters."], ["Confirm", "Follow the status live on this page."], ["Backup", "If anyone cancels, a replacement is found."]]).map(([title, body], i) => <li key={title}><span className="review-step num" aria-hidden>{i + 1}</span><div><strong>{title}</strong><p>{body}</p></div></li>)}
              </ol>
            </section>
            <DeleteRequest token={token} ar={prefs.lang === "ar"} />
          </aside>
        </div>}

        {data.status !== "reviewing" && <div className="status-layout"><div className="status-col">
        <StatusCard key={data.status} status={data.status} kicker={t.your} title={statusText} arrival={arrivalText} place={a.entity} area={areaName(a.area, prefs.lang)} when={dayTime(a.starts_at, prefs.lang)} stages={t.stages} progressLabel={t.progress} />
        {(a.attendee || (data.series?.length ?? 0) > 1) && <VisitFacts data={data} ar={prefs.lang === "ar"} lang={prefs.lang} />}

        {data.status === "escalated" && (
          <section className="card" aria-labelledby="remote-title">
            <h2>{t.coordinator}</h2>
            <p role="status">{data.escalation?.status === "acknowledged" ? t.acknowledged : t.queued}</p>
            {data.escalation?.note && <p className="coordinator-note" dir="auto">{data.escalation.note}</p>}
            <h2 id="remote-title">{t.remote}</h2>
            {data.remote_interpreter_url ? <>
              <p className="small">{t.remoteHelp}</p>
              <a className="btn primary big" href={data.remote_interpreter_url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" aria-label={`${t.remoteOpen} (${t.newTab})`}><Video size={20} aria-hidden />{t.remoteOpen}</a>
              <a href="https://www.cda.gov.ae/en/sanad-relay-center" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t.remoteAbout}<span className="sr-only"> ({t.newTab})</span></a>
            </> : <p>{t.remoteUnavailable}</p>}
          </section>
        )}


        {data.status !== "parsing" && <section className="card">
          <p className="muted small">{t.interpreter}</p>
          {who && confirmed ? (
            <div className="who">
              <span className="avatar xl" aria-hidden>{initials(who.name)}</span>
              <div>
                <h2>{t.lookFor} {who.name}</h2>
                <p className="muted num">{t.arrives} {time(a.starts_at - 900, prefs.lang)}</p>
                {arrival && <p className="small num">{t.reported} {time(arrival.updated_at, prefs.lang)}</p>}
              </div>
            </div>
          ) : data.status === "escalated" ? <p>{t.noLocal}</p> : (
            <div className="searching">
              <div className="radar" aria-hidden><span /><span /><span /><i>{asked || "…"}</i></div>
              <div><h2>{asked ? (prefs.lang === "ar" ? `عرضنا الطلب على ${asked} من المترجمين القريبين` : `Asked ${asked} nearby interpreter${asked === 1 ? "" : "s"}`) : (prefs.lang === "ar" ? "نبحث عن مترجمين قريبين" : "Looking for nearby interpreters")}</h2><p className="muted">{t.pending}</p></div>
            </div>
          )}
        </section>}

        {data.status === "confirmed" && (
          <section className="card" aria-labelledby="signed-title">
            <h2 id="signed-title">{t.sign}</h2>
            {data.confirmation_video_url && failedVideo !== data.confirmation_video_url ? <>
              {!prefs.textOnly && <video key={data.confirmation_video_url} className="sign-video" src={data.confirmation_video_url} controls playsInline preload="none" aria-label={t.sign} aria-describedby="sign-transcript sign-note" onError={() => setFailedVideo(data.confirmation_video_url)} />}
              <p id="sign-transcript">{t.signTranscript}</p>
              <p id="sign-note" className="small muted">{t.signNote}</p>
            </> : <p className="small">{data.confirmation_video_url ? t.signFailed : t.signMissing}</p>}
          </section>
        )}

        {!["reviewing", "parsing", "completed"].includes(data.status) && <VisitPrep snap={data} questions={questions} onQuestions={setQuestions} />}


        <section className="card" aria-label={t.messages}>
          <p className="muted small">{t.messages}</p>
          <div className="bubble them" dir="auto">{message}</div>
          {conf && <div className="bubble us" lang={prefs.lang === "ar" && data.confirmation?.ar ? "ar" : "en"} dir="auto">{conf}</div>}
          {summary && <div className="bubble us" lang={prefs.lang === "ar" && data.summary?.ar ? "ar" : "en"} dir="auto"><strong>{t.summary}</strong><br />{summary}</div>}
        </section>
        </div>
        <aside className="status-side">
          {demo && ["dispatching", "replanning", "confirmed"].includes(data.status) && <section className="demo-guide" aria-labelledby="demo-title">
            <span className="demo-badge">{ar ? "وضع العرض" : "Demo"}</span>
            <h2 id="demo-title">{data.status === "confirmed" ? (ar ? "مثّل دور المترجم في الزيارة" : "Play the interpreter on the day") : (ar ? "مثّل دور المترجم" : "Play the interpreter")}</h2>
            <p>{data.status === "confirmed" ? (ar ? "يشارك المترجم وقت وصوله ويُكمل الزيارة من هاتفه." : "The interpreter shares an arrival time and completes the visit from their phone.") : (ar ? "في الاستخدام الحقيقي يصل العرض إلى هاتف المترجم ويقبله بنفسه. لا أحد في إشارة يوافق عليه." : "In real use the offer reaches each interpreter’s phone and they accept it there. Nobody at Ishara approves it.")}</p>
            <DemoPhones token={token} status={data.status} ar={ar} newTab={t.newTab} />
          </section>}
          {data.timeline && <section className="card">
            <AgentTimeline items={data.timeline} status={data.status} waitingForCoordinator={data.status === "escalated" && data.escalation?.status !== "acknowledged"} />
          </section>}
          <DeleteRequest token={token} ar={ar} />
        </aside>
        </div>}

        {data.status !== "reviewing" && data.status !== "parsing" && <div className="action-bar"><button className="btn big" onClick={() => setBridge(true)}><MessagesSquare size={20} aria-hidden />{t.talk}</button><button className="btn primary big" onClick={() => setStaff(true)}><IdCard size={20} aria-hidden />{t.staff}</button></div>}
        {bridge && <TextBridge questions={questions} onClose={() => setBridge(false)} />}
        {staff && <StaffCard name={who && confirmed ? who.name : null} arrival={arrival} label={t.staff} closeLabel={t.close} onClose={() => setStaff(false)} />}
      </main>
    </MotionRoot>
  );
}

// The resident's right to erase: one confirmed tap removes the request from the server and this browser.
function DeleteRequest({ token, ar }: { token: string; ar: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    if (!confirm(ar ? "سيُلغى الحجز وتُحذف رسالتك واسمك وسجل الطلب نهائياً. هل تريد المتابعة؟" : "This cancels the booking and permanently deletes your message, name and history. Continue?")) return;
    setBusy(true); setError(null);
    try { await api.deleteRequest(token); forgetRequest(token); location.assign("/"); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <section className="delete-request" aria-labelledby="delete-title">
    <h2 id="delete-title">{ar ? "بياناتك" : "Your data"}</h2>
    <p className="small muted">{ar ? "يُحذف هذا الطلب تلقائياً بعد 30 يوماً من الزيارة." : "This request is deleted automatically 30 days after the visit."} <Link href="/privacy">{ar ? "الخصوصية" : "Privacy"}</Link></p>
    <button type="button" className="btn danger small" onClick={remove} disabled={busy}><Trash2 size={16} aria-hidden />{busy ? (ar ? "جارٍ الحذف…" : "Deleting…") : (ar ? "احذف طلبي" : "Delete my request")}</button>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

// A card the resident turns toward reception. Always bilingual, very large type.
function StaffCard({ name, arrival, label, closeLabel, onClose }: { name: string | null; arrival: Snapshot["arrival"]; label: string; closeLabel: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const estimateEn = arrival?.arrived ? "They have reported that they have arrived." : arrival ? `Their latest estimated arrival is ${time(arrival.eta, "en")}.` : "They have not shared an arrival estimate yet.";
  const estimateAr = arrival?.arrived ? "أبلغ عن وصوله." : arrival ? `آخر وقت وصول متوقع هو ${time(arrival.eta, "ar")}.` : "لم يشارك تقديراً لوقت الوصول بعد.";
  const en = name
    ? `I am Deaf and use sign language. My interpreter, ${name}, is booked for this appointment. ${estimateEn} Please wait for them before we start. You can also write to me.`
    : "I am Deaf and use sign language. My interpreter is being arranged. Please write to me until they arrive.";
  const ar = name
    ? `أنا أصم وأستخدم لغة الإشارة. مترجمي ${name} محجوز لهذا الموعد. ${estimateAr} يرجى انتظاره قبل البدء. يمكنك أيضاً الكتابة لي.`
    : "أنا أصم وأستخدم لغة الإشارة. يجري ترتيب مترجم لي. يرجى الكتابة لي حتى يصل.";
  return (
    <dialog ref={dialog} className="staff" aria-label={label} onClose={onClose}>
      <button autoFocus className="icon-btn staff-close" aria-label={closeLabel} onClick={() => dialog.current?.close()}><X size={26} aria-hidden /></button>
      <p lang="en" dir="ltr">{en}</p>
      <p lang="ar" dir="rtl">{ar}</p>
    </dialog>
  );
}

// Demo only: open the phone of each interpreter who has this offer, as a separate tab, to play them.
function DemoPhones({ token, status, ar, newTab }: { token: string; status: string; ar: boolean; newTab: string }) {
  const [phones, setPhones] = useState<{ name: string; token: string; status: string }[]>([]);
  useEffect(() => { api.demoInterpreters(token).then(list => setPhones(Array.isArray(list) ? list : [])).catch(() => setPhones([])); }, [token, status]);
  const live = phones.filter(p => ["pending", "accepted", "standby"].includes(p.status));
  if (!live.length) return <p className="small muted">{ar ? "تظهر هواتف المترجمين هنا بعد إرسال العروض." : "Interpreter phones appear here once offers go out."}</p>;
  return <ul className="demo-phones" role="list">{live.map(p => <li key={p.token}>
    <a className="btn small" href={`/i/${p.token}`} target="_blank" rel="noopener">{ar ? `افتح هاتف ${p.name}` : `Open ${p.name}'s phone`}<span className="sr-only"> ({newTab})</span></a>
    <span className="small muted">{p.status === "accepted" ? (ar ? "مؤكد" : "Confirmed") : p.status === "standby" ? (ar ? "احتياطي" : "Backup") : (ar ? "عرض بانتظار الرد" : "Offer waiting")}</span>
  </li>)}</ul>;
}

const RELATION: Record<string, [string, string]> = { child: ["your child", "ابنك أو ابنتك"], parent: ["your parent", "أحد والديك"], spouse: ["your husband or wife", "زوجك أو زوجتك"], relative: ["your relative", "قريبك"], friend: ["your friend", "صديقك"], other: ["someone you support", "شخص تدعمه"] };

// Booked for someone else, and the other visits of a repeating booking.
function VisitFacts({ data, ar, lang }: { data: Snapshot; ar: boolean; lang: string }) {
  const a = data.appointment, series = data.series ?? [];
  const day = (e: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-GB", { timeZone: "Asia/Dubai", weekday: "short", day: "numeric", month: "short" }).format(e * 1000);
  return <section className="card visit-facts">
    {a.attendee && <p><strong>{ar ? `المترجم يقابل ${a.attendee}` : `The interpreter meets ${a.attendee}`}</strong>{a.relation && RELATION[a.relation] ? ` · ${ar ? RELATION[a.relation][1] : RELATION[a.relation][0]}` : ""}{a.with_booker ? (ar ? " · وأنت حاضر أيضاً" : " · you'll be there too") : ""}</p>}
    {series.length > 1 && <><h2>{ar ? `زيارة ${a.series_index} من ${a.series_total}` : `Visit ${a.series_index} of ${a.series_total}`}</h2>
      <ol className="visit-series">{series.map((v, i) => <li key={v.token} className={v.token === data.token ? "on" : undefined}>
        {v.token === data.token ? <span>{day(v.starts_at)}</span> : <Link href={`/r/${v.token}`}>{day(v.starts_at)}</Link>}
        <small className="muted">{i + 1}</small>
      </li>)}</ol></>}
  </section>;
}
