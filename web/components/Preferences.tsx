"use client";

import { m, MotionConfig } from "motion/react";
import { Contrast, FileText, Languages, Pause, Settings2, Type, Vibrate } from "lucide-react";
import { createContext, useContext, useEffect, useId, useState } from "react";
import { Modal } from "@/components/ui";
import { DEFAULTS, parsePrefs, type Prefs } from "@/lib/preferences";

const Context = createContext({ prefs: DEFAULTS, update: (_: Partial<Prefs>) => {} });

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState(DEFAULTS);
  useEffect(() => { try { setPrefs(parsePrefs(localStorage.getItem("ishara.prefs"))); } catch {} }, []);
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { root.dataset.theme = prefs.theme === "system" ? (media.matches ? "dark" : "light") : prefs.theme; };
    apply();
    root.lang = prefs.lang;
    root.dir = prefs.lang === "ar" ? "rtl" : "ltr";
    root.classList.toggle("hc", prefs.contrast);
    root.classList.toggle("text-only", prefs.textOnly);
    root.classList.toggle("reduce-motion", prefs.reducedMotion || prefs.textOnly);
    root.dataset.textSize = String(prefs.size);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [prefs]);
  function update(patch: Partial<Prefs>) {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      try { localStorage.setItem("ishara.prefs", JSON.stringify(next)); } catch {}
      return next;
    });
  }
  return <Context.Provider value={{ prefs, update }}><MotionConfig reducedMotion={prefs.reducedMotion || prefs.textOnly ? "always" : "user"}>{children}</MotionConfig></Context.Provider>;
}

export const usePreferences = () => useContext(Context);
export function useLanguage() {
  const { prefs } = usePreferences();
  return { lang: prefs.lang, isAr: prefs.lang === "ar", t: (en: string, ar: string) => prefs.lang === "ar" ? ar : en };
}

export function LanguageToggle() {
  const { prefs, update } = usePreferences();
  return <button className="btn small language-toggle" onClick={() => update({ lang: prefs.lang === "en" ? "ar" : "en" })} lang={prefs.lang === "en" ? "ar" : "en"}><Languages size={17} aria-hidden /><span className="btn-label">{prefs.lang === "en" ? "العربية" : "English"}</span></button>;
}

