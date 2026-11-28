"use client";

import { AnimatePresence, m } from "motion/react";
import { ArrowRight, BadgeCheck, Check, Clock, Hand, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GoogleButton } from "@/components/GoogleButton";
import { InfoPage } from "@/components/InfoPage";
import { useStill } from "@/components/Measure";
import { useLanguage, usePreferences } from "@/components/Preferences";
import { api, type Account } from "@/lib/api";
import { areaName, languageName } from "@/lib/locale";

type Role = Account["role"];
const LANGUAGES = ["UAE Sign Language", "ASL", "International Sign"];
const DOMAINS: [string, string, string][] = [["medical", "Medical", "طبي"], ["legal", "Legal", "قانوني"], ["government", "Government", "حكومي"], ["education", "Education", "تعليمي"], ["other", "Other", "أخرى"]];
const rise = { initial: { opacity: 0, y: 16, filter: "blur(6px)" }, animate: { opacity: 1, y: 0, filter: "blur(0px)" }, exit: { opacity: 0, y: -10, filter: "blur(6px)" }, transition: { duration: 0.32, ease: [0.32, 0.72, 0, 1] as const } };

// Sign up or sign in. Residents never need an account; interpreters and coordinators use Google.
export default function Join() {
  const { t, lang } = useLanguage();
  const { prefs } = usePreferences();
  const still = useStill();
  const router = useRouter();
  const [clientId, setClientId] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState("");
  const [dark, setDark] = useState(false);
  useEffect(() => {
    api.config().then(c => setClientId(c.google_client_id ?? null)).catch(() => setClientId(null));
    api.account().then(setAccount).catch(() => setAccount(null));
  }, []);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), [prefs.theme]);
  useEffect(() => { if (account?.role === "coordinator") router.push("/?view=coordinator"); }, [account, router]);

  async function signIn(credential: string) {
    setError("");
    try { setAccount(await api.googleSignIn(credential, role ?? "interpreter")); } catch (e) { setError((e as Error).message); }
  }
  async function signOut() { await api.signOut().catch(() => {}); setAccount(null); setRole(null); }

  const roles: { key: Role | "resident"; Icon: typeof Hand; title: string; body: string }[] = [
    { key: "resident", Icon: UserRound, title: t("I need an interpreter", "أحتاج إلى مترجم"), body: t("No account needed. Paste your appointment message and Ishara does the rest.", "لا حاجة لحساب. ألصق رسالة موعدك وإشارة تتولى الباقي.") },
    { key: "interpreter", Icon: Hand, title: t("I'm an interpreter", "أنا مترجم"), body: t("Tell us your sign languages and area. Once a coordinator approves you, offers come to you.", "أخبرنا بلغات الإشارة ومنطقتك. بعد موافقة المنسق تصلك العروض.") },
    { key: "coordinator", Icon: LayoutDashboard, title: t("I'm a coordinator", "أنا منسق"), body: t("Watch requests, help when no one is free, and approve new interpreters.", "تابع الطلبات وساعد عند عدم توفر أحد ووافق على المترجمين الجدد.") },
  ];

  return <InfoPage wide>
    <header className="ev-hero">
      <p className="ev-kicker">{t("Join Ishara", "انضم إلى إشارة")}</p>
      <h1>{account ? t(`Welcome, ${account.name.split(" ")[0]}`, `أهلاً ${account.name.split(" ")[0]}`) : t("Who are you?", "من أنت؟")}</h1>
      <p className="info-lede">{t("Every step is in text. No phone calls, no voice codes, no puzzles.", "كل خطوة نصية. بلا مكالمات ولا رموز صوتية ولا ألغاز.")}</p>
    </header>

    <AnimatePresence mode="wait" initial={false}>
      {account === undefined ? <m.div key="loading" className="join-panel join-skeleton" aria-busy="true" {...(still ? {} : rise)} />
      : account?.role === "interpreter" ? <m.div key="interp" {...(still ? {} : rise)}><Interpreter account={account} onChange={setAccount} /></m.div>
      : <m.div key="pick" className="join-pick" {...(still ? {} : rise)}>
        <div className="join-roles" role="group" aria-label={t("I am", "أنا")}>
          {roles.map(({ key, Icon, title, body }, i) => {
            const on = role === key;
            const content = <><span className="join-role-icon" aria-hidden><Icon size={22} /></span><span className="join-role-text"><strong>{title}</strong><span>{body}</span></span>{key === "resident" ? <ArrowRight size={18} aria-hidden className="flip-rtl" /> : <span className="join-radio" aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>}</>;
            return <m.div key={key} initial={still ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08, type: "spring", stiffness: 260, damping: 24 }}>
              {key === "resident" ? <Link href="/" className="join-role">{content}</Link>
                : <button type="button" aria-pressed={on} className={`join-role${on ? " on" : ""}`} onClick={() => { setRole(key); setError(""); }}>{content}</button>}
            </m.div>;
          })}
        </div>
        <AnimatePresence>{role && <m.section key={role} className="join-panel" aria-live="polite" initial={still ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}>
          <div className="join-panel-inner">
            <h2>{role === "interpreter" ? t("Sign up or sign in as an interpreter", "سجّل أو ادخل كمترجم") : t("Sign in as a coordinator", "ادخل كمنسق")}</h2>
            {clientId ? <GoogleButton clientId={clientId} lang={lang} dark={dark} onCredential={signIn} failMessage={t("Google sign-in could not load. Check your connection and try again.", "تعذر تحميل الدخول عبر Google. تحقق من الاتصال وحاول مجدداً.")} />
              : <p className="small muted">{t("Google sign-in is not set up on this server yet.", "الدخول عبر Google غير مُعد على هذا الخادم بعد.")}</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <p className="small muted">{t("Ishara receives only your name and email from Google.", "تتلقى إشارة اسمك وبريدك الإلكتروني فقط من Google.")}</p>
          </div>
        </m.section>}</AnimatePresence>
      </m.div>}
    </AnimatePresence>

    {account && <p className="join-signed">{t("Signed in as", "مسجّل الدخول باسم")} <strong dir="ltr">{account.email}</strong> · <button type="button" className="link-btn" onClick={signOut}><LogOut size={14} aria-hidden />{t("Sign out", "تسجيل الخروج")}</button></p>}
    <p className="info-foot"><Link href="/privacy">{t("How Ishara handles your data", "كيف تتعامل إشارة مع بياناتك")}</Link></p>
  </InfoPage>;
}

