"use client";

import { m } from "motion/react";
import { Activity, ArrowRight, BadgeCheck, ChevronDown, CircleHelp, Map as MapIcon, Menu, Play, Send, Settings2, ShieldCheck, LogOut, Repeat, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RequestHistory } from "@/components/RequestHistory";
import { CoordinatorOverview } from "@/components/CoordinatorOverview";
import { ActivityDrawer } from "@/components/ActivityDrawer";
import { Connection, OfflineBanner, ResetButton, useMapPadding } from "@/components/Chrome";
import { Header } from "@/components/Header";
import { HeroOrb } from "@/components/HeroOrb";
import { EmergencyButton } from "@/components/Emergency";
import { HelpNow } from "@/components/HelpNow";
import { HowItWorks } from "@/components/HowItWorks";
import { TextBridge } from "@/components/TextBridge";
import { Sparkles } from "@/components/Sparkles";
import { LiveMap } from "@/components/LiveMap";
import { MotionRoot } from "@/components/Motion";
import { OfferDock } from "@/components/OfferDock";
import { OperatorAccess } from "@/components/OperatorAccess";
import { DisplaySettingsDialog, LanguageToggle, useLanguage } from "@/components/Preferences";
import { RequestComposer, RequesterSheet } from "@/components/RequesterSheet";
import { Popover } from "@/components/ui";
import { api, type Account, type OperatorSession } from "@/lib/api";
import { initials } from "@/lib/format";
import { useLive, useNow } from "@/lib/live";
import type { Snapshot } from "@/lib/types";

async function load(requestId: string | null) {
  const [snap, interpreters, metrics, config, places, escalations] = await Promise.all([requestId ? api.request(requestId) : api.latest(), api.interpreters(), api.metrics(), api.config(), api.places(), api.escalations()]);
  return { snap, interpreters, metrics, config, places, escalations };
}

