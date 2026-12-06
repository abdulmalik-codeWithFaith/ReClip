"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { Image as ImageIcon, LoaderCircle, Music, Play } from "lucide-react";
import CapCutGuide from "../../../components/CapCutGuide";
import { getAnalysis, type Job } from "../../../lib/api";
import { sectionFacts, sectionName } from "../../../lib/sections";

export default function AnalyzeView() {
  const params = useSearchParams();
  const { id } = useParams<{ id: string }>();
  const source = params.get("source") ?? "your video";
  const [job, setJob] = useState<Job | null>(null);
  const [problem, setProblem] = useState("");
  const [mode, setMode] = useState<"learn" | "create">(params.get("mode") === "create" ? "create" : "learn");

  // Ask the engine for the job status until it finishes
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await getAnalysis(id);
        if (stopped) return;
        setProblem("");
        setJob(next);
        if (next.status === "queued" || next.status === "processing") timer = setTimeout(poll, 1500);
      } catch (error) {
        if (!stopped) setProblem((error as Error).message);
      }
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id]);

  const result = job?.status === "done" ? job.result : null;
  const failure = job?.status === "failed" ? job.error : problem;
  const percent = (seconds: number) => (result ? `${(seconds / result.duration) * 100}%` : "0%");

  return (
    <MotionConfig reducedMotion="user">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
          <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
            <Play className="size-3.5 fill-current" />
          </span>
          ReClip
        </Link>
        <Link href="/" className="text-sm font-semibold underline underline-offset-4">Try another video</Link>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-24">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
          {result ? "Your editing blueprint" : failure ? "Analysis did not finish" : "Analysing your video"}
        </h1>
        <p className="mt-2 break-all text-muted">{source}</p>

        {failure ? (
          <div role="alert" className="mt-8 rounded-2xl border border-red-700/40 bg-red-50 p-6 text-red-800">
            <p>{failure}</p>
            <Link href="/" className="mt-3 inline-block font-semibold underline">Upload the video again</Link>
          </div>
        ) : !result ? (
          <section className="mt-8 flex items-center gap-3 rounded-2xl bg-brand p-6 text-white md:p-8" aria-live="polite">
            <LoaderCircle className="size-6 animate-spin text-accent" />
            {job?.status === "queued" ? "Waiting to start…" : "Studying your video. This can take a minute or two…"}
          </section>
        ) : (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <p className="mt-4 text-sm text-muted">
              {result.duration} seconds, {result.width}×{result.height}, {result.scenes.length} shots
              {result.audio.tempo ? `, about ${Math.round(result.audio.tempo)} BPM` : result.audio.has_audio ? ", no steady beat found" : ", no sound"}.
            </p>
            {result.ai ? (
              <p className="mt-3">{result.ai.summary} <span className="text-sm text-muted">Described by AI, so check it against your video.</span></p>
            ) : (
              <p className="mt-3 rounded-lg border border-accent bg-accent/15 px-4 py-3 text-sm">
                {result.ai_error ?? "Transitions, text and effects are not detected yet."}
              </p>
            )}

            <section className="mt-4 space-y-3 rounded-2xl bg-brand p-5 text-white" aria-label="Timeline of your video">
              <div className="flex items-center gap-3 text-sm">
                <span className="w-12">Shots</span>
                <div className="relative h-8 flex-1">
                  {result.scenes.map((scene, i) => (
                    <motion.span key={scene.start} title={`Shot ${i + 1}`}
                      className="absolute inset-y-0 origin-left rounded border-r-2 border-brand bg-chain/60"
                      style={{ left: percent(scene.start), width: percent(scene.end - scene.start) }}
                      initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: Math.min(i * 0.02, 0.6) }} />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="w-12">Beats</span>
                <div className="relative h-6 flex-1">
                  {result.audio.beats.map((beat) => (
                    <span key={beat} className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: percent(beat) }} />
                  ))}
                </div>
              </div>
            </section>

            <div className="mt-8 grid grid-cols-2 gap-1 rounded-xl border border-line bg-white p-1" role="group" aria-label="Choose mode">
              {([["learn", "Learn to recreate"], ["create", "Create it for me"]] as const).map(([key, label]) => (
                <button key={key} onClick={() => setMode(key)} aria-pressed={mode === key}
                  className={`rounded-lg py-3 text-sm font-semibold ${mode === key ? "bg-brand text-white" : "text-muted"}`}>
                  {label}
                </button>
              ))}
            </div>

            {mode === "learn" ? (
              <CapCutGuide analysis={result} />
            ) : (
              <section className="mt-5">
                <h2 className="font-display text-2xl font-bold">What you need to add</h2>
                <ul className="mt-4 grid gap-3 md:grid-cols-2">
                  {result.blueprint.sections.map((section, i) => (
                    <li key={section.start} className="rounded-xl border border-line bg-white p-5">
                      <ImageIcon className="size-6 text-brand" />
                      <p className="mt-3 font-semibold">
                        {sectionName(section, i)}: {section.kind === "end_card" ? "just your name" : section.kind === "montage" ? "several photos or clips" : "one photo or clip"}
                      </p>
                      <p className="text-sm text-muted">{sectionFacts(section).join(". ") || `${(section.end - section.start).toFixed(1)} seconds`}</p>
                    </li>
                  ))}
                  <li className="rounded-xl border border-line bg-white p-5">
                    <Music className="size-6 text-brand" />
                    <p className="mt-3 font-semibold">Background music</p>
                    <p className="text-sm text-muted">Optional. Use music you have the right to use</p>
                  </li>
                </ul>
                <Link href={`/upload/${id}`} className="mt-5 block w-full rounded-lg bg-accent px-5 py-3 text-center font-semibold hover:bg-accent-hover sm:inline-block sm:w-auto">
                  Add materials
                </Link>
              </section>
            )}
          </motion.div>
        )}
      </main>
    </MotionConfig>
  );
}
