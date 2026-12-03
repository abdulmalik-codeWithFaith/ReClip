"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import Header from "../../../components/Header";
import { firebaseAuth, firebaseReady } from "../../../lib/firebase";
import { listProjects, type Project } from "../../../lib/projects";

// Sample data until the backend saves a real blueprint with each project
const BLUEPRINT = [
  ["0:00 to 0:03", "Slow zoom on the first photo"],
  ["0:03 to 0:05", "Cut on the beat"],
  ["0:05 to 0:09", "Title fades in"],
  ["0:09 to 0:16", "Two video clips with a cross-fade"],
];

export default function ProjectPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <ProjectView />
    </Suspense>
  );
}

function ProjectView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // undefined = loading, null = not found
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firebaseReady) return;
    return onAuthStateChanged(firebaseAuth(), async (user) => {
      if (!user) return router.replace("/login");
      try {
        setProject((await listProjects(user.uid)).find((p) => p.id === id) ?? null);
      } catch {
        setError("This project could not be loaded. Check your connection and Firestore rules.");
      }
    });
  }, [id, router]);

  const message = !firebaseReady
    ? "Add your Firebase settings to .env.local, then restart the server."
    : error || (project === undefined ? "Loading…" : project === null ? "Project not found." : "");

  return (
    <>
      <Header><Link href="/dashboard">My projects</Link></Header>
      <main className="mx-auto max-w-3xl px-5 pb-20">
        {message || !project ? (
          <p role="status" className="py-10 text-muted">{message}</p>
        ) : (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight">Project details</h1>
            <p className="mt-2 text-muted">
              {project.photos} photos, {project.videos} video clips{project.hasMusic ? ", music" : ""}.
              {project.updatedAt ? ` Saved ${project.updatedAt.toDate().toLocaleDateString()}.` : ""}
            </p>
            <h2 className="mt-8 font-display text-2xl font-bold">Editing blueprint</h2>
            <p className="text-sm text-muted">This is a sample. Real blueprints are not saved yet.</p>
            <ol className="mt-4 space-y-3">
              {BLUEPRINT.map(([time, step]) => (
                <li key={time} className="rounded-xl border border-line bg-white p-4">
                  <p className="font-semibold">{step}</p>
                  <p className="text-sm text-muted">{time}</p>
                </li>
              ))}
            </ol>
            <Link href={`/upload/${id}`} className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 font-semibold">Add files again</Link>
          </>
        )}
      </main>
    </>
  );
}
