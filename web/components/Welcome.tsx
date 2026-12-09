"use client";

import { AnimatePresence, m } from "motion/react";
import { ArabicWord, Logo } from "@/components/Logo";
import { ArrowRight, BadgeCheck, Check, Hand, LogOut, MessagesSquare, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EmergencyButton } from "@/components/Emergency";
import { GoogleButton } from "@/components/GoogleButton";
import { useStill } from "@/components/Measure";
import { MotionRoot } from "@/components/Motion";
import { Interpreter } from "@/components/Onboarding";
import { OperatorAccess } from "@/components/OperatorAccess";
import { useLanguage, usePreferences } from "@/components/Preferences";
import { SiteMenu } from "@/components/SiteMenu";
import { Story } from "@/components/Story";
import { TextBridge } from "@/components/TextBridge";
import { api, type Account } from "@/lib/api";

type Role = Account["role"];
const ROLES: Role[] = ["requester", "interpreter", "coordinator"];
// Coordinators are Ishara's own support team, not people using the service, so the home page
// offers only the two public roles. Coordinators arrive at /?role=coordinator (from /console or the menu).
const PUBLIC_ROLES: Role[] = ["requester", "interpreter"];

// A role card: a number, who it is for, what happens, and one clear button.
function RoleCard({ role, n, on, title, body, points, cta, onPick }: { role: Role; n: string; on: boolean; title: string; body: string; points: string[]; cta: string; onPick: () => void }) {
  const Icon = role === "requester" ? UserRound : Hand;
  return <button type="button" className={`welcome-role role-${role}${on ? " on" : ""}`} aria-pressed={on} onClick={onPick}>
    <span className="welcome-role-top"><span className="welcome-role-num" aria-hidden>{n}</span><span className="welcome-role-icon" aria-hidden><Icon size={22} /></span></span>
    <strong>{title}</strong>
    <span className="welcome-role-body">{body}</span>
    <span className="welcome-role-points">{points.map(p => <span key={p}><Check size={14} strokeWidth={3} aria-hidden />{p}</span>)}</span>
    <span className="welcome-role-cta"><span className="welcome-role-cta-label">{cta}</span><span className="welcome-role-cta-icon" aria-hidden>{on ? <Check size={16} strokeWidth={3} /> : <ArrowRight size={16} className="flip-rtl" />}</span></span>
  </button>;
}

