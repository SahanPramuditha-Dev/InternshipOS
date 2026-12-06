import {
  lazy,
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../../features/auth/AuthProvider";
import { getUserProfile, updateUserTheme, type UserProfile } from "../../features/auth/profile";
import {
  applySeasonalAppearance,
  applyResolvedTheme,
  readSeasonalAppearance,
  readThemePreference,
  resolveTheme,
  systemPrefersDark,
  THEME_STORAGE_KEY,
  type SeasonalAppearance,
  type ThemePreference
} from "./appearance";
import { SeasonalSnow } from "./SeasonalSnow";

const SantaFlight = lazy(() => import("./SantaFlight"));

interface ThemeContextValue {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  syncError: string | null;
  seasonal: SeasonalAppearance;
  setSeasonal: (appearance: SeasonalAppearance) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const { status, user } = useAuth();
  const queryClient = useQueryClient();
  const [preference, setPreferenceState] = useState(readThemePreference);
  const [seasonal, setSeasonalState] = useState(readSeasonalAppearance);
  const [compactScreen, setCompactScreen] = useState(() => window.matchMedia?.("(max-width: 640px)").matches ?? false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const preferenceRef = useRef(preference);
  const profileAppliedForUser = useRef<string | null>(null);
  const manuallyChanged = useRef(false);
  const writeGeneration = useRef(0);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  const profileQuery = useQuery({
    queryKey: ["profile", user?.uid],
    enabled: status === "signedIn" && Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      return getUserProfile(firestore, user.uid);
    }
  });

  useEffect(() => {
    profileAppliedForUser.current = null;
    manuallyChanged.current = false;
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !profileQuery.data || profileAppliedForUser.current === user.uid) return;
    profileAppliedForUser.current = user.uid;
    if (manuallyChanged.current) return;

    const savedPreference = profileQuery.data.preferences.theme;
    preferenceRef.current = savedPreference;
    setPreferenceState(savedPreference);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, savedPreference);
    } catch {
      setStorageError("The theme is active, but this browser could not store it on this device.");
    }
    applyResolvedTheme(savedPreference, resolveTheme(savedPreference, systemPrefersDark()));
  }, [profileQuery.data, user]);

  useEffect(() => {
    applyResolvedTheme(preference, resolveTheme(preference, systemPrefersDark()));
  }, []);

  useEffect(() => {
    applySeasonalAppearance(seasonal);
  }, [seasonal]);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(max-width: 640px)");
    const updateScreenSize = (event: MediaQueryListEvent) => setCompactScreen(event.matches);
    setCompactScreen(query.matches);
    query.addEventListener("change", updateScreenSize);
    return () => query.removeEventListener("change", updateScreenSize);
  }, []);

  const setSeasonal = useCallback((next: SeasonalAppearance) => {
    setSeasonalState(next);
    try {
      window.localStorage.setItem("internshipos.seasonal-appearance", JSON.stringify(next));
    } catch {
      // The current session still uses the selected seasonal appearance.
    }
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = (event: MediaQueryListEvent) => {
      if (preferenceRef.current === "system") {
        applyResolvedTheme("system", event.matches ? "dark" : "light");
      }
    };
    mediaQuery.addEventListener("change", updateSystemTheme);
    return () => mediaQuery.removeEventListener("change", updateSystemTheme);
  }, []);

  const setPreference = useCallback((nextPreference: ThemePreference) => {
    if (nextPreference === preferenceRef.current) return;

    preferenceRef.current = nextPreference;
    manuallyChanged.current = true;
    setStorageError(null);
    setSyncError(null);

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextPreference);
    } catch {
      setStorageError("The theme is active, but this browser could not store it on this device.");
    }

    const nextTheme = resolveTheme(nextPreference, systemPrefersDark());
    const applyPreference = () => {
      setPreferenceState(nextPreference);
      const root = document.documentElement;
      const reducedMotion = typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const supportsRipple = typeof root.animate === "function"
        && typeof document.startViewTransition === "function"
        && !reducedMotion;
      if (supportsRipple) {
        const transition = document.startViewTransition(() => applyResolvedTheme(nextPreference, nextTheme));
        void transition.ready.then(() => {
          const x = Number(root.dataset.themeRippleX ?? window.innerWidth / 2);
          const y = Number(root.dataset.themeRippleY ?? window.innerHeight / 2);
          const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 420, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)", pseudoElement: "::view-transition-new(root)" }
          );
        }).catch(() => undefined).finally(() => {
          delete root.dataset.themeRippleX;
          delete root.dataset.themeRippleY;
        });
        return;
      }
      applyResolvedTheme(nextPreference, nextTheme);
    };
    applyPreference();

    if (status !== "signedIn" || !user) return;
    const generation = ++writeGeneration.current;
    const queuedWrite = writeQueue.current.then(async () => {
      if (generation !== writeGeneration.current) return;
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      await updateUserTheme(firestore, user.uid, nextPreference);
      queryClient.setQueryData<UserProfile>(["profile", user.uid], (profile) => profile
        ? { ...profile, preferences: { ...profile.preferences, theme: nextPreference } }
        : profile);
    });
    writeQueue.current = queuedWrite.catch(() => undefined);
    void queuedWrite.then(() => {
      if (generation === writeGeneration.current) setSyncError(null);
    }, (reason: unknown) => {
      if (generation === writeGeneration.current) {
        setSyncError(reason instanceof Error ? reason.message : "The theme preference could not be synced to your account.");
      }
    });
  }, [queryClient, status, user]);

  const visibleError = syncError ?? storageError;
  return (
    <ThemeContext.Provider value={{ preference, setPreference, syncError: visibleError, seasonal, setSeasonal }}>
      {seasonal.enabled && seasonal.snow && seasonal.motion !== "off" && <SeasonalSnow />}
      {seasonal.enabled && seasonal.santa && seasonal.motion !== "off" && (
        <Suspense fallback={null}>
          <SantaFlight
            height={compactScreen ? "22vh" : "30vh"}
            top={compactScreen ? "8vh" : "10vh"}
            zIndex={60}
            scale={compactScreen ? 0.48 : 0.68}
            duration={seasonal.motion === "full" ? 8 : 8.5}
            pause={seasonal.motion === "full" ? 18 : 42}
            initialDelay={5}
            direction="alternate"
            respectReducedMotion
          />
        </Suspense>
      )}
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}

