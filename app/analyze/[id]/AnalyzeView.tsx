"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Check, ChevronDown, Image as ImageIcon, LoaderCircle, Music, Play, Video } from "lucide-react";

const STAGES = ["Reading your video", "Finding cuts and scenes", "Looking for text and effects", "Matching beats", "Writing the blueprint"];

// Sample data. Replace with the blueprint returned by your FastAPI backend.
const TRACKS = [
  { label: "Clips", parts: [3, 2, 2, 3, 2, 4] },
  { label: "Text", parts: [3, 5, 8] },
  { label: "Beats", parts: [1, 1, 1, 1, 1, 1, 1, 1] },
];

const LESSON = [
  { time: "0:00 to 0:03", title: "Open on a slow zoom", text: "Place your first photo and enlarge it gradually from 100% to 115%." },
  { time: "0:03 to 0:05", title: "Cut on the beat", text: "Add a marker where the drum hits, then start the next photo exactly there." },
  { time: "0:05 to 0:09", title: "Add the title", text: "Type your title in a bold font and fade it in over half a second." },
  { time: "0:09 to 0:16", title: "Finish with two video clips", text: "Join the clips with a short cross-fade and fade the music out at the end." },
];

const MATERIALS = [
  { Icon: ImageIcon, name: "4 photos", note: "Vertical photos work best" },
  { Icon: Video, name: "2 video clips", note: "At least 4 seconds each" },
  { Icon: Music, name: "Background music", note: "Optional. Use music you have the right to use" },
];

export default function AnalyzeView() {
  const params = useSearchParams();
  const { id } = useParams<{ id: string }>();
  const source = params.get("source") ?? "your video";
  const [stage, setStage] = useState(0);
  const [mode, setMode] = useState<"learn" | "create">(params.get("mode") === "create" ? "create" : "learn");
  const [open, setOpen] = useState(0);
  const done = stage >= STAGES.length;

  // Simulated progress. Replace with polling or a websocket for the job status.
  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setStage((s) => s + 1), 1100);
    return () => clearTimeout(t);
  }, [stage, done]);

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
          {done ? "Your editing blueprint" : "Analysing your video"}
        </h1>
        <p className="mt-2 break-all text-muted">{source}</p>

        {!done ? (
          <section className="mt-8 rounded-2xl bg-brand p-6 text-white md:p-8">
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              <motion.div className="h-full bg-accent" animate={{ width: `${(stage / STAGES.length) * 100}%` }} />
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
        ) : (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <p role="status" className="mt-4 rounded-lg border border-accent bg-accent/15 px-4 py-3 text-sm">
              Sample results. These will reflect your video once the analysis backend is connected.
            </p>

            <section className="mt-6 space-y-2 rounded-2xl bg-brand p-5 text-white" aria-label="Sample timeline">
              {TRACKS.map((track) => (
                <div key={track.label} className="flex items-center gap-3 text-sm">
                  <span className="w-12">{track.label}</span>
                  <div className="flex h-7 flex-1 gap-1">
                    {track.parts.map((p, i) => (
                      <motion.span key={i} className="origin-left rounded bg-chain/60" style={{ flexGrow: p }}
                        initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: i * 0.08 }} />
                    ))}
                  </div>
                </div>
              ))}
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
              <ol className="mt-5 space-y-3">
                {LESSON.map((step, i) => (
                  <li key={step.title} className="rounded-xl border border-line bg-white">
                    <button className="flex w-full items-center gap-4 p-4 text-left" aria-expanded={open === i}
                      onClick={() => setOpen(open === i ? -1 : i)}>
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
                      <span className="flex-1">
                        <span className="block font-semibold">{step.title}</span>
                        <span className="text-sm text-muted">{step.time}</span>
                      </span>
                      <ChevronDown className={`size-5 transition ${open === i ? "rotate-180" : ""}`} />
                    </button>
                    <AnimatePresence initial={false}>
                      {open === i && (
                        <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                          <p className="px-4 pb-4 text-muted sm:pl-16">{step.text}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                ))}
              </ol>
            ) : (
              <section className="mt-5">
                <h2 className="font-display text-2xl font-bold">What you need to add</h2>
                <ul className="mt-4 grid gap-3 md:grid-cols-3">
                  {MATERIALS.map(({ Icon, name, note }) => (
                    <li key={name} className="rounded-xl border border-line bg-white p-5">
                      <Icon className="size-6 text-brand" />
                      <p className="mt-3 font-semibold">{name}</p>
                      <p className="text-sm text-muted">{note}</p>
                    </li>
                  ))}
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
