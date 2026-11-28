"use client";

import Link from "next/link";
import { MotionRoot } from "@/components/Motion";
import { Sparkles } from "@/components/Sparkles";
import { LanguageToggle, useLanguage } from "@/components/Preferences";

// A reading page (Privacy, Evidence): the brand, a language switch, then the text.
export function InfoPage({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const { t, lang } = useLanguage();
  return <MotionRoot><main id="main" className={`info-page${wide ? " wide" : ""}`} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
    <header className="requester-top glass"><Link className="brand" href="/" aria-label={t("Ishara home", "إشارة، الرئيسية")}><span className="brand-name" translate="no">Ishara</span><span lang="ar">إشارة</span></Link><div className="requester-actions"><LanguageToggle /></div></header>
    <Sparkles />
    <div className="hero-aurora" aria-hidden><span /><span /><span /></div>
    <article className="info-body">{children}</article>
  </main></MotionRoot>;
}
