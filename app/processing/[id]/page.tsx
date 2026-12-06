"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { LoaderCircle } from "lucide-react";
import Header from "../../../components/Header";
import { getRender, type RenderStatus } from "../../../lib/api";
import { useProject } from "../../../lib/store";

export default function ProcessingPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <ProcessingView />
    </Suspense>
  );
}

function ProcessingView() {
  const { id } = useParams<{ id: string }>();
  const { projectId, renderId } = useProject();
  const current = projectId === id ? renderId : null;
  const [render, setRender] = useState<RenderStatus | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!current) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    setRender(null);
    setProblem("");
    const poll = async () => {
      try {
        const next = await getRender(current);
        if (stopped) return;
        setRender(next);
        if (next.status === "queued" || next.status === "processing") timer = setTimeout(poll, 1500);
      } catch (error) {
        if (!stopped) setProblem((error as Error).message);
      }
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [current]);

  const failure = render?.status === "failed" ? render.error : problem;
  const done = render?.status === "done";
  const percent = done ? 100 : render ? Math.round((render.done / render.total) * 100) : 0;
  const step = !render || render.status === "queued" ? "Waiting to start…"
    : render.done >= render.total ? "Finishing the video…"
    : `Editing your video… ${percent}%`;

  return (
    <MotionConfig reducedMotion="user">
      <Header />
      <main className="mx-auto max-w-3xl px-5 pb-20">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
          {!current ? "Nothing is rendering" : done ? "Your video is ready" : failure ? "Your video was not made" : "Making your video"}
        </h1>

        {!current ? (
          <p className="mt-3 text-muted">Add your materials to start.</p>
        ) : failure ? (
          <p role="alert" className="mt-5 rounded-lg border border-red-700/40 bg-red-50 p-4 text-red-800">{failure}</p>
        ) : (
          <section className="mt-6 rounded-2xl bg-brand p-6 text-white md:p-8" aria-live="polite">
            <p className="flex items-center gap-3">
              {!done && <LoaderCircle className="size-5 animate-spin text-accent" />}
              {done ? "Finished." : step}
            </p>
            <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
              className="mt-4 h-2 overflow-hidden rounded-full bg-white/15">
              <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: `${percent}%` }} />
            </div>
          </section>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-4">
          {done && <Link href={`/preview/${id}`} className="rounded-lg bg-accent px-5 py-3 font-semibold hover:bg-accent-hover">Watch preview</Link>}
          <Link href={`/upload/${id}`} className="font-semibold underline underline-offset-4">Change materials</Link>
        </div>
      </main>
    </MotionConfig>
  );
}
