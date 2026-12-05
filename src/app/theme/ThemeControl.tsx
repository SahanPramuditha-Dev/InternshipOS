import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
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
  const currentOption = options[activeIndex] ?? options[0];
  const CurrentIcon = currentOption.Icon;
  const [open, setOpen] = useState(false);
  const controlId = useId();
  const controlRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !controlRef.current?.contains(target)) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function choosePreference(value: ThemePreference) {
    setPreference(value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div className="theme-control" ref={controlRef}>
      <button
        ref={buttonRef}
        className="theme-control__trigger"
        type="button"
        aria-label={`Appearance: ${currentOption.label}`}
        aria-expanded={open}
        aria-controls={controlId}
        title={`Appearance: ${currentOption.label}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <CurrentIcon size={17} aria-hidden="true" />
        <span className="theme-control__current">{currentOption.label}</span>
        <ChevronDown className="theme-control__chevron" size={13} aria-hidden="true" />
      </button>
      <div id={controlId} className="theme-control__popover" role="group" aria-label="Choose appearance" hidden={!open}>
        <p className="theme-control__label">Appearance</p>
        {options.map(({ value, label, Icon }) => (
          <button
            key={value}
            className="theme-control__option"
            type="button"
            aria-pressed={preference === value}
            onClick={() => choosePreference(value)}
          >
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
            {preference === value && <Check className="theme-control__check" size={16} aria-hidden="true" />}
          </button>
        ))}
      </div>
      {syncError && <p className="mt-1 max-w-56 text-xs text-rose-800" role="status">{syncError}</p>}
    </div>
  );
}
