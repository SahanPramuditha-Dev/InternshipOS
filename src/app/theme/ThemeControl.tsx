import type { MouseEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeControl() {
  const { preference, setPreference, syncError } = useTheme();
  const isDark = preference === "dark"
    || (preference === "system" && document.documentElement.dataset.theme === "dark");

  function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    document.documentElement.dataset.themeRippleX = String(bounds.left + bounds.width / 2);
    document.documentElement.dataset.themeRippleY = String(bounds.top + bounds.height / 2);
    setPreference(isDark ? "light" : "dark");
  }

  return (
    <div className="theme-control">
      <button
        className="theme-switch"
        type="button"
        role="switch"
        aria-label="Dark mode"
        aria-checked={isDark}
        title={isDark ? "Switch to light theme" : "Switch to dark theme"}
        onClick={toggleTheme}
      >
        <span className="theme-switch__thumb" aria-hidden="true" />
        <span className={`theme-switch__icon theme-switch__icon--sun${!isDark ? " is-active" : ""}`} aria-hidden="true"><Sun size={18} /></span>
        <span className={`theme-switch__icon theme-switch__icon--moon${isDark ? " is-active" : ""}`} aria-hidden="true"><Moon size={17} /></span>
      </button>
      {syncError && <p className="mt-1 max-w-56 text-xs text-rose-800" role="status">{syncError}</p>}
    </div>
  );
}
