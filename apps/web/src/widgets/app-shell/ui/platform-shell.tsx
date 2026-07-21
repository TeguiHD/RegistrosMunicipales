"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CarFront,
  MapPinned,
  MonitorCog,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  THEME_COLORS,
  THEME_COOKIE,
  type ThemePreference,
} from "../../../shared/lib/theme";
import styles from "./platform-shell.module.css";

const navigation = [
  { href: "/", label: "Monitor", icon: MapPinned },
  { href: "/custodia", label: "Custodia", icon: CarFront },
] as const;

const themeOrder: ThemePreference[] = ["system", "light", "dark"];
const themeLabels: Record<ThemePreference, string> = {
  system: "Tema del sistema",
  light: "Tema claro",
  dark: "Tema oscuro",
};

function syncThemeColor(theme: ThemePreference) {
  const systemColor =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
      ? THEME_COLORS.dark
      : THEME_COLORS.light;
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  metas.forEach((meta) => {
    if (theme === "system") {
      const media = meta.getAttribute("media") ?? "";
      meta.content = media.includes("dark")
        ? THEME_COLORS.dark
        : media.includes("light")
          ? THEME_COLORS.light
          : systemColor;
    } else {
      meta.content = THEME_COLORS[theme];
    }
  });
}

function applyTheme(theme: ThemePreference) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.dataset.theme = theme;
  }
  syncThemeColor(theme);

  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function ThemeToggle({ initialTheme }: { initialTheme: ThemePreference }) {
  const [theme, setTheme] = useState<ThemePreference>(initialTheme);

  useEffect(() => {
    if (theme !== "system" || typeof window.matchMedia !== "function") return;
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => syncThemeColor("system");
    colorScheme.addEventListener("change", sync);
    return () => colorScheme.removeEventListener("change", sync);
  }, [theme]);

  const changeTheme = () => {
    const next =
      themeOrder[(themeOrder.indexOf(theme) + 1) % themeOrder.length] ??
      "system";
    setTheme(next);
    applyTheme(next);
  };

  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : MonitorCog;

  return (
    <button
      className={styles.themeButton}
      type="button"
      onClick={changeTheme}
      aria-label={`${themeLabels[theme]}. Cambiar tema`}
      title={themeLabels[theme]}
    >
      <Icon aria-hidden="true" />
      <span className={styles.desktopOnly}>{themeLabels[theme]}</span>
    </button>
  );
}

export function PlatformShell({
  children,
  initialTheme,
}: {
  children: ReactNode;
  initialTheme: ThemePreference;
}) {
  const pathname = usePathname();

  return (
    <div className={styles.shell}>
      <header className={styles.header} data-no-print>
        <div className={styles.headerInner}>
          <Link
            className={styles.brand}
            href="/"
            aria-label="Plataforma Municipal de Iquique, ir al monitor"
          >
            <span className={styles.brandMark} aria-hidden="true">
              IQ
            </span>
            <span className={styles.brandCopy}>
              <strong>Plataforma Municipal</strong>
              <small>Iquique · Operación segura</small>
            </span>
          </Link>

          <nav
            className={styles.desktopNav}
            aria-label="Dominios de la plataforma"
          >
            {navigation.map(({ href, label, icon: Icon }) => {
              const active =
                href === "/" ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  className={styles.navLink}
                  data-active={active || undefined}
                  href={href}
                  key={href}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className={styles.actions}>
            <span
              className={styles.environment}
              aria-label="Entorno de demostración segura"
              title="Esta interfaz usa registros ficticios hasta conectar la API de dominio"
            >
              <ShieldCheck aria-hidden="true" />
              <span className={styles.desktopOnly}>Demostración segura</span>
            </span>
            <ThemeToggle initialTheme={initialTheme} />
          </div>
        </div>
      </header>

      <main className={styles.main} id="contenido-principal" tabIndex={-1}>
        {children}
      </main>

      <nav
        className={styles.bottomNav}
        aria-label="Navegación principal"
        data-no-print
      >
        {navigation.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              className={styles.bottomLink}
              data-active={active || undefined}
              href={href}
              key={href}
              aria-current={active ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
