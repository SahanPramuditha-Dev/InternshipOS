import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  LayoutDashboard,
  ListTodo,
  MoreHorizontal,
  Settings2
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const moreLinks = [
  { to: "/journal", label: "Daily journal", Icon: BookOpen },
  { to: "/internships/history", label: "Internship history", Icon: Archive },
  { to: "/notifications", label: "Notifications", Icon: Bell },
  { to: "/settings/notifications", label: "Notification preferences", Icon: Settings2 }
];

function isMoreRoute(pathname: string): boolean {
  return pathname === "/journal" || pathname === "/notifications" || pathname.startsWith("/settings/");
}

export function MobileBottomNavigation() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const morePanelRef = useRef<HTMLDivElement>(null);
  const moreIsCurrent = isMoreRoute(pathname);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !morePanelRef.current?.contains(target) && !moreButtonRef.current?.contains(target)) {
        setMoreOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen]);

  const primaryLinks = [
    { to: "/dashboard", label: "Dashboard", Icon: LayoutDashboard, current: pathname === "/dashboard" },
    { to: "/internships#internships-heading", label: "Internship", Icon: BriefcaseBusiness, current: pathname.startsWith("/internships") },
    { to: "/tasks", label: "Tasks", Icon: ListTodo, current: pathname === "/tasks" },
    { to: "/attendance", label: "Attendance", Icon: CalendarDays, current: pathname === "/attendance" }
  ];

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
      <div
        ref={morePanelRef}
        id="mobile-more-panel"
        className="mobile-more-panel"
        hidden={!moreOpen}
      >
        <div className="mobile-more-panel__heading">
          <h2>More</h2>
          <button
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
