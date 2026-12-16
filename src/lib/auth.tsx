"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { firebaseEnabled, auth } from "./firebase";

export interface AppUser {
  email: string;
  name: string;
  mode: "firebase" | "demo";
}

interface AuthState {
  user: AppUser | null;
  loading: boolean;
  firebaseEnabled: boolean;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInDemo: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);
const DEMO_KEY = "ap_demo_user";
const SESSION_HINT_KEY = "ap_session_hint";

/** Turn a raw Firebase auth error into a short, human message. */
function friendlyAuthError(err: unknown): Error {
  const code =
    typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/email-already-in-use": "That email already has an account — sign in instead.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/cancelled-popup-request": "Google sign-in was cancelled.",
    "auth/popup-blocked": "Your browser blocked the Google popup. Allow popups and try again.",
    "auth/account-exists-with-different-credential":
      "This email is already registered with a different sign-in method.",
    "auth/network-request-failed": "Network error — check your connection and try again.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/operation-not-allowed": "This sign-in method isn't enabled in Firebase yet.",
    "auth/unauthorized-domain": "This domain isn't authorized in Firebase Auth settings.",
  };
  return new Error(
    map[code] ?? (err instanceof Error ? err.message : "Something went wrong. Please try again.")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsub = () => {};
    if (firebaseEnabled && auth) {
      // Render immediately using the last verified session hint while Firebase validates in background
      try {
        const cached = localStorage.getItem(SESSION_HINT_KEY);
        if (cached) {
          setUser(JSON.parse(cached) as AppUser);
          setLoading(false);
        }
      } catch {}

      import("firebase/auth").then(({ onAuthStateChanged }) => {
        unsub = onAuthStateChanged(auth!, (fbUser) => {
          if (fbUser) {
            const nextUser: AppUser = {
              email: fbUser.email ?? "",
              name: fbUser.displayName ?? fbUser.email?.split("@")[0] ?? "User",
              mode: "firebase",
            };
            try { localStorage.setItem(SESSION_HINT_KEY, JSON.stringify(nextUser)); } catch {}
            setUser(nextUser);
          } else {
            try { localStorage.removeItem(SESSION_HINT_KEY); } catch {}
            setUser(null);
          }
          setLoading(false);
        });
      });
    } else {
      try {
        const raw = localStorage.getItem(DEMO_KEY);
        if (raw) setUser(JSON.parse(raw));
      } catch {}
      setLoading(false);
    }
    return () => unsub();
  }, []);

  const setDemo = (u: AppUser) => {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(u)); } catch {}
    setUser(u);
  };

  const signInEmail = async (email: string, password: string) => {
    if (firebaseEnabled && auth) {
      const { signInWithEmailAndPassword } = await import("firebase/auth");
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (e) {
        throw friendlyAuthError(e);
      }
    } else {
      setDemo({ email, name: email.split("@")[0], mode: "demo" });
    }
  };

  const signUpEmail = async (email: string, password: string) => {
    if (firebaseEnabled && auth) {
      const { createUserWithEmailAndPassword } = await import("firebase/auth");
      try {
        await createUserWithEmailAndPassword(auth, email, password);
      } catch (e) {
        throw friendlyAuthError(e);
      }
    } else {
      setDemo({ email, name: email.split("@")[0], mode: "demo" });
    }
  };

  const signInGoogle = async () => {
    if (firebaseEnabled && auth) {
      const { GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (e) {
        throw friendlyAuthError(e);
      }
    } else {
      setDemo({ email: "demo@opositive.io", name: "Demo", mode: "demo" });
    }
  };

  const signInDemo = async () => {
    setDemo({ email: "demo@opositive.io", name: "Account Manager", mode: "demo" });
  };

  const signOut = async () => {
    if (firebaseEnabled && auth) {
      try { localStorage.removeItem(SESSION_HINT_KEY); } catch {}
      const { signOut: fbSignOut } = await import("firebase/auth");
      await fbSignOut(auth);
    } else {
      try { localStorage.removeItem(DEMO_KEY); } catch {}
      setUser(null);
    }
  };

  return (
    <Ctx.Provider
      value={{ user, loading, firebaseEnabled, signInEmail, signUpEmail, signInGoogle, signInDemo, signOut }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
