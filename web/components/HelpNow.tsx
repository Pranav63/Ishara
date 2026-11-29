"use client";

import { AnimatePresence, m } from "motion/react";
import { ArrowRight, Building2, Check, ExternalLink, FileText, Hand, Info, Landmark, LocateFixed, MessagesSquare, MoreHorizontal, Package, ShieldCheck, Stethoscope, Video } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "@/components/Preferences";
import { api } from "@/lib/api";
import { areaName } from "@/lib/locale";
import { rememberRequest } from "@/lib/request-history";
import type { Snapshot } from "@/lib/types";

// Why the resident is there. The English phrase is what the agent reads; it names the visit type.
const REASONS: [string, string, string, typeof Package][] = [
  ["Parcel pickup", "Parcel pickup", "استلام طرد", Package], ["Collect documents at the typing centre", "Documents", "مستندات", FileText],
  ["Bank visit", "Bank", "بنك", Landmark], ["Clinic walk-in", "Clinic", "عيادة", Stethoscope],
  ["Government office visit", "Government", "جهة حكومية", Building2], ["Police station visit", "Police", "شرطة", ShieldCheck], ["Visit", "Other", "أخرى", MoreHorizontal],
];

function nearest(places: Record<string, [number, number]>, lat: number, lon: number) {
  return Object.entries(places).sort(([, a], [, b]) => Math.hypot(a[0] - lat, a[1] - lon) - Math.hypot(b[0] - lat, b[1] - lon))[0]?.[0] ?? "";
}

