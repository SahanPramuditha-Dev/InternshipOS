import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "firebase/auth";
import { getFirebaseClient } from "../../lib/firebase/client";
import { ensureUserProfile, getUserProfile } from "./profile";
import { hasCurrentLegalAcceptance } from "../legal/legalConsent";

type AuthStatus = "loading" | "unconfigured" | "signedOut" | "unverified" | "needsLegalAcceptance" | "needsOnboarding" | "signedIn" | "error";

interface AuthState {
  status: AuthStatus;
  user: User | null;
  error: string | null;
  refreshVerification: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionGeneration = useRef(0);
  const cachedUserId = useRef<string | null>(null);

  useEffect(() => {
    const nextUserId = user?.uid ?? null;
    if (cachedUserId.current === nextUserId) return;
    cachedUserId.current = nextUserId;
    queryClient.clear();
  }, [queryClient, user?.uid]);

  const applyUser = useCallback(async (nextUser: User | null) => {
    const generation = ++sessionGeneration.current;
    setUser(nextUser);
    setError(null);
    if (!nextUser) {
      setStatus("signedOut");
      return;
    }
    if (!nextUser.emailVerified) {
      setStatus("unverified");
      return;
    }

    try {
      const client = await getFirebaseClient();
      if (!client) {
        setStatus("unconfigured");
        return;
      }
      const firestore = await client.getFirestore();
      await ensureUserProfile(firestore, nextUser);
      const [profile, legalAcceptanceComplete] = await Promise.all([
        getUserProfile(firestore, nextUser.uid),
        hasCurrentLegalAcceptance(firestore, nextUser.uid)
      ]);
      if (generation === sessionGeneration.current) {
        setStatus(
          !legalAcceptanceComplete
            ? "needsLegalAcceptance"
            : profile.onboardingStatus === "pending"
              ? "needsOnboarding"
              : "signedIn"
        );
      }
    } catch (reason) {
      if (generation === sessionGeneration.current) {
        setError(errorMessage(reason, "Your private profile could not be initialized."));
        setStatus("error");
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void getFirebaseClient()
      .then(async (client) => {
        if (!active) return;
        if (!client) {
          setStatus("unconfigured");
          return;
        }
        const authSdk = await import("firebase/auth");
        if (!active) return;
        unsubscribe = authSdk.onAuthStateChanged(client.auth, (nextUser) => {
          void applyUser(nextUser);
        }, (reason) => {
          setError(errorMessage(reason, "Could not check your sign-in session."));
          setStatus("error");
        });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(errorMessage(reason, "Firebase could not be initialized."));
        setStatus("error");
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [applyUser]);

  const refreshVerification = useCallback(async () => {
    const client = await getFirebaseClient();
    const currentUser = client?.auth.currentUser;
    if (!currentUser) {
      setStatus("signedOut");
      setUser(null);
      return;
    }
    await currentUser.reload();
    await currentUser.getIdToken(true);
    await applyUser(currentUser);
  }, [applyUser]);

  const refreshProfile = useCallback(async () => {
    const client = await getFirebaseClient();
    const currentUser = client?.auth.currentUser;
    if (!currentUser) {
      setStatus("signedOut");
      setUser(null);
      return;
    }
    await applyUser(currentUser);
  }, [applyUser]);

  const signOut = useCallback(async () => {
    const client = await getFirebaseClient();
    if (client) {
      const authSdk = await import("firebase/auth");
      await authSdk.signOut(client.auth);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ status, user, error, refreshVerification, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
