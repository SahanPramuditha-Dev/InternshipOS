import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import type { Functions } from "firebase/functions";
import type { FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

export const isFirebaseConfigured = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId
].every(
  (value) => typeof value === "string" && value.trim().length > 0
);

export interface FirebaseClient {
  app: FirebaseApp;
  auth: Auth;
  getFirestore: () => Promise<Firestore>;
  getFunctions: () => Promise<Functions>;
  getStorage: () => Promise<FirebaseStorage>;
}

let clientPromise: Promise<FirebaseClient> | undefined;

export function getFirebaseClient(): Promise<FirebaseClient | null> {
  if (!isFirebaseConfigured) {
    return Promise.resolve(null);
  }
  clientPromise ??= createFirebaseClient();
  return clientPromise;
}

async function createFirebaseClient(): Promise<FirebaseClient> {
  const [appSdk, authSdk] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth")
  ]);
  const app = appSdk.getApps()[0] ?? appSdk.initializeApp(firebaseConfig);
  const appCheckSiteKey = resolveAppCheckSiteKey(
    import.meta.env.PROD,
    import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY
  );
  if (appCheckSiteKey) {
    const appCheckSdk = await import("firebase/app-check");
    appCheckSdk.initializeAppCheck(app, {
      provider: new appCheckSdk.ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true
    });
  }
  const auth = authSdk.getAuth(app);

  if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
    const authPort = getEmulatorPort(import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_PORT, 9099);
    authSdk.connectAuthEmulator(auth, `http://127.0.0.1:${authPort}`, { disableWarnings: true });
  }

  let firestorePromise: Promise<Firestore> | undefined;
  let functionsPromise: Promise<Functions> | undefined;
  let storagePromise: Promise<FirebaseStorage> | undefined;
  const getFirestore = () => {
    firestorePromise ??= (async () => {
      const firestoreSdk = await import("firebase/firestore");
      const firestore = firestoreSdk.getFirestore(app);
      if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
        const firestorePort = getEmulatorPort(import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT, 8085);
        firestoreSdk.connectFirestoreEmulator(firestore, "127.0.0.1", firestorePort);
      }
      return firestore;
    })();
    return firestorePromise;
  };

  const getFunctions = () => {
    functionsPromise ??= (async () => {
      const functionsSdk = await import("firebase/functions");
      const functions = functionsSdk.getFunctions(app, "us-central1");
      if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
        const functionsPort = getEmulatorPort(import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT, 5001);
        functionsSdk.connectFunctionsEmulator(functions, "127.0.0.1", functionsPort);
      }
      return functions;
    })();
    return functionsPromise;
  };

  const getStorage = () => {
    storagePromise ??= (async () => {
      if (!firebaseConfig.storageBucket?.trim()) {
        throw new Error("Firebase Storage is not configured for evidence attachments.");
      }
      const storageSdk = await import("firebase/storage");
      const storage = storageSdk.getStorage(app);
      if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
        const storagePort = getEmulatorPort(import.meta.env.VITE_FIREBASE_STORAGE_EMULATOR_PORT, 9199);
        storageSdk.connectStorageEmulator(storage, "127.0.0.1", storagePort);
      }
      return storage;
    })();
    return storagePromise;
  };

  return { app, auth, getFirestore, getFunctions, getStorage };
}

function getEmulatorPort(value: string | undefined, defaultPort: number): number {
  if (!value) return defaultPort;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Firebase emulator ports must be whole numbers between 1 and 65535.");
  }
  return port;
}

export function resolveAppCheckSiteKey(
  isProduction: boolean,
  configuredSiteKey: string | undefined
): string | null {
  if (!isProduction) return null;
  const siteKey = configuredSiteKey?.trim();
  if (!siteKey) {
    throw new Error(
      "Firebase App Check requires VITE_FIREBASE_APPCHECK_SITE_KEY in production."
    );
  }
  return siteKey;
}
