"use client";

import { CalendarClock, Check, Hand, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AgentCompanion } from "@/components/AgentCompanion";
import { useLanguage } from "@/components/Preferences";
import { api } from "@/lib/api";
import { areaName } from "@/lib/locale";
import { dubaiEpoch, dubaiInputValue } from "@/lib/review";
import type { Snapshot } from "@/lib/types";

export function ReviewAppointment({ snap, onDone, primary = false }: { snap: Snapshot; onDone: () => void | Promise<void>; primary?: boolean }) {
  const { t, lang } = useLanguage();
  const id = useId();
  const Heading = primary ? "h1" : "h2";
  const [places, setPlaces] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [entity, setEntity] = useState(snap.appointment.entity);
  const [area, setArea] = useState(snap.appointment.area);
  const [starts, setStarts] = useState(dubaiInputValue(snap.appointment.starts_at));
  const [duration, setDuration] = useState(snap.appointment.duration_min);
  const [domain, setDomain] = useState(snap.appointment.domain);
  const [language, setLanguage] = useState(snap.appointment.language);
  const [name, setName] = useState(snap.requester_name ?? "");
  const assumed = snap.appointment.assumed;
  const guess = (...keys: string[]) => keys.some(k => assumed.includes(k)) ? <span className="inferred">{t("Check", "تحقق")}</span> : null;
  useEffect(() => { api.places().then((p) => setPlaces(Object.keys(p))).catch(() => setError(t("Could not load supported areas. Try reloading.", "تعذر تحميل المناطق المتاحة. أعد تحميل الصفحة."))); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(null);
    try {
      await api.approve(snap.token, { entity, area, starts_at: dubaiEpoch(starts), duration_min: duration, domain, language, requester_name: name });
      await onDone();
    } catch (e) { setError((e as Error).message); } finally { inFlight.current = false; setBusy(false); }
  }
  return <form className="appointment-review" onSubmit={submit} aria-labelledby={`${id}-heading`}>
    <div className="review-heading"><div><Heading id={`${id}-heading`}>{primary ? t("Review your appointment", "راجع موعدك") : t("Appointment details", "تفاصيل الموعد")}</Heading><p className="small muted">{primary ? t("Ishara filled this in from your message. Fix anything that looks wrong.", "ملأت إشارة هذه التفاصيل من رسالتك. صحّح أي شيء غير دقيق.") : t("Waiting for the resident to confirm. Dubai time (UTC+4).", "بانتظار تأكيد طالب الخدمة. بتوقيت دبي (UTC+4).")}</p></div>{primary && <AgentCompanion status="reviewing" />}</div>
    {snap.appointment.assumed.length > 0 && <p className="review-note">{t("Fields marked Check were guessed.", "الحقول المعلّمة بـ«تحقق» تم استنتاجها.")}</p>}
    <fieldset className="review-group"><legend><MapPin size={16} aria-hidden />{t("Where", "المكان")}</legend>
      <div className="review-pair"><label htmlFor={`${id}-venue`}><span>{t("Appointment location", "مكان الموعد")}{guess("venue")}</span><input id={`${id}-venue`} value={entity} onChange={(e) => setEntity(e.target.value)} required minLength={2} maxLength={120} /></label>
      <label htmlFor={`${id}-area`}><span>{t("Area", "المنطقة")}{guess("location")}</span><select id={`${id}-area`} value={area} onChange={(e) => setArea(e.target.value)} required><option value="" disabled>{t("Choose an area", "اختر المنطقة")}</option>{places.map((p) => <option key={p} value={p}>{areaName(p, lang)}</option>)}</select></label></div>
    </fieldset>
    <fieldset className="review-group"><legend><CalendarClock size={16} aria-hidden />{t("When", "الموعد")}</legend>
      <div className="review-pair"><label htmlFor={`${id}-when`}><span>{t("Date & time · UAE time", "التاريخ والوقت · بتوقيت الإمارات")}{guess("date", "time")}</span><input dir="ltr" id={`${id}-when`} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} required /></label>
      <label htmlFor={`${id}-duration`}>{t("Duration (minutes)", "المدة (دقيقة)")}<input id={`${id}-duration`} type="number" min={5} max={480} required value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></label></div>
    </fieldset>
    <fieldset className="review-group"><legend><Hand size={16} aria-hidden />{t("Interpreter", "المترجم")}</legend>
      <div className="review-pair"><label htmlFor={`${id}-type`}>{t("Visit type", "نوع الزيارة")}<select id={`${id}-type`} value={domain} onChange={(e) => setDomain(e.target.value)}>{[["medical", "Medical", "طبي"], ["legal", "Legal", "قانوني"], ["government", "Government", "حكومي"], ["education", "Education", "تعليمي"], ["other", "Other", "أخرى"]].map(([v, en, ar]) => <option key={v} value={v}>{t(en, ar)}</option>)}</select></label>
      <label htmlFor={`${id}-language`}>{t("Sign language", "لغة الإشارة")}<select id={`${id}-language`} value={language} onChange={(e) => setLanguage(e.target.value)}>{[["UAE Sign Language", "Emirati Sign Language", "لغة الإشارة الإماراتية"], ["ASL", "American Sign Language (ASL)", "لغة الإشارة الأمريكية (ASL)"], ["International Sign", "International Sign", "الإشارة الدولية"]].map(([v, en, ar]) => <option key={v} value={v}>{t(en, ar)}</option>)}</select></label></div>
    </fieldset>
    <fieldset className="review-group"><legend><UserRound size={16} aria-hidden />{primary ? t("You", "أنت") : t("Resident", "طالب الخدمة")}</legend>
      <label htmlFor={`${id}-name`}><span>{primary ? t("Your name", "اسمك") : t("Resident name", "اسم طالب الخدمة")} <small className="optional-hint">{t("optional", "اختياري")}</small></span><input id={`${id}-name`} name="name" autoComplete={primary ? "given-name" : "off"} dir="auto" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={primary ? t("So the interpreter can find you", "ليتعرّف عليك المترجم") : undefined} /></label>
    </fieldset>
    {/* Sticky, so Confirm stays in view however long the form gets. */}
    <div className="review-actions">
      <p className="privacy"><ShieldCheck size={16} aria-hidden />{t("Your confirmation starts the interpreter search.", "تبدأ عملية البحث عن مترجم بعد تأكيدك.")}</p>
      <button type="submit" className="btn primary big" disabled={busy || places.length === 0}><Check size={18} aria-hidden />{busy ? t("Confirming…", "جارٍ التأكيد…") : t("Confirm request", "تأكيد الطلب")}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </form>;
}