// The signed-in workspace: the resident's booking home (/book) or the coordinator console (/console).
export function Workspace({ role }: { role: "resident" | "coordinator" }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [session, setSession] = useState<OperatorSession | null>(null);
  const [authRequired, setAuthRequired] = useState(true);
  const [telegram, setTelegram] = useState<string | null>(null);
  const [serviceState, setServiceState] = useState<"checking" | "online" | "offline">("checking");
  const mode = role;
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [compose, setCompose] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [created, setCreated] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState("");
  const [writing, setWriting] = useState(false);
  const [helpNow, setHelpNow] = useState(false);
  const [talk, setTalk] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const checkService = useCallback(() => Promise.all([api.session(), api.config()]).then(([value, config]) => { setSession(value); setAuthRequired(config.operator_auth_required); setTelegram(config.telegram); setRemoteUrl(config.remote_interpreter_url ?? null); setServiceState("online"); }).catch(() => setServiceState("offline")), []);
  useEffect(() => {
    checkService();
    const poll = setInterval(checkService, 15000);
    return () => clearInterval(poll);
  }, [checkService]);
  useEffect(() => { api.account().then(setAccount).catch(() => setAccount(null)); }, []);
  // Residents sign up first; coordinators need a coordinator session.
  useEffect(() => { if (role === "resident" && account === null) router.replace("/"); }, [role, account, router]);
  useEffect(() => { if (role === "coordinator" && session && !session.authenticated) router.replace("/?role=coordinator"); }, [role, session, router]);
  // /console?request=R-… opens one request.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("request");
    if (role !== "coordinator" || !id) return;
    setSelectedId(id);
    history.replaceState(null, "", "/console");
  }, [role]);
  async function signOut() { await Promise.allSettled([api.signOut(), api.logout()]); router.push("/"); }
  function retryService() { setServiceState("checking"); checkService(); }
  const coordinator = mode === "coordinator" && session?.authenticated === true;
  const { data, error, refresh } = useLive(() => load(selectedId), { enabled: coordinator });
  useEffect(() => { if (selectedId) refresh(); }, [selectedId, refresh]);
  useEffect(() => { if (!coordinator) { setCompose(false); setCreated(null); } }, [coordinator]);
  useEffect(() => { if (created && data?.snap?.id === created.id) setCreated(null); }, [created, data?.snap]);
  const [drawer, setDrawer] = useState(false);
  const padding = useMapPadding(drawer);
  const snap = created ?? data?.snap ?? null;
  const activeSnap = compose ? null : snap;
  const now = useNow(snap?.now);
  const events = activeSnap?.events ?? [];
  const availability = serviceState === "checking" ? "checking" : serviceState === "offline" || error ? "offline" : "online";
  const online = availability === "online";

  // Appointment or help now: a segmented control at the top of the one box.
  const modes = <div className="composer-modes" role="group" aria-label={t("What do you need?", "ماذا تحتاج؟")}>
    {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={helpNow === value} onClick={() => setHelpNow(value)}>
      {helpNow === value && <m.span layoutId="hero-mode" className="seg-thumb" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
      <span>{value ? t("Help now", "مساعدة الآن") : t("Appointment", "موعد")}</span>
    </button>)}
  </div>;

  return <MotionRoot><div className={`${coordinator ? "console-view" : "resident-home"}${drawer ? " drawer-open" : ""}`}>
    <Header status={coordinator ? activeSnap?.status : undefined} navigation={<>
      <RequestHistory key={coordinator ? "coordinator" : "requester"} coordinator={coordinator} onSelect={value => { setCreated(value); setSelectedId(value.id); setCompose(false); setDrawer(false); }} />
    </>}>
      {!coordinator && <EmergencyButton compact />}
      <LanguageToggle />
      <Popover label={t("Menu", "القائمة")} align="end" trigger={<span className="btn small menu-toggle"><Menu size={18} aria-hidden /><span className="btn-label">{t("Menu", "القائمة")}</span></span>}>
        {(close) => <div className="workspace-menu">
          <div className="workspace-menu-head"><div><h2>{coordinator ? t("Coordinator", "المنسق") : t("Ishara", "إشارة")}</h2><Connection online={online} /></div><button type="button" className="icon-btn" aria-label={t("Close menu", "إغلاق القائمة")} onClick={close}><X size={18} aria-hidden /></button></div>
          <div className="workspace-actions">
            {coordinator && <button type="button" onClick={() => { close(); setDrawer(true); }}><Activity size={18} aria-hidden />{t("Activity & support", "النشاط والدعم")}{events.length > 0 && <span className="workspace-count num">{events.length}</span>}</button>}
            {coordinator && data?.config.demo && <Link href="/stage" onClick={close}><Play size={18} aria-hidden />{t("Presentation", "العرض التقديمي")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></Link>}
            <button type="button" aria-haspopup="dialog" onClick={() => { close(); setSettingsOpen(true); }}><Settings2 size={18} aria-hidden />{t("Display & accessibility", "العرض وإمكانية الوصول")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></button>
            <button type="button" aria-haspopup="dialog" onClick={() => { close(); setHelpOpen(true); }}><CircleHelp size={18} aria-hidden />{t("How Ishara works", "كيف تعمل إشارة")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></button>
            <Link href="/evidence" onClick={close}><BadgeCheck size={18} aria-hidden />{t("Evidence", "الأدلة")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></Link>
            <Link href="/privacy" onClick={close}><ShieldCheck size={18} aria-hidden />{t("Privacy", "الخصوصية")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></Link>
            <Link href="/" onClick={close}><Repeat size={18} aria-hidden />{t("Switch role", "تبديل الدور")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></Link>
            {!coordinator && <a href="/#roadmap" onClick={close}><MapIcon size={18} aria-hidden />{t("Roadmap", "خارطة الطريق")}<ArrowRight className="workspace-arrow" size={16} aria-hidden /></a>}
          </div>
          {account && <div className="workspace-account"><span className="avatar" aria-hidden>{initials(account.name)}</span><span><strong>{account.name}</strong><small dir="ltr">{account.email ?? account.phone}</small></span><button type="button" className="btn small" onClick={signOut}><LogOut size={16} aria-hidden />{t("Sign out", "خروج")}</button></div>}
          {account?.role === "requester" && <button type="button" className="workspace-forget" onClick={async () => { if (!confirm(t("Delete your name and contact details from Ishara? Your requests are still deleted 30 days after each visit.", "حذف اسمك وبيانات التواصل من إشارة؟ تُحذف طلباتك بعد 30 يوماً من كل زيارة."))) return; await api.forgetResident().catch(() => {}); router.push("/"); }}>{t("Delete my details", "احذف بياناتي")}</button>}
          <div className="workspace-session">{coordinator && !account && <OperatorAccess session={session} authRequired={authRequired} onChange={(s) => { setSession(s); setServiceState("online"); close(); }} />}{coordinator && data?.config.demo && <ResetButton onDone={() => { setCreated(null); setSelectedId(null); setCompose(false); refresh(); close(); }} />}</div>
        </div>}
      </Popover>
    </Header>
    <DisplaySettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    <HowItWorks open={helpOpen} onClose={() => setHelpOpen(false)} />
    {coordinator && <OfflineBanner online={availability !== "offline"} />}
    {coordinator ? <><main id="main" className="canvas"><LiveMap places={data?.places ?? {}} interpreters={data?.interpreters ?? []} snap={activeSnap} now={now} padding={padding} /></main>{!snap && !compose ? <CoordinatorOverview interpreters={data?.interpreters ?? []} metrics={data?.metrics} onNew={() => setCompose(true)} onActivity={() => setDrawer(true)} onRoster={refresh} /> : <RequesterSheet snap={snap} availability={availability} onRetry={retryService} compose={compose} onComposeChange={setCompose} onCreated={(value) => { if (value) { setCreated(value); setSelectedId(value.id); setCompose(false); } refresh(); }} />}{!compose && <OfferDock key={activeSnap?.id} snap={activeSnap} interpreters={data?.interpreters ?? []} now={now} onDone={refresh} interactive={data?.config.demo === true} />}<ActivityDrawer open={drawer} onClose={() => setDrawer(false)} events={events} metrics={data?.metrics} escalations={data?.escalations} onDone={refresh} /></> : <main id="main" className="resident-main">
      <Sparkles />
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-aurora" aria-hidden><span /><span /><span /></div>
        <HeroOrb awake={writing || draft.trim().length > 0} />
        <h1 id="hero-title">{t("Book an interpreter", "احجز مترجماً")}</h1>
        <div id="request-panel" className="hero-composer glass strong" onFocus={() => setWriting(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setWriting(false); }}>
          {helpNow ? <HelpNow head={modes} online={online} remoteUrl={remoteUrl} onTalk={() => setTalk(true)} onCreated={(created) => router.push(`/r/${created.token}`)} />
            : <RequestComposer head={modes} availability={availability} onRetry={retryService} onDraft={setDraft} onCreated={(created) => router.push(`/r/${created.token}`)} />}
        </div>
        {talk && <TextBridge onClose={() => setTalk(false)} />}
        {telegram && <p className="telegram-note"><Send size={15} aria-hidden />{t("Prefer Telegram? Forward the message to ", "تفضّل تيليجرام؟ أعد توجيه الرسالة إلى ")}<a href={`https://t.me/${telegram}`} target="_blank" rel="noopener noreferrer" dir="ltr">@{telegram}</a>{t(" and get updates there.", " واستلم التحديثات هناك.")}</p>}
        <Link className="story-link" href="/#how-it-works"><ChevronDown size={16} aria-hidden />{t("How it works", "كيف تعمل")}</Link>
      </section>
    </main>}
  </div></MotionRoot>;
}
