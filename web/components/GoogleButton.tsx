"use client";

import { useEffect, useRef, useState } from "react";

type Google = { accounts: { id: {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
} } };

let loading: Promise<Google> | null = null;
function loadGoogle(): Promise<Google> {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://accounts.google.com/gsi/client?hl=${document.documentElement.lang || "en"}`;
    s.async = true;
    s.onload = () => resolve((window as unknown as { google: Google }).google);
    s.onerror = () => { loading = null; reject(new Error("Google sign-in could not load.")); };
    document.head.appendChild(s);
  });
  return loading;
}

// Google's own "Continue with Google" button (Google Identity Services). Returns an ID token.
export function GoogleButton({ clientId, lang, dark, failMessage, onCredential }: { clientId: string; lang: string; dark: boolean; failMessage: string; onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(onCredential);
  latest.current = onCredential;
  useEffect(() => {
    let live = true;
    loadGoogle().then(google => {
      if (!live || !ref.current) return;
      google.accounts.id.initialize({ client_id: clientId, callback: r => latest.current(r.credential) });
      ref.current.innerHTML = "";
      google.accounts.id.renderButton(ref.current, { theme: dark ? "filled_black" : "outline", size: "large", shape: "pill", text: "continue_with", locale: lang, width: Math.min(400, Math.max(240, ref.current.offsetWidth || 320)) });
    }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [clientId, lang, dark]);
  return failed ? <p className="small muted" role="alert">{failMessage}</p> : <div ref={ref} className="google-button" />;
}
