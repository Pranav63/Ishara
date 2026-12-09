"use client";

import Link from "next/link";
import { Logo } from "@/components/Logo";
import { MotionRoot } from "@/components/Motion";
import { LanguageToggle, useLanguage } from "@/components/Preferences";

// A reading page (Privacy, Evidence): the brand, a language switch, then the text.
export function InfoPage({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const { t, lang } = useLanguage();
  return <MotionRoot><main id="main" className={`info-page${wide ? " wide" : ""}`} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
    <header className="requester-top glass"><Link className="brand" href="/" aria-label={t("Ishara home", "إشارة، الرئيسية")}><Logo /></Link><div className="requester-actions"><LanguageToggle /></div></header>
    <article className="info-body">{children}</article>
  </main></MotionRoot>;
}