// The first screen: who are you today? Residents sign up with a name and contact (or Google);
// interpreters and coordinators use Google. Talking right now needs no account.
export function Welcome() {
  const { t, lang } = useLanguage();
  const { prefs } = usePreferences();
  const still = useStill();
  const router = useRouter();
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [role, setRole] = useState<Role | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [keyLogin, setKeyLogin] = useState(false);
  const [talk, setTalk] = useState(false);
  const [dark, setDark] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    api.config().then(c => { setClientId(c.google_client_id ?? null); setDemo(c.demo); setKeyLogin(c.operator_auth_required); }).catch(() => {});
    api.account().then(a => { setAccount(a); if (a) setRole(r => r ?? a.role); }).catch(() => setAccount(null));
    const asked = new URLSearchParams(location.search).get("role") as Role | null;
    if (asked && ROLES.includes(asked)) setRole(asked);
  }, []);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), [prefs.theme]);
  function pick(next: Role) {
    setRole(next); setError("");
    setTimeout(() => panel.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest" }), 80);
  }
  async function signedIn(next: Account) {
    setAccount(next);
    if (next.role === "requester") router.push("/book");
    else if (next.role === "coordinator") router.push("/console");
  }
  async function google(credential: string) {
    setError("");
    try { await signedIn(await api.googleSignIn(credential, role ?? "requester")); } catch (e) { setError((e as Error).message); }
  }
  async function signOut() { await api.signOut().catch(() => {}); setAccount(null); setRole(null); }

  const copy: Record<"requester" | "interpreter", { title: string; body: string; points: string[]; cta: string }> = {
    requester: { title: t("I need an interpreter", "أحتاج إلى مترجم"), body: t("Book for an appointment, or get help right where you are.", "احجز لموعد، أو احصل على المساعدة حيث أنت."),
      points: [t("Paste or screenshot your appointment", "الصق موعدك أو أرفق لقطة شاشة"), t("A matched interpreter confirms, with a backup", "مترجم مناسب يؤكد، مع بديل جاهز")], cta: t("Get started", "ابدأ") },
    interpreter: { title: t("I'm an interpreter", "أنا مترجم"), body: t("Get offers that fit your sign languages, area and visit types.", "تصلك عروض تناسب لغات الإشارة ومنطقتك وأنواع الزيارات."),
      points: [t("Sign in with Google, add your profile", "ادخل عبر Google وأضف ملفك"), t("Offers start once the Ishara team approves you", "تبدأ العروض بعد موافقة فريق إشارة")], cta: t("Join or sign in", "انضم أو ادخل") },
  };
  const googleButton = clientId ? <GoogleButton clientId={clientId} lang={lang} dark={dark} onCredential={google} failMessage={t("Google sign-in could not load. Check your connection and try again.", "تعذر تحميل الدخول عبر Google. تحقق من الاتصال وحاول مجدداً.")} /> : null;

  return <MotionRoot><div className="welcome">
    <header className="welcome-top">
      <Link className="brand" href="/" aria-label={t("Ishara home", "إشارة، الرئيسية")}><Logo /></Link>
      <div className="welcome-top-actions"><EmergencyButton compact /><SiteMenu /></div>
    </header>
    <main id="main">
      <section className="hero welcome-hero home-hero" aria-labelledby="welcome-title">
        <HomeMark still={still} />
        <div className="home-hero-body">
          <div className="home-hero-copy">
            <p className="home-kicker">{t("Sign language interpreters · all seven emirates", "مترجمو لغة الإشارة · في الإمارات السبع")}</p>
            <h1 id="welcome-title">{account ? t(`Welcome back, ${account.name.split(" ")[0]}`, `أهلاً بعودتك ${account.name.split(" ")[0]}`) : t("Every appointment, understood", "كل موعد، مفهوم")}</h1>
            <p className="welcome-sub">{t("Send the message you got from the hospital, court or office. Ishara finds a qualified interpreter and keeps a backup ready.", "أرسل الرسالة التي وصلتك من المستشفى أو المحكمة أو الجهة. تجد إشارة مترجماً مؤهلاً وتُبقي بديلاً جاهزاً.")}</p>
            {role === "coordinator" && <p className="welcome-lede">{t("Ishara team sign-in", "دخول فريق إشارة")}</p>}
            <button type="button" className="welcome-now" onClick={() => setTalk(true)}><MessagesSquare size={18} aria-hidden /><span><strong>{t("Need to talk right now?", "تحتاج إلى التحدث الآن؟")}</strong> {t("Open live captions. No account needed.", "افتح الترجمة النصية المباشرة. بلا حساب.")}</span></button>
          </div>
          {role !== "coordinator" && <div className="welcome-roles" role="group" aria-label={t("Who are you today?", "من أنت اليوم؟")}>
            {PUBLIC_ROLES.map((r, i) => <m.div key={r} initial={still ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.08, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
              <RoleCard role={r} n={`0${i + 1}`} on={role === r} {...copy[r as "requester" | "interpreter"]} onPick={() => pick(r)} />
            </m.div>)}
          </div>}
        </div>

        <div ref={panel} className="welcome-panel-slot">
          <AnimatePresence mode="wait" initial={false}>
            {role && <m.section key={`${role}-${account?.role ?? "out"}`} className="welcome-panel" aria-live="polite" initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}>
              {account && account.role === role ? <SignedIn account={account} onChange={setAccount} onSignOut={signOut} />
                : role === "requester" ? <ResidentForm google={googleButton} onDone={signedIn} account={account?.role === "requester" ? account : null} />
                : <div className="welcome-staff">
                  <h2>{role === "interpreter" ? t("Sign up or sign in as an interpreter", "سجّل أو ادخل كمترجم") : t("Sign in as a coordinator", "ادخل كمنسق")}</h2>
                  {role === "coordinator" && <p className="welcome-panel-note">{t("For the Ishara support team. Residents and interpreters, go back to the home page.", "لفريق دعم إشارة. السكان والمترجمون: عودوا إلى الصفحة الرئيسية.")} <Link href="/" onClick={() => setRole(null)}>{t("Home", "الرئيسية")}</Link></p>}
                  {googleButton ?? <p className="small muted">{t("Google sign-in is not set up on this server yet.", "الدخول عبر Google غير مُعد على هذا الخادم بعد.")}</p>}
                  <p className="small muted">{t("Ishara receives only your name and email from Google.", "تتلقى إشارة اسمك وبريدك الإلكتروني فقط من Google.")}</p>
                  {demo && <DemoDoor role={role} />}
                  {role === "coordinator" && keyLogin && <OperatorAccess session={null} onChange={s => { if (s.authenticated) router.push("/console"); }} />}
                </div>}
              {error && <p className="error" role="alert">{error}</p>}
            </m.section>}
          </AnimatePresence>
        </div>

        <a className="story-link" href="#how-it-works">{t("How it works", "كيف تعمل")}</a>
      </section>
      <Story />
    </main>
    {talk && <TextBridge onClose={() => setTalk(false)} />}
  </div></MotionRoot>;
}

// The wordmark across the full width: ISHARA and إشارة, rising letter by letter on load.
function HomeMark({ still }: { still: boolean }) {
  const rise = (i: number) => still ? {} : { initial: { y: "105%" }, animate: { y: "0%" }, transition: { delay: 0.05 + i * 0.05, duration: 0.9, ease: [0.16, 1, 0.3, 1] as const } };
  return <div className="home-mark" aria-hidden>
    <span className="home-mark-en">{"ISHARA".split("").map((c, i) => <span key={i} className="home-mark-cell"><m.span {...rise(i)}>{c}</m.span></span>)}</span>
    <span className="home-mark-cell home-mark-ar"><m.span {...rise(6)}><ArabicWord height={100} /></m.span></span>
  </div>;
}

