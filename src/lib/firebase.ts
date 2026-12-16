import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import type { Analytics } from "firebase/analytics";

// Client-side Firebase config, read from NEXT_PUBLIC_* env vars.
// apiKey / authDomain / projectId / appId are required for auth;
// storageBucket / messagingSenderId / measurementId complete the Web SDK config.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

/** True only when the required Firebase client config is fully provided. */
export const firebaseEnabled = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let analytics: Analytics | null = null;

if (firebaseEnabled) {
  app = getApps().length ? getApps()[0] : initializeApp(config);
  auth = getAuth(app);

  if (typeof window !== "undefined" && config.measurementId) {
    import("firebase/analytics")
      .then(async ({ getAnalytics, isSupported }) => {
        if (app && (await isSupported())) {
          analytics = getAnalytics(app);
        }
      })
      .catch(() => {});
  }
}

export { app, auth, analytics };