// The interpreter's onboarding: profile, approval, first offer.
function Interpreter({ account, onChange }: { account: Account; onChange: (a: Account) => void }) {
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
    <h2>{t("Tell us how you work", "أخبرنا كيف تعمل")}</h2>
    <label className="join-field"><span>{t("Name shown to residents", "الاسم الظاهر للمقيمين")}</span><input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={60} required /></label>
    <fieldset className="join-field"><legend>{t("Sign languages", "لغات الإشارة")}</legend><div className="join-chips">{LANGUAGES.map(l => <label key={l} className="join-chip"><input type="checkbox" checked={languages.includes(l)} onChange={() => toggle(languages, setLanguages, l)} />{languageName(l, lang)}</label>)}</div></fieldset>
    <fieldset className="join-field"><legend>{t("Visit types you take", "أنواع الزيارات التي تقبلها")}</legend><div className="join-chips">{DOMAINS.map(([k, en, ar]) => <label key={k} className="join-chip"><input type="checkbox" checked={domains.includes(k)} onChange={() => toggle(domains, setDomains, k)} />{t(en, ar)}</label>)}</div></fieldset>
    <label className="join-field"><span>{t("Area you start from", "المنطقة التي تنطلق منها")}</span><select value={area} onChange={e => setArea(e.target.value)}><option value="">{t("Choose an area", "اختر منطقة")}</option>{areas.map(a => <option key={a} value={a}>{areaName(a, lang)}</option>)}</select></label>
    <label className="setting-row join-cert"><span className="setting-text"><span>{t("I hold an interpreting certification", "لدي شهادة ترجمة معتمدة")}</span><small>{t("Needed for medical and legal visits. A coordinator checks it before approving.", "مطلوبة للزيارات الطبية والقانونية. يتحقق منها المنسق قبل الموافقة.")}</small></span><span className="setting-check"><input type="checkbox" checked={certified} onChange={e => setCertified(e.target.checked)} aria-label={t("I hold an interpreting certification", "لدي شهادة ترجمة معتمدة")} /></span></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn primary big" disabled={saving}>{saving ? t("Sending…", "جارٍ الإرسال…") : t("Send for approval", "أرسل للموافقة")}</button>
  </form>;
}