// No appointment, already there: talk now, a video interpreter, or someone in person soon.
export function HelpNow({ online, remoteUrl, onTalk, onCreated, head }: { online: boolean; remoteUrl: string | null; onTalk: () => void; onCreated: (s: Snapshot) => void; head?: React.ReactNode }) {
  const { t, lang } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState<"video" | "person" | null>(null);
  const person = open === "person";
  const [located, setLocated] = useState(false);
  const [places, setPlaces] = useState<Record<string, [number, number]>>({});
  const [reason, setReason] = useState(REASONS[0][0]);
  const [venue, setVenue] = useState("");
  const [area, setArea] = useState("");
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (person && !Object.keys(places).length) api.places().then(setPlaces).catch(() => setError(t("Areas could not load. Please try again.", "تعذر تحميل المناطق. حاول مجدداً."))); }, [person]); // eslint-disable-line react-hooks/exhaustive-deps

  function locate() {
    if (!navigator.geolocation) { setError(t("Location is not available on this device. Choose your area.", "الموقع غير متاح على هذا الجهاز. اختر منطقتك.")); return; }
    setLocating(true); setError("");
    // The position is used here only to pick the nearest area; it is not sent or stored.
    navigator.geolocation.getCurrentPosition(p => { setArea(nearest(places, p.coords.latitude, p.coords.longitude)); setLocated(true); setLocating(false); },
      () => { setLocating(false); setError(t("Location was not shared. Choose your area.", "لم تتم مشاركة الموقع. اختر منطقتك.")); }, { timeout: 10000, maximumAge: 300000 });
  }
  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!area) { setError(t("Choose the area you are in.", "اختر المنطقة التي أنت فيها.")); return; }
    setBusy(true); setError("");
    const place = venue.trim() ? ` at ${venue.trim().replace(/[\r\n]+/g, " ").slice(0, 80)}` : "";
    try {
      const created = await api.create(`Walk-in, no appointment: ${reason}${place}, in ${area}, now. Need a sign language interpreter as soon as possible.`, "");
      rememberRequest(created.token);
      onCreated(created);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const options = [
    { key: "talk", Icon: MessagesSquare, title: t("Talk now", "تحدّث الآن"), body: t("Staff speech as large captions. Type or tap your replies.", "كلام الموظفين نصاً كبيراً. اكتب ردودك أو اخترها."), when: t("Instant", "فوراً") },
    { key: "video", Icon: Video, title: t("Video interpreter", "مترجم عبر الفيديو"), body: t("A remote sign language interpreter, through Sanad.", "مترجم لغة إشارة عن بُعد، عبر خدمة سند."), when: t("Minutes", "دقائق") },
    { key: "person", Icon: Hand, title: t("Interpreter here", "مترجم إلى مكانك"), body: t("Someone comes to you. Usually 20 to 30 minutes.", "يأتي إليك مترجم. عادة خلال 20 إلى 30 دقيقة."), when: t("Soon", "قريباً") },
  ].filter(o => o.key !== "video" || remoteUrl);
  const reasonLabel = REASONS.find(r => r[0] === reason)!;
  const reveal = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: "auto" }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.3, ease: [0.32, 0.72, 0, 1] as const } };
  return <div className="help-now">
    {head}
    <div className="help-options">{options.map(({ key, Icon, title, body, when }, i) =>
      <m.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 320, damping: 26 }}>
        <button type="button" className={`help-option${open === key ? " on" : ""}`} aria-expanded={key === "talk" ? undefined : open === key} onClick={() => key === "talk" ? onTalk() : setOpen(v => v === key ? null : key as "video" | "person")}>
          <span className="help-icon" aria-hidden><Icon size={20} /></span><span className="help-text"><strong>{title}</strong><span>{body}</span></span><span className="help-when">{when}</span>
        </button>
      </m.div>)}</div>
    <AnimatePresence initial={false} mode="wait">
      {open === "video" && remoteUrl && <m.div key="video" className="help-panel" {...reveal}>
        <div className="help-note" role="note"><Info size={18} aria-hidden /><p><strong>{t("Sanad is a separate service, not part of Ishara.", "سند خدمة مستقلة وليست جزءاً من إشارة.")}</strong> {t("Video interpreting is provided by Sanad from Dubai's Community Development Authority. It opens on their website, and Ishara does not see or record the call.", "تقدم خدمة سند من هيئة تنمية المجتمع في دبي الترجمة عبر الفيديو. تُفتح على موقعهم، ولا ترى إشارة المكالمة ولا تسجلها.")}</p></div>
        <a className="btn primary help-go" href={remoteUrl} target="_blank" rel="noopener noreferrer">{t("Open Sanad", "افتح سند")}<ExternalLink size={16} aria-hidden /><span className="sr-only">{t("(opens a new tab)", "(يفتح في علامة تبويب جديدة)")}</span></a>
      </m.div>}
      {person && <m.form key="person" className="help-panel help-person" onSubmit={request} {...reveal}>
        <fieldset className="help-step"><legend><span className="help-step-n" aria-hidden>1</span>{t("Why are you there?", "لماذا أنت هناك؟")}</legend>
          <div className="help-reasons">{REASONS.map(([value, en, ar, Icon]) => <label key={value} className="help-reason"><input type="radio" name="help-reason" checked={reason === value} onChange={() => setReason(value)} /><Icon size={20} aria-hidden /><span>{t(en, ar)}</span></label>)}</div>
        </fieldset>
        <fieldset className="help-step"><legend><span className="help-step-n" aria-hidden>2</span>{t("Where are you?", "أين أنت؟")}</legend>
          <div className="help-where">
            <button type="button" className={`help-locate${located && area ? " found" : ""}`} onClick={locate} disabled={locating || !Object.keys(places).length}>
              <span className="help-locate-icon" aria-hidden>{located && area ? <Check size={18} strokeWidth={3} /> : <LocateFixed size={18} />}</span>
              <span><strong>{locating ? t("Finding…", "جارٍ التحديد…") : located && area ? areaName(area, lang) : t("Use my location", "استخدم موقعي")}</strong><small>{located && area ? t("Nearest area. Change it below if it's wrong.", "أقرب منطقة. غيّرها أدناه إذا كانت خطأ.") : t("Only picks the nearest area. Stays on this device.", "يختار أقرب منطقة فقط. يبقى على هذا الجهاز.")}</small></span>
            </button>
            <div className="help-fields">
              <div className="join-field"><label htmlFor={`${id}-area`}>{t("Area", "المنطقة")}</label><select id={`${id}-area`} value={area} onChange={e => { setArea(e.target.value); setLocated(false); }}><option value="">{t("Choose an area", "اختر منطقة")}</option>{Object.keys(places).map(a => <option key={a} value={a}>{areaName(a, lang)}</option>)}</select></div>
              <label className="join-field"><span>{t("Place name (optional)", "اسم المكان (اختياري)")}</span><input value={venue} onChange={e => setVenue(e.target.value)} maxLength={80} placeholder={t("DHL, Emirates NBD, Amer centre…", "DHL، بنك الإمارات دبي الوطني، مركز آمر…")} /></label>
            </div>
          </div>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="help-send">
          <p className="help-summary">{t(reasonLabel[1], reasonLabel[2])}{venue.trim() && ` · ${venue.trim()}`}{area && ` · ${areaName(area, lang)}`} · <strong>{t("now", "الآن")}</strong></p>
          <button className="btn primary" disabled={!online || busy}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Find an interpreter now", "ابحث عن مترجم الآن")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></button>
          <p className="small muted">{t("You check the details before anyone is contacted.", "تراجع التفاصيل قبل التواصل مع أي أحد.")}</p>
        </div>
      </m.form>}
    </AnimatePresence>
  </div>;
}
