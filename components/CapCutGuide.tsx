"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check } from "lucide-react";
import type { Analysis } from "../lib/api";
import { capcutLessons } from "../lib/capcut";

export default function CapCutGuide({ analysis }: { analysis: Analysis }) {
  const lessons = capcutLessons(analysis);
  const [index, setIndex] = useState(0);
  const [ticked, setTicked] = useState<string[]>([]);
  const lesson = lessons[index];
  const last = index === lessons.length - 1;

  const go = (next: number) => {
    setIndex(next);
    document.getElementById("guide")?.scrollIntoView({ block: "start" });
  };

  const toggle = (key: string) =>
    setTicked((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));

  return (
    <section id="guide" className="mt-5 scroll-mt-4 rounded-2xl border border-line bg-white p-5">
      <div className="h-2 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full bg-brand" animate={{ width: `${((index + 1) / lessons.length) * 100}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">Lesson {index + 1} of {lessons.length}, in CapCut on your phone</p>
      <h2 className="mt-3 font-display text-3xl font-bold" aria-live="polite">{lesson.title}</h2>

      <ol className="mt-4 space-y-2">
        {lesson.steps.map((step, i) => {
          const key = `${index}-${i}`;
          const done = ticked.includes(key);
          return (
            <li key={key}>
              <button onClick={() => toggle(key)} aria-pressed={done}
                className={`flex w-full gap-3 rounded-xl border p-3 text-left ${done ? "border-brand bg-brand/5" : "border-line"}`}>
                <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-brand text-white" : "bg-line"}`}>
                  {done ? <Check className="size-4" /> : i + 1}
                </span>
                <span>{step}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 rounded-xl border border-accent bg-accent/15 p-3"><strong>Check: </strong>{lesson.check}</p>

      <div className="mt-5 flex justify-between gap-3">
        <button onClick={() => go(index - 1)} disabled={index === 0}
          className="flex items-center gap-1 rounded-lg border border-ink/25 px-4 py-3 font-semibold disabled:opacity-40">
          <ArrowLeft className="size-4" /> Back
        </button>
        <button onClick={() => go(last ? 0 : index + 1)} className="rounded-lg bg-accent px-5 py-3 font-semibold hover:bg-accent-hover">
          {last ? "Start again" : "I did it, next"}
        </button>
      </div>
    </section>
  );
}
