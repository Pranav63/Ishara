"use client";

import { Ambulance, ArrowLeft, Check, ChevronRight, Flame, Info, LocateFixed, MessageSquareText, Phone, Siren, Smartphone, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/components/Preferences";
import { Modal } from "@/components/ui";

// Official UAE channels only (u.ae, "Handling emergencies", checked 28 Nov 2026). Ishara does not send help itself.
const SOURCE = "https://u.ae/en/information-and-services/justice-safety-and-the-law/safety/handling-emergencies";
// Dubai Ambulance's own app (it was called DCAS SOS), as listed by Dubai Corporation for Ambulance Services. Checked 29 Nov 2026.
const APP_STORE = "https://apps.apple.com/ae/app/id1165959800";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.dcas.app";

export function EmergencyButton({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useLanguage();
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
    { n: "997", Icon: Flame, label: t("Fire", "الدفاع المدني") },
  ];
  return <>
    <button type="button" className={`emergency-btn${compact ? " compact" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("Emergency", "طوارئ")}><TriangleAlert size={16} aria-hidden /><span className={compact ? "btn-label" : undefined}>{t("Emergency", "طوارئ")}</span></button>
    <Modal wide open={open} onClose={() => { setOpen(false); setShow(false); }} title={t("Emergency", "طوارئ")} closeLabel={t("Close emergency options", "إغلاق خيارات الطوارئ")}>
      {show ? <div className="emergency-show" lang="en">
        <p>I am Deaf.<br />Please call <strong>999</strong> (police) or <strong>998</strong> (ambulance) for me.</p>
        <p lang="ar" dir="rtl">أنا أصم.<br />من فضلك اتصل بـ <strong>999</strong> (الشرطة) أو <strong>998</strong> (الإسعاف) نيابة عني.</p>
        <button type="button" className="btn" onClick={() => setShow(false)}><ArrowLeft size={16} aria-hidden className="flip-rtl" />{t("Back", "رجوع")}</button>
      </div> : <div className="emergency">
        <p className="emergency-note" role="note"><Info size={16} aria-hidden />{t("Ishara cannot send help. These go straight to UAE emergency services.", "لا تستطيع إشارة إرسال المساعدة. هذه الخيارات تصلك مباشرة بخدمات الطوارئ في الإمارات.")}</p>
        <div className="emergency-calls">{calls.map(({ n, Icon, label }) => <a key={n} className="emergency-call" href={`tel:${n}`}>
          <span className="emergency-call-icon" aria-hidden><Icon size={18} /></span>
          <strong className="num">{n}</strong><span>{label}</span>
          <span className="emergency-call-go" aria-hidden><Phone size={12} />{t("Call", "اتصال")}</span>
        </a>)}</div>
        <div className="emergency-more">
          <section aria-labelledby="em-speak">
            <h3 id="em-speak">{t("Can't speak on the phone?", "لا تستطيع التحدث على الهاتف؟")}</h3>
            <div className="emergency-list">
              <button type="button" className="emergency-row" onClick={() => setShow(true)}>
                <span className="emergency-row-icon" aria-hidden><Smartphone size={20} /></span>
                <span className="emergency-row-text"><strong>{t("Show this to someone nearby", "اعرض هذا على شخص قريب")}</strong><small>{t("A large message asking them to call 999 or 998 for you, in English and Arabic.", "رسالة كبيرة تطلب منه الاتصال بـ 999 أو 998 نيابة عنك، بالعربية والإنجليزية.")}</small></span>
                <ChevronRight size={18} aria-hidden className="emergency-chevron flip-rtl" />
              </button>
              <div className="emergency-row">
                <span className="emergency-row-icon" aria-hidden><MessageSquareText size={20} /></span>
                <span className="emergency-row-text"><strong>{t("Abu Dhabi: text 5999", "أبوظبي: أرسل رسالة إلى 5999")}</strong><small>{t("Medical emergencies, for people of determination. Say what happened, where, and a number to contact.", "للحالات الطبية الطارئة لأصحاب الهمم. اذكر ما حدث والمكان ورقماً للتواصل.")}</small>
                  <span className="emergency-actions"><a className="btn small primary" href={`sms:5999?body=${encodeURIComponent(sms)}`}><MessageSquareText size={14} aria-hidden />{t("Write the text", "اكتب الرسالة")}</a><button type="button" className={`btn small${where ? " done" : ""}`} onClick={locate} disabled={locating}>{where ? <Check size={14} aria-hidden /> : <LocateFixed size={14} aria-hidden />}{where ? t("Location added", "أُضيف الموقع") : locating ? t("Finding…", "جارٍ التحديد…") : t("Add my location", "أضف موقعي")}</button></span></span>
              </div>
            </div>
          </section>
          <section className="emergency-app" aria-labelledby="em-app">
            <span className="emergency-app-icon" aria-hidden><Ambulance size={26} /></span>
            <h3 id="em-app">{t("Dubai: the Dubai Ambulance app", "دبي: تطبيق إسعاف دبي")}</h3>
            <p>{t("Request an ambulance without calling. It sends your location and has services for people with hearing disabilities. Formerly DCAS SOS.", "اطلب الإسعاف دون اتصال. يرسل موقعك ويقدم خدمات لذوي الإعاقة السمعية. كان اسمه DCAS SOS.")}</p>
            <p className="emergency-app-tip">{t("Install it and sign up now, before you need it.", "ثبّته وسجّل الآن، قبل أن تحتاجه.")}</p>
            <span className="emergency-stores">
              <a href={APP_STORE} target="_blank" rel="noopener noreferrer"><img src="/badges/app-store.svg" alt={t("Download on the App Store (opens a new tab)", "حمّل من App Store (يفتح في علامة تبويب جديدة)")} width={132} height={44} /></a>
              <a href={PLAY_STORE} target="_blank" rel="noopener noreferrer"><img className="play" src={`/badges/google-play-${lang === "ar" ? "ar" : "en"}.png`} alt={t("Get it on Google Play (opens a new tab)", "احصل عليه من Google Play (يفتح في علامة تبويب جديدة)")} width={148} height={44} /></a>
            </span>
          </section>
        </div>
        <p className="emergency-source">{t("Numbers and services from the UAE government portal, checked 28 Nov 2026.", "الأرقام والخدمات من البوابة الرسمية لحكومة الإمارات، تم التحقق في 28 نوفمبر 2026.")} <a href={SOURCE} target="_blank" rel="noopener noreferrer">u.ae</a></p>
      </div>}
    </Modal>
  </>;
}
