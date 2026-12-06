"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { motion, MotionConfig } from "framer-motion";
import { Film, Play, Plus, Trash2 } from "lucide-react";
import { deleteVideo, videoLink } from "../../lib/api";
import { firebaseAuth, firebaseReady } from "../../lib/firebase";
import { deleteProject, listProjects, type Project } from "../../lib/projects";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (uid: string) => {
    setError("");
    try {
      setProjects(await listProjects(uid));
    } catch {
      setError("Your projects could not be loaded. Check that Firestore is created and its rules are published.");
    }
  }, []);

  useEffect(() => {
    if (!firebaseReady) return;
    return onAuthStateChanged(firebaseAuth(), (next) => {
      if (!next) return router.replace("/login");
      setUser(next);
      load(next.uid);
    });
  }, [router, load]);

  const remove = async (id: string) => {
    if (!user || !window.confirm("Delete this project? This cannot be undone.")) return;
    try {
      // Remove the stored video first, so none is left behind without a project
      if (projects?.find((p) => p.id === id)?.hasVideo) await deleteVideo(id, await user.getIdToken());
      await deleteProject(user.uid, id);
      setProjects((list) => list?.filter((p) => p.id !== id) ?? null);
    } catch {
      setError("That project could not be deleted. Try again.");
    }
  };

  const download = async (id: string) => {
    if (!user) return;
    setError("");
    try {
      const { url } = await videoLink(id, await user.getIdToken());
      window.location.assign(url);
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  if (!firebaseReady) return <p className="p-10 text-center">Add your Firebase settings to .env.local, then restart the server.</p>;
  if (!user) return <p className="p-10 text-center text-muted">Loading…</p>;

  return (
    <MotionConfig reducedMotion="user">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
          <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
            <Play className="size-3.5 fill-current" />
          </span>
          ReClip
        </Link>
        <Link href="/settings" className="ml-auto text-sm font-semibold">Settings</Link>
        <button onClick={() => signOut(firebaseAuth())} className="text-sm font-semibold underline underline-offset-4">Sign out</button>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Your projects</h1>
            <p className="mt-2 break-all text-muted">{user.email}</p>
          </div>
          <Link href="/#start" className="flex items-center gap-2 rounded-lg bg-accent px-5 py-3 font-semibold hover:bg-accent-hover">
            <Plus className="size-4" /> New project
          </Link>
        </div>

        {error && (
          <div role="alert" className="mt-6 rounded-lg border border-red-700/40 bg-red-50 p-4 text-sm text-red-800">
            {error} <button onClick={() => load(user.uid)} className="font-semibold underline">Try again</button>
          </div>
        )}

        {projects === null ? (
          !error && <p className="mt-10 text-muted">Loading projects…</p>
        ) : projects.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-ink/25 p-10 text-center">
            <Film className="mx-auto size-8 text-brand" />
            <p className="mt-3 font-semibold">No saved projects yet</p>
            <p className="text-sm text-muted">Start with a video you like, then choose Save on the preview page.</p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p, i) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="rounded-2xl border border-line bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-xl font-bold">
                    Recreation{p.updatedAt ? `, ${p.updatedAt.toDate().toLocaleDateString()}` : ""}
                  </h2>
                  <button onClick={() => remove(p.id)} aria-label="Delete project" className="p-1 text-muted hover:text-red-700">
                    <Trash2 className="size-5" />
                  </button>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {p.photos} photos, {p.videos} video clips{p.hasMusic ? ", music" : ""}
                </p>
                {p.hasVideo ? (
                  <button onClick={() => download(p.id)} className="mt-3 block rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold">
                    Download video
                  </button>
                ) : (
                  <p className="mt-1 text-sm text-muted">No stored video.</p>
                )}
                <Link href={`/project/${p.id}`} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
                  Open project
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </main>
    </MotionConfig>
  );
}
