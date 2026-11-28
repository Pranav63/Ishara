"use client";

import { Ambulance, Flame, LocateFixed, MessageSquareText, Siren, Smartphone, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/components/Preferences";
import { Modal } from "@/components/ui";

// Official UAE channels only (u.ae, "Handling emergencies", checked 28 Nov 2026). Ishara does not send help itself.
const SOURCE = "https://u.ae/en/information-and-services/justice-safety-and-the-law/safety/handling-emergencies";

export function EmergencyButton({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false);
  const [where, setWhere] = useState("");
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    // Used only to write the text message on this device.
    navigator.geolocation.getCurrentPosition(p => { setWhere(`https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`); setLocating(false); }, () => setLocating(false), { timeout: 10000 });
  };
  const sms = `Medical emergency. I am Deaf and cannot call. What happened: ___. Location: ${where || "___"}. Contact me by text on this number.`;
  const calls = [
    { n: "999", Icon: Siren, label: t("Police", "الشرطة") },
    { n: "998", Icon: Ambulance, label: t("Ambulance", "الإسعاف") },
    { n: "997", Icon: Flame, label: t("Fire (Civil Defence)", "الدفاع المدني") },
  ];
  return <>
    <button type="button" className={`emergency-btn${compact ? " compact" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("Emergency", "طوارئ")}><TriangleAlert size={16} aria-hidden /><span className={compact ? "btn-label" : undefined}>{t("Emergency", "طوارئ")}</span></button>
    <Modal open={open} onClose={() => { setOpen(false); setShow(false); }} title={t("Emergency", "طوارئ")} closeLabel={t("Close emergency options", "إغلاق خيارات الطوارئ")}>
      {show ? <div className="emergency-show" lang="en">
        <p>I am Deaf.<br />Please call <strong>999</strong> (police) or <strong>998</strong> (ambulance) for me.</p>
        <p lang="ar" dir="rtl">أنا أصم.<br />من فضلك اتصل بـ <strong>999</strong> (الشرطة) أو <strong>998</strong> (الإسعاف) نيابة عني.</p>
        <button type="button" className="btn" onClick={() => setShow(false)}>{t("Back", "رجوع")}</button>
      </div> : <div className="emergency">
        <p className="emergency-note" role="note">{t("Ishara cannot send emergency help. Contact emergency services directly.", "لا تستطيع إشارة إرسال مساعدة طارئة. تواصل مع خدمات الطوارئ مباشرة.")}</p>
        <div className="emergency-calls">{calls.map(({ n, Icon, label }) => <a key={n} className="emergency-call" href={`tel:${n}`}><Icon size={22} aria-hidden /><strong className="num">{n}</strong><span>{label}</span></a>)}</div>
        <h3>{t("Can't speak on the phone?", "لا تستطيع التحدث على الهاتف؟")}</h3>
        <button type="button" className="emergency-row" onClick={() => setShow(true)}><Smartphone size={20} aria-hidden /><span><strong>{t("Show this to someone nearby", "اعرض هذا على شخص قريب")}</strong><small>{t("A large message asking them to call 999 or 998 for you, in English and Arabic.", "رسالة كبيرة تطلب منه الاتصال بـ 999 أو 998 نيابة عنك، بالعربية والإنجليزية.")}</small></span></button>
        <div className="emergency-row"><MessageSquareText size={20} aria-hidden /><span><strong>{t("Abu Dhabi: text 5999 for a medical emergency", "أبوظبي: أرسل رسالة إلى 5999 لحالة طبية طارئة")}</strong><small>{t("For people of determination. Say what happened, where, and a number to contact.", "لأصحاب الهمم. اذكر ما حدث والمكان ورقماً للتواصل.")}</small>
          <span className="emergency-actions"><a className="btn small primary" href={`sms:5999?body=${encodeURIComponent(sms)}`}>{t("Write the text", "اكتب الرسالة")}</a><button type="button" className="btn small" onClick={locate} disabled={locating}><LocateFixed size={14} aria-hidden />{where ? t("Location added", "أُضيف الموقع") : locating ? t("Finding…", "جارٍ التحديد…") : t("Add my location", "أضف موقعي")}</button></span></span></div>
        <div className="emergency-row"><Ambulance size={20} aria-hidden /><span><strong>{t("Dubai: the DCAS SOS app", "دبي: تطبيق DCAS SOS")}</strong><small>{t("Dubai Ambulance's app, with services for people with hearing disabilities.", "تطبيق إسعاف دبي، ويقدم خدمات لذوي الإعاقة السمعية.")}</small></span></div>
        <p className="small muted">{t("From the UAE government portal, checked 28 Nov 2026.", "من البوابة الرسمية لحكومة الإمارات، تم التحقق في 28 نوفمبر 2026.")} <a href={SOURCE} target="_blank" rel="noopener noreferrer">u.ae</a></p>
      </div>}
    </Modal>
  </>;
}
