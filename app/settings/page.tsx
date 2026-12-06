"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { deleteUser, onAuthStateChanged, sendPasswordResetEmail, signOut, updateProfile, type User } from "firebase/auth";
import Header from "../../components/Header";
import { deleteVideo } from "../../lib/api";
import { firebaseAuth, firebaseReady } from "../../lib/firebase";
import { deleteProject, listProjects } from "../../lib/projects";

const CARD = "mt-5 rounded-2xl border border-line bg-white p-5";
const BUTTON = "mt-3 rounded-lg border border-ink/25 px-4 py-2.5 text-sm font-semibold disabled:opacity-50";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!firebaseReady) return;
    return onAuthStateChanged(firebaseAuth(), (next) => {
      if (!next) return router.replace("/login");
      setUser(next);
      setName(next.displayName ?? "");
    });
  }, [router]);

  if (!firebaseReady) return <p className="p-10 text-center">Add your Firebase settings to .env.local, then restart the server.</p>;
  if (!user) return <p className="p-10 text-center text-muted">Loading…</p>;

  const run = async (task: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setMessage("");
    try {
      await task();
      setMessage(success);
    } catch {
      setMessage("That did not work. Try again, or sign out and back in.");
    } finally {
      setBusy(false);
    }
  };

  const saveName = (e: FormEvent) => {
    e.preventDefault();
    run(() => updateProfile(user, { displayName: name.trim() }), "Name saved.");
  };

  const removeAccount = () => {
    // Firebase only deletes accounts after a recent sign-in. Check before removing any data.
    const signedInAt = new Date(user.metadata.lastSignInTime ?? 0).getTime();
    if (Date.now() - signedInAt > 4 * 60 * 1000)
      return setMessage("For your safety, sign out, sign in again, then delete within a few minutes.");
    if (!window.confirm("Delete your account and all saved projects? This cannot be undone.")) return;
    run(async () => {
      const projects = await listProjects(user.uid);
      const token = await user.getIdToken();
      for (const p of projects) {
        if (p.hasVideo) await deleteVideo(p.id, token);
        await deleteProject(user.uid, p.id);
      }
      await deleteUser(user);
    }, "Account deleted.");
  };

  const usesPassword = user.providerData.some((p) => p.providerId === "password");

  return (
    <>
      <Header>
        <Link href="/dashboard">My projects</Link>
        <button onClick={() => signOut(firebaseAuth())}>Sign out</button>
      </Header>
      <main className="mx-auto max-w-xl px-5 pb-20">
        <h1 className="font-display text-4xl font-bold tracking-tight">Settings</h1>
        <p className="mt-2 break-all text-muted">{user.email}</p>
        <p role="status" className="mt-3 text-sm font-semibold">{message}</p>

        <form onSubmit={saveName} className={CARD}>
          <label htmlFor="name" className="font-semibold">Display name</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
            className="mt-2 w-full rounded-lg border border-ink/25 px-4 py-3" />
          <button disabled={busy} className={BUTTON}>Save name</button>
        </form>

        {usesPassword && (
          <section className={CARD}>
            <h2 className="font-semibold">Password</h2>
            <button disabled={busy} className={BUTTON}
              onClick={() => run(() => sendPasswordResetEmail(firebaseAuth(), user.email!), "Reset link sent. Check your email.")}>
              Email me a reset link
            </button>
          </section>
        )}

        <section className={`${CARD} border-red-700/40`}>
          <h2 className="font-semibold">Delete account</h2>
          <p className="text-sm text-muted">Removes your account, saved projects and stored videos. The engine must be running.</p>
          <button disabled={busy} onClick={removeAccount} className={`${BUTTON} border-red-700 text-red-700`}>Delete my account</button>
        </section>
      </main>
    </>
  );
}
