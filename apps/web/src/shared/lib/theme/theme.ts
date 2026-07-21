export const THEME_COOKIE = "iquique-theme";

export type ThemePreference = "system" | "light" | "dark";

export const THEME_COLORS = {
  light: "#F8F8F6",
  dark: "#131110",
} as const;

export function normalizeThemePreference(
  value: string | null | undefined,
): ThemePreference {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}