function SignedIn({ account, onChange, onSignOut }: { account: Account; onChange: (a: Account) => void; onSignOut: () => void }) {
  const { t } = useLanguage();
  return <div className="welcome-signed">
    {account.role === "interpreter" ? <Interpreter account={account} onChange={onChange} />
      : <div className="welcome-staff">
        <h2>{account.role === "requester" ? t("You're signed in", "أنت مسجّل الدخول") : t("Coordinator console", "لوحة المنسق")}</h2>
        <Link className="btn primary" href={account.role === "requester" ? "/book" : "/console"}>{account.role === "requester" ? t("Continue to booking", "تابع إلى الحجز") : t("Open the console", "افتح لوحة المنسق")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></Link>
      </div>}
    <p className="join-signed">{t("Signed in as", "مسجّل الدخول باسم")} <strong dir="auto">{account.name}</strong>{(account.email || account.phone) && <> · <span dir="ltr">{account.email ?? account.phone}</span></>} · <button type="button" onClick={onSignOut}><LogOut size={14} aria-hidden />{t("Sign out", "تسجيل الخروج")}</button></p>
  </div>;
}

// Residents: a name and one way to reach them, or Google. Contact details go only to coordinators.
function ResidentForm({ google, onDone, account }: { google: React.ReactNode; onDone: (a: Account) => void; account: Account | null }) {
  const { t } = useLanguage();
  const [name, setName] = useState(account?.name ?? "");
  // The UAE code is shown as a fixed prefix; people type only the local number.
  const [phone, setPhone] = useState((account?.phone ?? "").replace(/^\+971\s*/, ""));
  const [email, setEmail] = useState(account?.email ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) { setError(t("Please add your name.", "يرجى إضافة اسمك.")); return; }
    const local = phone.trim();
    const full = !local ? "" : /^(\+|00)/.test(local) ? local : `+971 ${local.replace(/^0/, "")}`;
    if (!full && !email.trim()) { setError(t("Add a mobile number or an email so a coordinator can reach you.", "أضف رقم هاتف أو بريداً إلكترونياً ليتمكن المنسق من التواصل معك.")); return; }
    setBusy(true); setError("");
    try { onDone(await api.saveResident({ name: name.trim(), phone: full || undefined, email: email.trim() || undefined })); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="welcome-resident" onSubmit={save} noValidate>
    <h2>{t("Tell us who you are", "عرّفنا بنفسك")}</h2>
    <p className="welcome-panel-note">{t("Your interpreter sees your name. Coordinators can reach you if plans change.", "يرى مترجمك اسمك. ويمكن للمنسقين التواصل معك إذا تغيّر شيء.")}</p>
    <div className="welcome-fields">
      <label className="join-field"><span>{t("Your name", "اسمك")}</span><input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} /></label>
      <label className="join-field"><span>{t("Mobile", "الجوال")} <small className="optional-hint">{t("SMS or WhatsApp", "رسائل أو واتساب")}</small></span><span className="phone-field" dir="ltr"><span className="phone-prefix" aria-hidden>+971</span><input value={phone} onChange={e => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="50 000 0000" maxLength={20} aria-describedby="phone-hint" /></span></label>
      <small id="phone-hint" className="sr-only">{t("UAE number. The +971 code is added for you.", "رقم إماراتي. يُضاف الرمز ‎+971‎ تلقائياً.")}</small>
      <label className="join-field"><span>{t("Email", "البريد الإلكتروني")} <small className="optional-hint">{t("if you have no mobile", "إن لم يكن لديك جوال")}</small></span><input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" dir="ltr" maxLength={120} /></label>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn primary big" disabled={busy}>{busy ? t("Saving…", "جارٍ الحفظ…") : t("Continue", "متابعة")}<ArrowRight size={18} aria-hidden className="flip-rtl" /></button>
    {google && <><p className="welcome-or" role="separator"><span>{t("or", "أو")}</span></p>{google}</>}
    <p className="welcome-panel-note small">{t("You can delete these details at any time.", "يمكنك حذف هذه البيانات في أي وقت.")}</p>
  </form>;
}

// Demo only: try the interpreter or coordinator side without a Google account.
function DemoDoor({ role }: { role: Role }) {
  const { t } = useLanguage();
  const [link, setLink] = useState<string | null>(role === "coordinator" ? "/console" : null);
  useEffect(() => { if (role === "interpreter") api.interpreters().then(list => setLink(list[0]?.token ? `/i/${list[0].token}` : null)).catch(() => {}); }, [role]);
  if (!link) return null;
  return <Link className="welcome-demo" href={link}><BadgeCheck size={16} aria-hidden />{role === "interpreter" ? t("Demo: open an interpreter's phone", "تجريبي: افتح هاتف مترجم") : t("Demo: explore the console without signing in", "تجريبي: استكشف لوحة المنسق دون تسجيل")}<ArrowRight size={14} aria-hidden className="flip-rtl" /></Link>;
}
