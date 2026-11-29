"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";
import { usePreferences } from "@/components/Preferences";

// Wheel and trackpad scrolling glide to a stop instead of jumping. Touch keeps the phone's own scrolling.
// Off with Reduce motion (ours or the system's). Dialogs, menus, the map and inner lists scroll natively.
export function SmoothScroll() {
  const { prefs } = usePreferences();
  useEffect(() => {
    if (prefs.reducedMotion) return;
    const lenis = new Lenis({ autoRaf: true, lerp: 0.08, wheelMultiplier: 0.9, anchors: true, allowNestedScroll: true, stopInertiaOnNavigate: true, respectReducedMotion: true,
      prevent: node => !!node.closest?.("dialog, [role=dialog], .workspace-menu, .maplibregl-map, .canvas") });
    return () => lenis.destroy();
  }, [prefs.reducedMotion]);
  return null;
}
