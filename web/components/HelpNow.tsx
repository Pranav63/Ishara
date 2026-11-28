"use client";

import { AnimatePresence, m } from "motion/react";
import { ArrowRight, Hand, LocateFixed, MessagesSquare, Video } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "@/components/Preferences";
import { api } from "@/lib/api";
import { areaName } from "@/lib/locale";
import { rememberRequest } from "@/lib/request-history";
import type { Snapshot } from "@/lib/types";

// Why the resident is there. The English phrase is what the agent reads; it names the visit type.
const REASONS: [string, string, string][] = [
  ["Parcel pickup", "Parcel pickup", "استلام طرد"], ["Collect documents at the typing centre", "Collect documents", "استلام مستندات"],
  ["Bank visit", "Bank", "بنك"], ["Clinic walk-in", "Clinic walk-in", "عيادة دون موعد"],
  ["Government office visit", "Government office", "جهة حكومية"], ["Police station visit", "Police station", "مركز شرطة"], ["Visit", "Something else", "أمر آخر"],
];

function nearest(places: Record<string, [number, number]>, lat: number, lon: number) {
  return Object.entries(places).sort(([, a], [, b]) => Math.hypot(a[0] - lat, a[1] - lon) - Math.hypot(b[0] - lat, b[1] - lon))[0]?.[0] ?? "";
}

// No appointment, already there: talk now, a video interpreter, or someone in person soon.
export function HelpNow({ online, remoteUrl, onTalk, onCreated, head }: { online: boolean; remoteUrl: string | null; onTalk: () => void; onCreated: (s: Snapshot) => void; head?: React.ReactNode }) {
  const { t, lang } = useLanguage();
  const id = useId();
  const [person, setPerson] = useState(false);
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
    navigator.geolocation.getCurrentPosition(p => { setArea(nearest(places, p.coords.latitude, p.coords.longitude)); setLocating(false); },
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
    { key: "video", Icon: Video, title: t("Video interpreter", "مترجم عبر الفيديو"), body: t("A remote sign language interpreter on your phone.", "مترجم لغة إشارة عن بُعد على هاتفك."), when: t("Minutes", "دقائق") },
    { key: "person", Icon: Hand, title: t("Interpreter here", "مترجم إلى مكانك"), body: t("Someone comes to you. Usually 20 to 30 minutes.", "يأتي إليك مترجم. عادة خلال 20 إلى 30 دقيقة."), when: t("Soon", "قريباً") },
  ];
  return <div className="help-now">
    {head}
    <div className="help-options">{options.map(({ key, Icon, title, body, when }, i) => {
      const inner = <><span className="help-icon" aria-hidden><Icon size={20} /></span><span className="help-text"><strong>{title}</strong><span>{body}</span></span><span className="help-when">{when}</span></>;
      return <m.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 320, damping: 26 }}>
        {key === "video" ? (remoteUrl ? <a className="help-option" href={remoteUrl} target="_blank" rel="noopener noreferrer">{inner}</a> : null)
          : <button type="button" className={`help-option${key === "person" && person ? " on" : ""}`} aria-expanded={key === "person" ? person : undefined} onClick={() => key === "talk" ? onTalk() : setPerson(v => !v)}>{inner}</button>}
      </m.div>;
    })}</div>
    <AnimatePresence initial={false}>{person && <m.form key="person" className="help-person" onSubmit={request} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}>
      <fieldset className="join-field"><legend>{t("Why are you there?", "لماذا أنت هناك؟")}</legend>
        <div className="join-chips">{REASONS.map(([value, en, ar]) => <label key={value} className="join-chip"><input type="radio" name="help-reason" checked={reason === value} onChange={() => setReason(value)} />{t(en, ar)}</label>)}</div>
      </fieldset>
      <div className="help-row">
        <label className="join-field"><span>{t("Place name (optional)", "اسم المكان (اختياري)")}</span><input value={venue} onChange={e => setVenue(e.target.value)} maxLength={80} placeholder={t("DHL, Emirates NBD, Amer centre…", "DHL، بنك الإمارات دبي الوطني، مركز آمر…")} /></label>
        <div className="join-field"><label htmlFor={`${id}-area`}>{t("Area", "المنطقة")}</label><select id={`${id}-area`} value={area} onChange={e => setArea(e.target.value)}><option value="">{t("Choose an area", "اختر منطقة")}</option>{Object.keys(places).map(a => <option key={a} value={a}>{areaName(a, lang)}</option>)}</select></div>
        <button type="button" className="btn small help-locate" onClick={locate} disabled={locating || !Object.keys(places).length}><LocateFixed size={16} aria-hidden />{locating ? t("Finding…", "جارٍ التحديد…") : t("Use my location", "استخدم موقعي")}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={!online || busy}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Find an interpreter now", "ابحث عن مترجم الآن")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></button>
      <p className="small muted">{t("You check the details before anyone is contacted. Your location stays on this device.", "تراجع التفاصيل قبل التواصل مع أي أحد. يبقى موقعك على هذا الجهاز.")}</p>
    </m.form>}</AnimatePresence>
  </div>;
}
