"use client";

import { ArrowRight, BadgeCheck, CircleHelp, Cog, LayoutDashboard, Map as MapIcon, Menu, Settings2, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HowItWorks } from "@/components/HowItWorks";
import { DisplaySettingsDialog, LanguageToggle, useLanguage } from "@/components/Preferences";
import { Popover } from "@/components/ui";

// The menu on pages outside the workspace: welcome, a request link, an interpreter's phone.
export function SiteMenu() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const arrow = <ArrowRight className="workspace-arrow flip-rtl" size={16} aria-hidden />;
  return <div className="display-controls">
    <LanguageToggle />
    <Popover label={t("Menu", "القائمة")} align="end" trigger={<span className="btn small menu-toggle"><Menu size={18} aria-hidden /><span className="btn-label">{t("Menu", "القائمة")}</span></span>}>
      {(close) => <div className="workspace-menu">
        <div className="workspace-menu-head"><div><h2>{t("Ishara", "إشارة")}</h2></div><button type="button" className="icon-btn" aria-label={t("Close menu", "إغلاق القائمة")} onClick={close}><X size={18} aria-hidden /></button></div>
        <div className="workspace-actions">
          <button type="button" aria-haspopup="dialog" onClick={() => { close(); setSettings(true); }}><Settings2 size={18} aria-hidden />{t("Display & accessibility", "العرض وإمكانية الوصول")}{arrow}</button>
          <button type="button" aria-haspopup="dialog" onClick={() => { close(); setHelp(true); }}><CircleHelp size={18} aria-hidden />{t("How Ishara works", "كيف تعمل إشارة")}{arrow}</button>
          <Link href="/behind-the-scenes" onClick={close}><Cog size={18} aria-hidden />{t("Behind the scenes", "خلف الكواليس")}{arrow}</Link>
          <Link href="/evidence" onClick={close}><BadgeCheck size={18} aria-hidden />{t("Evidence", "الأدلة")}{arrow}</Link>
          <Link href="/privacy" onClick={close}><ShieldCheck size={18} aria-hidden />{t("Privacy", "الخصوصية")}{arrow}</Link>
          <a href="/#roadmap" onClick={close}><MapIcon size={18} aria-hidden />{t("Roadmap", "خارطة الطريق")}{arrow}</a>
          <a href="/?role=coordinator" onClick={close}><LayoutDashboard size={18} aria-hidden />{t("Ishara team sign-in", "دخول فريق إشارة")}{arrow}</a>
        </div>
      </div>}
    </Popover>
    <DisplaySettingsDialog open={settings} onClose={() => setSettings(false)} />
    <HowItWorks open={help} onClose={() => setHelp(false)} />
  </div>;
}
