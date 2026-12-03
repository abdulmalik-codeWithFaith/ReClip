"use client";

import { useState, type FormEvent } from "react";
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, type User,
} from "firebase/auth";
import { firebaseAuth, firebaseReady } from "../lib/firebase";

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "That email and password do not match.",
  "auth/email-already-in-use": "That email already has an account. Sign in instead.",
  "auth/weak-password": "Use a longer password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow popups and try again.",
  "auth/popup-closed-by-user": "The Google window was closed before sign-in finished.",
  "auth/too-many-requests": "Too many attempts. Wait a little, then try again.",
  "auth/unauthorized-domain": "Add this domain to Authorized domains in Firebase Authentication.",
  "auth/operation-not-allowed": "Enable this sign-in method in the Firebase console.",
};

export default function AuthForm({ initialMode = "signin", onSuccess }: {
  initialMode?: "signin" | "signup"; onSuccess: (user: User) => void;
}) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const run = async (task: () => Promise<void>) => {
    if (!firebaseReady) return setMessage("Add your Firebase settings to .env.local, then restart the server.");
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      setMessage(MESSAGES[code] ?? "Sign-in failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const google = () =>
    run(async () => onSuccess((await signInWithPopup(firebaseAuth(), new GoogleAuthProvider())).user));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const action = mode === "signup" ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      onSuccess((await action(firebaseAuth(), email, password)).user);
    });
  };

  const reset = () =>
    run(async () => {
      if (!email) return setMessage("Enter your email first, then choose reset.");
      await sendPasswordResetEmail(firebaseAuth(), email);
      setMessage("If that email has an account, a reset link is on its way.");
    });

  const field = "w-full rounded-lg border border-ink/25 bg-white px-4 py-3";

  return (
    <div>
      <button type="button" onClick={google} disabled={busy} className="w-full rounded-lg border border-ink/25 py-3 font-semibold disabled:opacity-50">
        Continue with Google
      </button>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          autoComplete="email" placeholder="Email" aria-label="Email" className={field} />
        <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="Password" aria-label="Password" className={field} />
        <button type="submit" disabled={busy} className="w-full rounded-lg bg-accent py-3 font-semibold disabled:opacity-50">
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>
      <p role="status" className="mt-3 text-center text-sm text-red-700">{message}</p>
      <div className="mt-1 flex flex-wrap justify-center gap-4 text-sm font-semibold underline underline-offset-4">
        <button type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setMessage(""); }}>
          {mode === "signup" ? "I already have an account" : "Create an account"}
        </button>
        {mode === "signin" && <button type="button" onClick={reset}>Reset password</button>}
      </div>
    </div>
  );
}
