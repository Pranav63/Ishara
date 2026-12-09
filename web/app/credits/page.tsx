"use client";

import Image from "next/image";
import { InfoPage } from "@/components/InfoPage";
import { useLanguage } from "@/components/Preferences";
import { PLACES, SIGNER } from "@/lib/photos";

// Every photo on the site, with its author, licence and source.
export default function Credits() {
  const { t } = useLanguage();
  return <InfoPage wide>
    <h1>{t("Photo credits", "حقوق الصور")}</h1>
    <p className="info-lede">{t("Photos from Wikimedia Commons, used under their Creative Commons licences. Some are cropped and resized.", "صور من ويكيميديا كومنز، مستخدمة وفق رخص المشاع الإبداعي. بعضها مقصوص ومصغّر.")}</p>
    <ul className="credits-list">
      {[SIGNER, ...PLACES].map(p => <li key={p.src}>
        <Image src={p.src} width={p.w} height={p.h} sizes="120px" alt="" />
        <div>
          <strong>{t(p.place[0], p.place[1])}</strong>
          <span dir="ltr">“{p.title}” · {p.author} · {p.licence}</span>
          <a href={p.url} target="_blank" rel="noreferrer">{t("Source", "المصدر")}</a>
        </div>
      </li>)}
    </ul>
  </InfoPage>;
}
