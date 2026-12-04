import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import type { ThemePreference } from "./appearance";

const options: Array<{ value: ThemePreference; label: string; Icon: typeof Sun }> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor }
];

export function ThemeControl() {
  const { preference, setPreference, syncError } = useTheme();
  const activeIndex = options.findIndex(({ value }) => value === preference);

  return (
    <div>
      <div className="theme-control-track relative isolate grid w-[120px] grid-cols-3 rounded-lg border border-slate-200 bg-slate-100 p-0.5 sm:w-[198px]" role="group" aria-label="Theme preference">
        <span className="theme-control-indicator" data-position={activeIndex} aria-hidden="true" />
        {options.map(({ value, label, Icon }) => (
          <button
            key={value}
            className={`relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:px-2 sm:text-xs ${
              preference === value ? "text-navy" : "text-slate-600 hover:text-navy"
            }`}
            type="button"
            aria-label={`${label} theme`}
            aria-pressed={preference === value}
            title={`${label} theme`}
            onClick={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              document.documentElement.style.setProperty(
                "--theme-transition-x",
                `${event.clientX || bounds.left + bounds.width / 2}px`
              );
              document.documentElement.style.setProperty(
                "--theme-transition-y",
                `${event.clientY || bounds.top + bounds.height / 2}px`
              );
              setPreference(value);
            }}
          >
            <Icon size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
      {syncError && <p className="mt-1 max-w-56 text-xs text-rose-800" role="status">{syncError}</p>}
    </div>
  );
}
