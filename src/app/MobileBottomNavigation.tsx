import { useEffect, useRef, useState } from "react";
import {
  Archive,
  MoreHorizontal,
  Settings2,
  ShieldCheck
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { appNavigation, isAppNavigationActive } from "./navigation";

const primaryNavigationPaths = ["/dashboard", "/internships", "/tasks", "/calendar"];
const moreLinks = [
  getAppNavigationItem("/journal"),
  getAppNavigationItem("/attendance"),
  getAppNavigationItem("/teams"),
  getAppNavigationItem("/goals"),
  getAppNavigationItem("/skills"),
  { to: "/internships/history", label: "Internship history", Icon: Archive },
  getAppNavigationItem("/notifications"),
  { to: "/settings/notifications", label: "Notification preferences", Icon: Settings2 },
  { to: "/settings/privacy", label: "Privacy & data", Icon: ShieldCheck },
  getAppNavigationItem("/settings"),
  getAppNavigationItem("/reports"),
  getAppNavigationItem("/knowledge"),
  getAppNavigationItem("/achievements")
];

function isMoreRoute(pathname: string): boolean {
  return pathname !== "/internships/history" && moreLinks.some(({ to }) => isAppNavigationActive(pathname, to));
}

function getAppNavigationItem(to: string): typeof appNavigation[number] {
  const item = appNavigation.find((navigationItem) => navigationItem.to === to);
  if (!item) throw new Error(`Missing shared navigation entry for ${to}.`);
  return item;
}

export function MobileBottomNavigation() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const morePanelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const moreIsCurrent = isMoreRoute(pathname);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = morePanelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        morePanelRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !morePanelRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !morePanelRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen]);

  const primaryLinks = appNavigation
    .filter(({ to }) => primaryNavigationPaths.includes(to))
    .sort((left, right) => primaryNavigationPaths.indexOf(left.to) - primaryNavigationPaths.indexOf(right.to))
    .map((item) => ({
      ...item,
      to: item.to === "/internships" ? "/internships#internships-heading" : item.to,
      label: item.to === "/internships" ? "Internship" : item.label,
      current: isAppNavigationActive(pathname, item.to)
    }));

  return (
    <>
      <nav className="app-mobile-nav" aria-label="Primary mobile navigation">
        <div className="app-mobile-nav__items">
          {primaryLinks.map(({ to, label, Icon, current }) => (
            <Link
              key={label}
              className="app-mobile-nav__item"
              to={to}
              aria-current={current ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
          <button
            ref={moreButtonRef}
            className={`app-mobile-nav__item${moreOpen || moreIsCurrent ? " is-active" : ""}`}
            type="button"
            aria-label={moreIsCurrent ? "More navigation options, current section" : "More navigation options"}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-panel"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <MoreHorizontal size={19} aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
      {moreOpen && (
        <div
          className="mobile-more-backdrop"
          data-testid="mobile-more-backdrop"
          aria-hidden="true"
          onClick={() => {
            setMoreOpen(false);
            moreButtonRef.current?.focus();
          }}
        />
      )}
      <div
        ref={morePanelRef}
        id="mobile-more-panel"
        className="mobile-more-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-more-heading"
        hidden={!moreOpen}
      >
        <div className="mobile-more-panel__heading">
          <h2 id="mobile-more-heading">More</h2>
          <button
            ref={closeButtonRef}
            className="mobile-more-panel__close"
            type="button"
            aria-label="Close more navigation"
            onClick={() => {
              setMoreOpen(false);
              moreButtonRef.current?.focus();
            }}
          >
            Close
          </button>
        </div>
        <nav aria-label="More navigation">
          {moreLinks.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={pathname === to ? "page" : undefined}
              onClick={() => setMoreOpen(false)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}
