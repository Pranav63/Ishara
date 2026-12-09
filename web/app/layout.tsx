import type { Metadata, Viewport } from "next";
import "@fontsource-variable/alexandria";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "./globals.css";
import { PreferencesProvider } from "@/components/Preferences";
import { SmoothScroll } from "@/components/SmoothScroll";

export const metadata: Metadata = {
  title: "Ishara | إشارة",
  referrer: "no-referrer",
  description: "Finds a sign language interpreter for any appointment in the UAE, and replaces them if they cancel.",
};
export const viewport: Viewport = { themeColor: "#f4f6f3", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <PreferencesProvider><a className="skip" href="#main">Skip to content / انتقل إلى المحتوى</a>
        {children}<SmoothScroll /></PreferencesProvider>
      </body>
    </html>
  );
}
