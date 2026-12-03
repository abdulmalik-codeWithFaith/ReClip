"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { Check, LoaderCircle, Play } from "lucide-react";
import { REQUIRED, useProject, type Kind } from "../../../lib/store";

const STAGES = ["Preparing your files", "Placing clips in order", "Adding transitions and text", "Syncing to the music", "Exporting the video"];

export default function ProcessingPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <ProcessingView />
    </Suspense>
  );
}

function ProcessingView() {
  const { id } = useParams<{ id: string }>();
  const { projectId, files } = useProject();
  const [stage, setStage] = useState(0);

  const hasFiles =
    projectId === id &&
    (Object.entries(REQUIRED) as [Kind, number][]).every(([kind, n]) => files[kind].length >= n);
  const done = stage >= STAGES.length;
  const percent = Math.round((stage / STAGES.length) * 100);

  // Simulated render. Replace with the job status from your Celery worker.
  useEffect(() => {
    if (!hasFiles || done) return;
    const t = setTimeout(() => setStage((s) => s + 1), 1600);
    return () => clearTimeout(t);
  }, [hasFiles, stage, done]);

  const photos = hasFiles ? [...files.photo, ...files.video] : [];

  return (
    <MotionConfig reducedMotion="user">
      <header className="mx-auto max-w-3xl px-5 py-5">
        <Link href="/" className="flex w-fit items-center gap-2 text-lg font-extrabold">
          <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
            <Play className="size-3.5 fill-current" />
          </span>
          ReClip
        </Link>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-20">
        {!hasFiles ? (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight">Your files are not here</h1>
            <p className="mt-3 text-muted">Refreshing or opening this page directly clears the selected files. Add them again to continue.</p>
            <Link href={`/upload/${id}`} className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 font-semibold">Add materials</Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
              {done ? "Processing finished" : "Making your video"}
            </h1>
            <p className="mt-2 text-muted">This is a simulation. No video is rendered until the backend is connected.</p>

            <section className="mt-6 rounded-2xl bg-brand p-6 text-white md:p-8">
              <ul className="grid grid-cols-6 gap-2" aria-label="Your materials">
                {photos.map((item, i) => (
                  <motion.li key={item.id} className="aspect-[3/4] overflow-hidden rounded-md bg-white/10"
                    animate={{ opacity: done || i <= stage ? 1 : 0.3 }}>
                    {item.file.type.startsWith("image/")
                      ? <img src={item.url} alt={item.file.name} className="size-full object-cover" />
                      : <video src={item.url} muted playsInline preload="metadata" className="size-full object-cover" />}
                  </motion.li>
                ))}
              </ul>

              <div className="mt-6 flex items-center gap-3">
                <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
                  className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                  <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: `${percent}%` }} />
                </div>
                <span className="w-10 text-right text-sm">{percent}%</span>
              </div>

              <ul className="mt-6 space-y-4" aria-live="polite">
                {STAGES.map((name, i) => (
                  <li key={name} className={`flex items-center gap-3 ${i > stage ? "opacity-45" : ""}`}>
                    {i < stage ? <Check className="size-5 text-accent" />
                      : i === stage ? <LoaderCircle className="size-5 animate-spin" />
                      : <span className="mx-1.5 size-2 rounded-full bg-white" />}
                    {name}
                  </li>
                ))}
              </ul>
            </section>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              {done && <Link href={`/preview/${id}`} className="rounded-lg bg-accent px-5 py-3 font-semibold hover:bg-accent-hover">Watch preview</Link>}
              <Link href={`/upload/${id}`} className="font-semibold underline underline-offset-4">
                {done ? "Change materials" : "Cancel and change materials"}
              </Link>
            </div>
          </>
        )}
      </main>
    </MotionConfig>
  );
}
