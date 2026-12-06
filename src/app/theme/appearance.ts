export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "internshipos.theme";
export const SEASONAL_APPEARANCE_KEY = "internshipos.seasonal-appearance";

export interface SeasonalAppearance {
  enabled: boolean;
  snow: boolean;
  icons: boolean;
  santa: boolean;
  motion: "off" | "gentle" | "full";
}

export const DEFAULT_SEASONAL_APPEARANCE: SeasonalAppearance = {
  enabled: false,
  snow: true,
  icons: true,
  santa: true,
  motion: "gentle"
};

export function readSeasonalAppearance(): SeasonalAppearance {
  try {
    const value = window.localStorage.getItem(SEASONAL_APPEARANCE_KEY);
    if (!value) return DEFAULT_SEASONAL_APPEARANCE;
    const parsed = JSON.parse(value) as Partial<SeasonalAppearance>;
    return {
      enabled: parsed.enabled === true,
      snow: parsed.snow !== false,
      icons: parsed.icons !== false,
      santa: parsed.santa !== false,
      motion: parsed.motion === "off" || parsed.motion === "full" ? parsed.motion : "gentle"
    };
  } catch {
    return DEFAULT_SEASONAL_APPEARANCE;
  }
}

export function parseThemePreference(value: string | null): ThemePreference {
  return value === "dark" || value === "system" ? value : "light";
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export function systemPrefersDark(): boolean {
  return typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function readThemePreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "light";
  }
}

export function applyResolvedTheme(preference: ThemePreference, theme: ResolvedTheme): void {
  const root = document.documentElement;
  root.dataset.themeMode = preference;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;

  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) themeColor.content = theme === "dark" ? "#101010" : "#F5F5F5";
}

export function applySeasonalAppearance(appearance: SeasonalAppearance): void {
  const root = document.documentElement;
  root.dataset.seasonal = appearance.enabled ? "christmas" : "off";
  root.dataset.seasonalIcons = appearance.enabled && appearance.icons ? "on" : "off";
  root.dataset.seasonalMotion = appearance.enabled ? appearance.motion : "off";
  root.dataset.seasonalSnow = appearance.enabled && appearance.snow ? "on" : "off";
}
