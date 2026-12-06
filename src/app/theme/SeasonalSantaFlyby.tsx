import { lazy, Suspense, useEffect, useState } from "react";
import type { SeasonalAppearance } from "./appearance";

const SantaFlight = lazy(() => import("./SantaFlight"));

export function SeasonalSantaFlyby({ motion }: { motion: SeasonalAppearance["motion"] }) {
  const [compactScreen, setCompactScreen] = useState(() => window.matchMedia?.("(max-width: 640px)").matches ?? false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(max-width: 640px)");
    const updateScreenSize = (event: MediaQueryListEvent) => setCompactScreen(event.matches);
    setCompactScreen(query.matches);
    query.addEventListener("change", updateScreenSize);
    return () => query.removeEventListener("change", updateScreenSize);
  }, []);

  if (motion === "off") return null;

  return (
    <Suspense fallback={null}>
      <SantaFlight
        height={compactScreen ? "22vh" : "30vh"}
        top={compactScreen ? "8vh" : "10vh"}
        zIndex={60}
        scale={compactScreen ? 0.48 : 0.68}
        duration={motion === "full" ? 8 : 8.5}
        pause={motion === "full" ? 18 : 42}
        initialDelay={5}
        direction="alternate"
        respectReducedMotion
      />
    </Suspense>
  );
}
