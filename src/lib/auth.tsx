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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsub = () => {};
    if (firebaseEnabled && auth) {
      import("firebase/auth").then(({ onAuthStateChanged }) => {
        unsub = onAuthStateChanged(auth!, (fbUser) => {
          setUser(
            fbUser
              ? { email: fbUser.email ?? "", name: fbUser.displayName ?? fbUser.email?.split("@")[0] ?? "User", mode: "firebase" }
              : null
          );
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
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      setDemo({ email, name: email.split("@")[0], mode: "demo" });
    }
  };

  const signUpEmail = async (email: string, password: string) => {
    if (firebaseEnabled && auth) {
      const { createUserWithEmailAndPassword } = await import("firebase/auth");
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      setDemo({ email, name: email.split("@")[0], mode: "demo" });
    }
  };

  const signInGoogle = async () => {
    if (firebaseEnabled && auth) {
      const { GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");
      await signInWithPopup(auth, new GoogleAuthProvider());
    } else {
      setDemo({ email: "demo@opositive.io", name: "Demo", mode: "demo" });
    }
  };

  const signInDemo = async () => {
    setDemo({ email: "demo@opositive.io", name: "Account Manager", mode: "demo" });
  };

  const signOut = async () => {
    if (firebaseEnabled && auth) {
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