export function DisplaySettings({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();
  return <div className="display-controls">
    <LanguageToggle />
    <button type="button" className={inline ? "btn small" : "icon-btn"} aria-label={t("Display & accessibility", "العرض وإمكانية الوصول")} aria-haspopup="dialog" onClick={() => setOpen(true)}><Settings2 size={20} aria-hidden />{inline && t("Display & accessibility", "العرض وإمكانية الوصول")}</button>
    <DisplaySettingsDialog open={open} onClose={() => setOpen(false)} />
  </div>;
}

export function DisplaySettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { prefs, update } = usePreferences();
  const { t } = useLanguage();
  const id = useId();
  const themes: [Prefs["theme"], string][] = [["system", t("Use device setting", "حسب إعدادات الجهاز")], ["light", t("Light", "فاتح")], ["dark", t("Dark", "داكن")]];
  const sizes = [t("Standard", "عادي"), t("Large", "كبير"), t("Largest", "الأكبر")];
  const toggles: { key: "contrast" | "textOnly" | "reducedMotion" | "alerts"; Icon: typeof Type; label: string; hint: string; disabled?: boolean }[] = [
    { key: "contrast", Icon: Contrast, label: t("High contrast", "تباين عالٍ"), hint: t("Stronger colours and borders, no glass effects.", "ألوان وحدود أقوى، بلا تأثيرات زجاجية.") },
    { key: "textOnly", Icon: FileText, label: t("Text-first mode", "وضع النص أولاً"), hint: t("Keeps every update in text. Hides animation and video, with no flashing or vibration.", "يُبقي جميع التحديثات نصية ويخفي الحركة والفيديو، دون وميض أو اهتزاز.") },
    { key: "reducedMotion", Icon: Pause, label: t("Reduce motion", "تقليل الحركة"), hint: t("Stops the orb, smooth scrolling and page transitions.", "يوقف الكرة والتمرير السلس وانتقالات الصفحات.") },
    { key: "alerts", Icon: Vibrate, label: t("Visual and vibration alerts", "تنبيهات مرئية واهتزازية"), hint: t("The screen flashes softly and the phone vibrates when something needs you.", "تومض الشاشة بلطف ويهتز الهاتف عندما يحتاجك شيء."), disabled: prefs.textOnly },
  ];
  const thumb = { type: "spring", stiffness: 420, damping: 34 } as const;
  return <Modal open={open} onClose={onClose} title={t("Display & accessibility", "العرض وإمكانية الوصول")} closeLabel={t("Close settings", "إغلاق الإعدادات")}>
    <div className="display-settings">
      <div className="settings-preview" aria-hidden>
        <span className="settings-preview-avatar">MA</span>
        <div><strong>{t("Mariam A. is on the way", "مريم أ. في الطريق")}</strong><span>{t("Arrives 10:15 at Rashid Hospital", "تصل 10:15 إلى مستشفى راشد")}</span></div>
        <span className="state ok">{t("Confirmed", "مؤكد")}</span>
      </div>

      <fieldset className="settings-group">
        <legend>{t("Appearance", "المظهر")}</legend>
        <div className="theme-tiles">{themes.map(([value, label]) => <label key={value} className={`theme-tile${prefs.theme === value ? " on" : ""}`}>
          <input type="radio" name={`${id}-theme`} value={value} checked={prefs.theme === value} onChange={() => update({ theme: value })} />
          <span className={`theme-swatch ${value}`} aria-hidden><i /><i /></span>
          <span>{label}</span>
          {prefs.theme === value && <m.span layoutId={`${id}-theme-ring`} className="theme-ring" transition={thumb} aria-hidden />}
        </label>)}</div>
      </fieldset>

      <fieldset className="settings-group">
        <legend>{t("Text size", "حجم النص")}</legend>
        <div className="size-seg">{sizes.map((label, i) => <label key={label} className={prefs.size === i ? "on" : undefined}>
          <input type="radio" name={`${id}-size`} checked={prefs.size === i} onChange={() => update({ size: i as Prefs["size"] })} />
          {prefs.size === i && <m.span layoutId={`${id}-size-thumb`} className="seg-thumb" transition={thumb} aria-hidden />}
          <span className="size-glyph" style={{ fontSize: 15 + i * 4 }} aria-hidden>A</span><span className="sr-only">{label}</span>
        </label>)}</div>
      </fieldset>

      <fieldset className="settings-group">
        <legend>{t("Language", "اللغة")}</legend>
        <div className="size-seg">{(["en", "ar"] as const).map(value => <label key={value} className={prefs.lang === value ? "on" : undefined} lang={value}>
          <input type="radio" name={`${id}-lang`} checked={prefs.lang === value} onChange={() => update({ lang: value })} />
          {prefs.lang === value && <m.span layoutId={`${id}-lang-thumb`} className="seg-thumb" transition={thumb} aria-hidden />}
          <span>{value === "en" ? "English" : "العربية"}</span>
        </label>)}</div>
      </fieldset>

      <div className="settings-toggles">{toggles.map(({ key, Icon, label, hint, disabled }) => <label key={key} className="setting-row">
        <span className="setting-icon" aria-hidden><Icon size={18} /></span>
        <span className="setting-text"><span>{label}</span><small>{hint}</small></span>
        <span className="setting-check"><input type="checkbox" checked={prefs[key]} disabled={disabled} onChange={(e) => update({ [key]: e.target.checked })} aria-label={label} /></span>
      </label>)}</div>
    </div>
  </Modal>;
}
