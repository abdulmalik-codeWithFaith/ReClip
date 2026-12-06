"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { ArrowLeft, ArrowUp, Music, Plus, X } from "lucide-react";
import Header from "../../../components/Header";
import { getAnalysis, startRender, type Analysis } from "../../../lib/api";
import { sectionFacts, sectionName } from "../../../lib/sections";
import { emptyEdits, emptyFiles, useProject, type Item, type Kind } from "../../../lib/store";

const MEDIA = /\.(jpe?g|png|webp|mp4|mov|m4v|webm)$/i;
const AUDIO = /\.(mp3|m4a|wav)$/i;
const MAX_FILES = 60;
const isPhoto = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);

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
  const { projectId, files: stored, add, remove, moveEarlier, started, edits: storedEdits, setEdits } = useProject();
  const edits = projectId === id ? storedEdits : emptyEdits();
  const files = projectId === id ? stored : emptyFiles();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const mediaInput = useRef<HTMLInputElement>(null);
  const target = useRef(0); // the part of the video the file picker is filling
  const audioInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getAnalysis(id)
      .then((job) => (job.status === "done" ? setAnalysis(job.result) : setLoadError("The analysis is not finished yet.")))
      .catch((error: Error) => setLoadError(error.message));
  }, [id]);

  const sections = analysis?.blueprint.sections ?? [];
  const needed = sections.flatMap((s, i) => (s.kind === "end_card" ? [] : [i]));
  const inside = (i: number) => files.media.filter((item) => item.section === i);
  const room = (i: number) => (sections[i].kind === "montage" ? sections[i].shots.length : 1);
  const filled = needed.filter((i) => inside(i).length > 0).length;
  const ready = needed.length > 0 && filled === needed.length;

  const textFor = (i: number) => edits.texts[i] ?? "";
  const changeText = (i: number, value: string) => {
    const list = sections.map((_, n) => textFor(n));
    list[i] = value;
    setEdits(id, { texts: list });
  };

  const changeCaptions = (i: number, value: string) => {
    const list = sections.map((_, n) => edits.captions[n] ?? "");
    list[i] = value;
    setEdits(id, { captions: list });
  };

  const take = (kind: Kind, incoming: File[], section?: number) => {
    const problems: string[] = [];
    const accepted: Item[] = [];
    for (const file of incoming) {
      const maxMB = kind === "audio" ? 30 : isPhoto(file.name) ? 20 : 200;
      if (!(kind === "audio" ? AUDIO : MEDIA).test(file.name)) problems.push(`${file.name} is not a supported file type.`);
      else if (file.size > maxMB * 1024 * 1024) problems.push(`${file.name} is over ${maxMB} MB.`);
      else accepted.push({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file), section });
    }
    const free = kind === "audio" ? 1 - files.audio.length
      : Math.min(room(section!) - inside(section!).length, MAX_FILES - files.media.length);
    const kept = accepted.slice(0, Math.max(0, free));
    if (accepted.length > kept.length) problems.push(`${accepted.length - kept.length} extra file(s) not added.`);
    accepted.slice(kept.length).forEach((item) => URL.revokeObjectURL(item.url));
    add(id, kind, kept, kind === "audio" ? 1 : MAX_FILES);
    setErrors(problems);
  };

  const pick = (section: number) => {
    target.current = section;
    mediaInput.current?.click();
  };

  const generate = async () => {
    setBusy(true);
    setErrors([]);
    try {
      const render = await startRender(id, files.media.map((i) => i.file), files.audio[0]?.file, {
        texts: sections.map((_, i) => textFor(i)),
        slots: files.media.map((i) => i.section!),
        beatSync: edits.beatSync,
        watermark: edits.watermark,
        clipSound: edits.clipSound,
        captions: sections.map((_, i) => edits.captions[i] ?? ""),
      });
      started(render.id, needed.length);
      router.push(`/processing/${id}`);
    } catch (error) {
      setErrors([(error as Error).message]);
      setBusy(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <Header>
        <button onClick={() => router.back()} className="flex items-center gap-1">
          <ArrowLeft className="size-4" /> Back to blueprint
        </button>
      </Header>

      <main className="mx-auto max-w-3xl px-5 pb-44">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Add your materials</h1>

        {loadError ? (
          <div role="alert" className="mt-6 rounded-lg border border-red-700/40 bg-red-50 p-4 text-red-800">
            <p>{loadError}</p>
            <Link href="/" className="mt-2 inline-block font-semibold underline">Upload the reference video again</Link>
          </div>
        ) : !analysis ? (
          <p className="mt-6 text-muted">Loading your blueprint…</p>
        ) : (
          <>
            <p className="mt-2 text-muted">
              ReClip adds the cuts, colour and effects for you. You add the pictures and words.
            </p>

            {errors.length > 0 && (
              <ul role="alert" className="mt-5 rounded-lg border border-red-700/40 bg-red-50 px-4 py-3 text-sm text-red-800">
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}

            {sections.map((section, i) => {
              const items = inside(i);
              const name = sectionName(section, i);
              return (
                <section key={section.start} className="mt-5 rounded-2xl border border-line bg-white p-5"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); if (section.kind !== "end_card") take("media", Array.from(e.dataTransfer.files), i); }}>
                  <h2 className="font-display text-xl font-bold">
                    {name} <span className="text-base font-normal text-muted">{section.start.toFixed(1)}s to {section.end.toFixed(1)}s</span>
                  </h2>
                  <p className="mt-1 text-sm text-muted">{sectionFacts(section).join(". ")}</p>

                  {section.kind !== "end_card" && (
                    <>
                      <p className="mt-3 text-sm font-semibold">
                        {section.kind === "montage"
                          ? `Add up to ${room(i)} photos or clips. 6 or more different poses look best; fewer will repeat.`
                          : "Add one photo or clip. A video of you moving looks closest."}
                      </p>
                      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                        {items.map((item, n) => (
                          <li key={item.id} className="relative aspect-[3/4] overflow-hidden rounded-lg bg-brand">
                            {isPhoto(item.file.name)
                              ? <img src={item.url} alt={item.file.name} className="size-full object-cover" />
                              : <video src={item.url} muted playsInline preload="metadata" className="size-full object-cover" />}
                            <button onClick={() => remove("media", item.id)} aria-label={`Remove picture ${n + 1} from ${name}`}
                              className="absolute right-1 top-1 grid size-8 place-items-center rounded-full bg-white text-ink">
                              <X className="size-4" />
                            </button>
                            {n > 0 && (
                              <button onClick={() => moveEarlier(item.id)} aria-label={`Move picture ${n + 1} earlier in ${name}`}
                                className="absolute bottom-1 left-1 grid size-8 place-items-center rounded-full bg-white text-ink">
                                <ArrowUp className="size-4" />
                              </button>
                            )}
                          </li>
                        ))}
                        {items.length < room(i) && (
                          <li className="aspect-[3/4]">
                            <button onClick={() => pick(i)} aria-label={`Add to ${name}`}
                              className="grid size-full place-items-center rounded-lg border-2 border-dashed border-ink/25 text-muted">
                              <Plus className="size-7" />
                            </button>
                          </li>
                        )}
                      </ul>
                    </>
                  )}

                  {section.captions ? (
                    <label className="mt-3 block text-sm font-semibold">
                      Glowing captions, one per line
                      <textarea value={edits.captions[i] ?? ""} maxLength={600} rows={5} onChange={(e) => changeCaptions(i, e.target.value)}
                        placeholder={"we go post you\nsee how e fine\n@8.5 starts at 8.5 seconds"}
                        className="mt-1 w-full rounded-lg border border-ink/25 bg-white px-3 py-2 text-base font-normal" />
                      <span className="mt-1 block font-normal text-muted">
                        Lines share the time. To match speech, start a line with @ and the second, counted from the start of this part. Put *stars* around a word to make it red.
                      </span>
                    </label>
                  ) : (
                    <label className="mt-3 block text-sm font-semibold">
                      {section.kind === "end_card" ? "Your name" : section.banner ? "Title on the top strip" : "Text (optional)"}
                      <input value={textFor(i)} maxLength={section.kind === "end_card" ? 20 : 80} onChange={(e) => changeText(i, e.target.value)}
                        placeholder={section.kind === "end_card" ? "For example, ADA" : section.banner ? "POV: …" : ""}
                        className="mt-1 w-full rounded-lg border border-ink/25 bg-white px-3 py-2 text-base font-normal" />
                    </label>
                  )}
                </section>
              );
            })}

            <section className="mt-5 rounded-2xl border border-line bg-white p-5">
              <label className="block text-sm font-semibold">
                Small name at the bottom (optional)
                <input value={edits.watermark} maxLength={20} onChange={(e) => setEdits(id, { watermark: e.target.value })}
                  placeholder="Your own name or handle"
                  className="mt-1 w-full rounded-lg border border-ink/25 bg-white px-3 py-2 text-base font-normal" />
              </label>
              <label className="mt-4 flex items-center gap-3 text-sm font-semibold">
                <input type="checkbox" checked={edits.clipSound} onChange={(e) => setEdits(id, { clipSound: e.target.checked })} className="size-5 accent-brand" />
                Keep the sound of my clips (not in fast parts)
              </label>
            </section>

            <section className="mt-6 rounded-2xl border border-line bg-white p-5">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Music className="size-5 text-brand" /> Music (optional)</h2>
              <p className="mt-1 text-sm text-muted">MP3, M4A or WAV. Use music you have the right to use. </p>
              {files.audio[0] && (
                <label className="mt-3 flex items-center gap-3 text-sm font-semibold">
                  <input type="checkbox" checked={edits.beatSync} onChange={(e) => setEdits(id, { beatSync: e.target.checked })} className="size-5 accent-brand" />
                  Move cuts to my song&apos;s beat
                </label>
              )}
              {files.audio[0] ? (
                <p className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{files.audio[0].file.name}</span>
                  <button onClick={() => remove("audio", files.audio[0].id)} className="font-semibold underline">Remove</button>
                </p>
              ) : (
                <button onClick={() => audioInput.current?.click()} className="mt-3 rounded-lg border border-ink/25 px-4 py-2.5 text-sm font-semibold">
                  Add music
                </button>
              )}
            </section>

            <input ref={mediaInput} type="file" hidden multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.m4v,.webm"
              onChange={(e) => { take("media", Array.from(e.target.files ?? []), target.current); e.target.value = ""; }} />
            <input ref={audioInput} type="file" hidden accept=".mp3,.m4a,.wav"
              onChange={(e) => { take("audio", Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </>
        )}
      </main>

      {analysis && (
        <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-white">
          <div className="mx-auto max-w-3xl px-5 py-4">
            <div className="h-2 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full bg-brand" animate={{ width: `${(filled / Math.max(1, needed.length)) * 100}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm text-muted">{filled} of {needed.length} parts have pictures</p>
              <button disabled={!ready || busy} onClick={generate}
                className="rounded-lg bg-accent px-5 py-3 text-sm font-semibold hover:bg-accent-hover disabled:opacity-50">
                {busy ? "Uploading…" : "Generate video"}
              </button>
            </div>
          </div>
        </footer>
      )}
    </MotionConfig>
  );
}
