import { defineConfig, devices } from "@playwright/test";

const port = process.env.PLAYWRIGHT_PORT || "4173";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"]
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: false,
    env: {
      ...process.env,
      VITE_FIREBASE_API_KEY: "fake-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: "localhost",
      VITE_FIREBASE_PROJECT_ID: "demo-internshipos",
      VITE_FIREBASE_APP_ID: "internshipos-e2e",
      VITE_FIREBASE_STORAGE_BUCKET: "demo-internshipos.appspot.com",
      VITE_USE_FIREBASE_EMULATORS: "true",
      VITE_FIREBASE_AUTH_EMULATOR_PORT: process.env.VITE_FIREBASE_AUTH_EMULATOR_PORT || "9099",
      VITE_FIREBASE_FIRESTORE_EMULATOR_PORT: process.env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT || "8085",
      VITE_FIREBASE_STORAGE_EMULATOR_PORT: process.env.VITE_FIREBASE_STORAGE_EMULATOR_PORT || "9199",
      VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT: process.env.VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT || "5001"
    },
    timeout: 30_000
  }
});
