"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ArrowLeft, Check, Image as ImageIcon, Music, Play, Plus, Video, X } from "lucide-react";
import { emptyFiles, useProject, type Item } from "../../../lib/store";

// Sample requirements. Replace with the list returned by your backend for this project.
const GROUPS = [
  { key: "photo", title: "Photos", Icon: ImageIcon, need: 4, accept: "image/*", maxMB: 20, minSeconds: 0, required: true, hint: "Vertical photos work best. Up to 20 MB each." },
  { key: "video", title: "Video clips", Icon: Video, need: 2, accept: "video/*", maxMB: 200, minSeconds: 4, required: true, hint: "At least 4 seconds each. Up to 200 MB each." },
  { key: "audio", title: "Background music", Icon: Music, need: 1, accept: "audio/*", maxMB: 30, minSeconds: 0, required: false, hint: "Optional. Use music you have the right to use." },
] as const;

type Group = (typeof GROUPS)[number];

function duration(url: string) {
  return new Promise<number>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => resolve(v.duration);
    v.onerror = () => resolve(0);
    v.src = url;
  });
}

function Slots({ group, items, onAdd, onRemove }: {
  group: Group; items: Item[]; onAdd: (files: File[]) => void; onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const empty = group.need - items.length;

  return (
    <section
      className={`rounded-2xl border bg-white p-5 ${drag ? "border-brand ring-4 ring-brand/20" : "border-line"}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onAdd(Array.from(e.dataTransfer.files)); }}
    >
      <div className="flex items-center gap-3">
        <group.Icon className="size-6 text-brand" />
        <h2 className="flex-1 font-display text-xl font-bold">{group.title}</h2>
        <span className="flex items-center gap-1 text-sm text-muted">
          {empty === 0 && <Check className="size-4 text-brand" />}
          {items.length} of {group.need}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">{group.hint}</p>

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <AnimatePresence>
          {items.map((item) => (
            <motion.li key={item.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
              className="relative aspect-square overflow-hidden rounded-lg bg-brand text-white">
              {group.key === "photo" && <img src={item.url} alt={item.file.name} className="size-full object-cover" />}
              {group.key === "video" && <video src={item.url} muted playsInline preload="metadata" className="size-full object-cover" />}
              {group.key === "audio" && <Music className="absolute inset-0 m-auto size-8" />}
              <span className="absolute inset-x-0 bottom-0 truncate bg-ink/70 px-2 py-1 text-xs">{item.file.name}</span>
              <button onClick={() => onRemove(item.id)} aria-label={`Remove ${item.file.name}`}
                className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-white text-ink">
                <X className="size-4" />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`}>
            <button onClick={() => input.current?.click()} aria-label={`Add ${group.title}`}
              className="grid aspect-square w-full place-items-center rounded-lg border-2 border-dashed border-ink/25 text-muted hover:border-brand hover:text-brand">
              <Plus className="size-7" />
            </button>
          </li>
        ))}
      </ul>

      <input ref={input} type="file" hidden accept={group.accept} multiple={group.need > 1}
        onChange={(e) => { onAdd(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    </section>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <UploadView />
    </Suspense>
  );
}

function UploadView() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { projectId, files: stored, add: save, remove } = useProject();
  const files = projectId === id ? stored : emptyFiles();
  const [errors, setErrors] = useState<string[]>([]);

  const add = async (group: Group, incoming: File[]) => {
    const problems: string[] = [];
    const accepted: Item[] = [];
    for (const file of incoming) {
      if (!file.type.startsWith(group.accept.replace("*", ""))) { problems.push(`${file.name} is the wrong file type.`); continue; }
      if (file.size > group.maxMB * 1024 * 1024) { problems.push(`${file.name} is over ${group.maxMB} MB.`); continue; }
      const url = URL.createObjectURL(file);
      if (group.minSeconds && (await duration(url)) < group.minSeconds) {
        URL.revokeObjectURL(url);
        problems.push(`${file.name} must be a readable video of at least ${group.minSeconds} seconds.`);
        continue;
      }
      accepted.push({ id: crypto.randomUUID(), file, url });
    }
    // Read the latest count, in case other files were added while checking
    const state = useProject.getState();
    const have = state.projectId === id ? state.files[group.key].length : 0;
    const extra = accepted.length - (group.need - have);
    save(id, group.key, accepted, group.need);
    if (extra > 0) problems.push(`Only ${group.need} allowed in ${group.title}. ${extra} not added.`);
    setErrors(problems);
  };

  const required = GROUPS.filter((g) => g.required);
  const total = required.reduce((n, g) => n + g.need, 0);
  const added = required.reduce((n, g) => n + files[g.key].length, 0);
  const ready = added === total;

  return (
    <MotionConfig reducedMotion="user">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
          <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
            <Play className="size-3.5 fill-current" />
          </span>
          ReClip
        </Link>
        <button onClick={() => router.back()} className="flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft className="size-4" /> Back to blueprint
        </button>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-44">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Add your materials</h1>
        <p className="mt-2 text-muted">No account needed. Your files stay on this device until uploading is connected.</p>

        {errors.length > 0 && (
          <ul role="alert" className="mt-5 rounded-lg border border-red-700/40 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        )}

        <div className="mt-6 space-y-4">
          {GROUPS.map((group) => (
            <Slots key={group.key} group={group} items={files[group.key]}
              onAdd={(f) => add(group, f)} onRemove={(itemId) => remove(group.key, itemId)} />
          ))}
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-white">
        <div className="mx-auto max-w-3xl px-5 py-4">
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full bg-brand" animate={{ width: `${(added / total) * 100}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted">
              {ready ? "All required files added." : `${added} of ${total} required files added`}
            </p>
            {/* TODO: upload the files and start the render job before navigating */}
            <button disabled={!ready} onClick={() => router.push(`/processing/${id}`)}
              className="rounded-lg bg-accent px-5 py-3 text-sm font-semibold hover:bg-accent-hover disabled:opacity-50">
              Generate video
            </button>
          </div>
        </div>
      </footer>
    </MotionConfig>
  );
}
