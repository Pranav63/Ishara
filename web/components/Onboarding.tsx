"use client";

import { ArrowRight, BadgeCheck, Check, Clock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/Preferences";
import { api, type Account } from "@/lib/api";
import { areaName, languageName } from "@/lib/locale";

const LANGUAGES = ["UAE Sign Language", "ASL", "International Sign"];
const DOMAINS: [string, string, string][] = [["medical", "Medical", "طبي"], ["legal", "Legal", "قانوني"], ["government", "Government", "حكومي"], ["education", "Education", "تعليمي"], ["other", "Other", "أخرى"]];

export function Interpreter({ account, onChange }: { account: Account; onChange: (a: Account) => void }) {
  const { t, lang } = useLanguage();
  const step = !account.profile ? 1 : account.status === "pending" ? 2 : 3;
  const stages = [t("Signed in", "تم الدخول"), t("Your profile", "ملفك"), t("Coordinator approval", "موافقة المنسق"), t("Offers arrive", "تصل العروض")];
  return <div className="join-interp">
    <ol className="join-stages">{stages.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : undefined}>
      <span aria-hidden>{i < step ? <Check size={14} strokeWidth={3} /> : i + 1}</span>{s}{i < step && <span className="sr-only">{t("(done)", "(تم)")}</span>}
    </li>)}</ol>
    {step === 1 ? <ProfileForm account={account} onSaved={onChange} />
      : step === 2 ? <section className="join-panel join-status">
        <span className="join-status-icon" aria-hidden><Clock size={26} /></span>
        <h2>{t("Application sent", "أُرسل الطلب")}</h2>
        <p>{t("A coordinator checks your details and certification. You can close this page; sign in again to see when you are approved.", "يتحقق المنسق من بياناتك واعتمادك. يمكنك إغلاق الصفحة؛ ادخل مجدداً لترى موعد الموافقة.")}</p>
        <p className="small muted">{account.profile!.languages.map(l => languageName(l, lang)).join(", ")} · {areaName(account.profile!.area, lang)}{account.profile!.certified ? ` · ${t("Certified", "معتمد")}` : ""}</p>
      </section>
      : <section className="join-panel join-status">
        <span className="join-status-icon ok" aria-hidden><BadgeCheck size={26} /></span>
        <h2>{t("You're approved", "تمت الموافقة")}</h2>
        <p>{t("Offers that match your languages and area appear on your jobs page. Accept one and Ishara briefs you.", "تظهر العروض المطابقة للغاتك ومنطقتك في صفحة أعمالك. اقبل عرضاً وسترسل لك إشارة ملخصاً.")}</p>
        <Link className="btn primary" href={`/i/${account.interpreter_token}`}>{t("Open my jobs", "افتح أعمالي")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></Link>
      </section>}
  </div>;
}

function ProfileForm({ account, onSaved }: { account: Account; onSaved: (a: Account) => void }) {
  const { t, lang } = useLanguage();
  const [name, setName] = useState(account.name);
  const [languages, setLanguages] = useState<string[]>(["UAE Sign Language"]);
  const [domains, setDomains] = useState<string[]>([]);
  const [certified, setCertified] = useState(false);
  const [areas, setAreas] = useState<string[]>([]);
  const [area, setArea] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.places().then(p => setAreas(Object.keys(p))).catch(() => setError(t("Areas could not load. Please try again.", "تعذر تحميل المناطق. حاول مجدداً."))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!languages.length || !domains.length || !area) { setError(t("Choose at least one sign language, one visit type and your area.", "اختر لغة إشارة ونوع زيارة ومنطقتك على الأقل.")); return; }
    setSaving(true); setError("");
    try { onSaved(await api.saveProfile({ name, languages, domains, certified, area })); } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  }
  return <form className="join-panel join-form" onSubmit={save}>
    <header className="join-form-head">
      <h2>{t("Tell us how you work", "أخبرنا كيف تعمل")}</h2>
      <p>{t("Ishara uses this to match you. A coordinator reviews it before offers arrive.", "تستخدم إشارة هذه البيانات لمطابقتك. يراجعها المنسق قبل وصول العروض.")}</p>
    </header>
    <label className="join-field"><span>{t("Name shown to residents", "الاسم الظاهر للمقيمين")}</span><input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={60} required /></label>
    <fieldset className="join-field"><legend>{t("Sign languages", "لغات الإشارة")}<small>{t("Choose all you use", "اختر كل ما تستخدمه")}</small></legend><div className="join-chips">{LANGUAGES.map(l => <label key={l} className="join-chip"><input type="checkbox" checked={languages.includes(l)} onChange={() => toggle(languages, setLanguages, l)} />{languages.includes(l) && <Check size={14} strokeWidth={3} aria-hidden />}{languageName(l, lang)}</label>)}</div></fieldset>
    <fieldset className="join-field"><legend>{t("Visit types you take", "أنواع الزيارات التي تقبلها")}<small>{t("Choose at least one", "اختر واحداً على الأقل")}</small></legend><div className="join-chips">{DOMAINS.map(([k, en, ar]) => <label key={k} className="join-chip"><input type="checkbox" checked={domains.includes(k)} onChange={() => toggle(domains, setDomains, k)} />{domains.includes(k) && <Check size={14} strokeWidth={3} aria-hidden />}{t(en, ar)}</label>)}</div></fieldset>
    <label className="join-field"><span>{t("Area you start from", "المنطقة التي تنطلق منها")}</span><select value={area} onChange={e => setArea(e.target.value)}><option value="">{t("Choose an area", "اختر منطقة")}</option>{areas.map(a => <option key={a} value={a}>{areaName(a, lang)}</option>)}</select></label>
    <label className="setting-row join-cert"><span className="setting-text"><span>{t("I hold an interpreting certification", "لدي شهادة ترجمة معتمدة")}</span><small>{t("Needed for medical and legal visits. A coordinator checks it before approving.", "مطلوبة للزيارات الطبية والقانونية. يتحقق منها المنسق قبل الموافقة.")}</small></span><span className="setting-check"><input type="checkbox" checked={certified} onChange={e => setCertified(e.target.checked)} aria-label={t("I hold an interpreting certification", "لدي شهادة ترجمة معتمدة")} /></span></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn primary" disabled={saving}>{saving ? t("Sending…", "جارٍ الإرسال…") : t("Send for approval", "أرسل للموافقة")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></button>
  </form>;
}
