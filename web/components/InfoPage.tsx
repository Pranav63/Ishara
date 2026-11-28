"use client";

import Link from "next/link";
import { LanguageToggle, useLanguage } from "@/components/Preferences";

// A plain reading page (Privacy, Evidence): the brand, a language switch, then the text.
export function InfoPage({ children }: { children: React.ReactNode }) {
  const { t, lang } = useLanguage();
  return <main id="main" className="info-page" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
    <header className="requester-top glass"><Link className="brand" href="/" aria-label={t("Ishara home", "إشارة، الرئيسية")}><span className="brand-name" translate="no">Ishara</span><span lang="ar">إشارة</span></Link><div className="requester-actions"><LanguageToggle /></div></header>
    <article className="info-body">{children}</article>
  </main>;
}
