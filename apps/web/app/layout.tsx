import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { cookies } from "next/headers";
import "@plataforma/ui/styles.css";
import "./globals.css";
import { PwaRegistrar } from "../src/shared/lib/pwa";
import {
  THEME_COLORS,
  THEME_COOKIE,
  normalizeThemePreference,
} from "../src/shared/lib/theme";
import { ViewportManager } from "../src/shared/lib/viewport";
import { PlatformShell } from "../src/widgets/app-shell";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Plataforma Municipal | Iquique",
    template: "%s | Iquique",
  },
  description: "Centro operativo municipal de alertas y custodia vehicular.",
  applicationName: "Plataforma Municipal de Iquique",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Iquique Municipal",
  },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = normalizeThemePreference(
    (await cookies()).get(THEME_COOKIE)?.value,
  );
  const themeColor =
    theme === "system"
      ? [
          { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
          { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
        ]
      : THEME_COLORS[theme];

  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    interactiveWidget: "resizes-content",
    themeColor,
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const initialTheme = normalizeThemePreference(
    (await cookies()).get(THEME_COOKIE)?.value,
  );

  return (
    <html
      className={`${sans.variable} ${mono.variable}`}
      data-theme={initialTheme === "system" ? undefined : initialTheme}
      lang="es"
    >
      <body>
        <ViewportManager />
        <PwaRegistrar />
        <a id="skip-to-content" href="#contenido-principal">
          Saltar al contenido
        </a>
        <PlatformShell initialTheme={initialTheme}>{children}</PlatformShell>
      </body>
    </html>
  );
}
