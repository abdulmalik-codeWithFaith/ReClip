"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { Download, Pause, Play, Save, X } from "lucide-react";
import { REQUIRED, useProject, type Kind } from "../../../lib/store";
import AuthForm from "../../../components/AuthForm";
import { firebaseAuth, firebaseReady } from "../../../lib/firebase";
import { saveProject } from "../../../lib/projects";

const PHOTO_MS = 2500;
const VIDEO_MS = 4000;

export default function PreviewPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <PreviewView />
    </Suspense>
  );
}

function PreviewView() {
  const { id } = useParams<{ id: string }>();
  const { projectId, files } = useProject();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [action, setAction] = useState<"save" | "download">("download");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  const hasFiles =
    projectId === id &&
    (Object.entries(REQUIRED) as [Kind, number][]).every(([kind, n]) => files[kind].length >= n);
  const clips = hasFiles ? [...files.photo, ...files.video] : [];
  const current = clips[index];
  const isPhoto = current?.file.type.startsWith("image/");
  const music = hasFiles ? files.audio[0] : undefined;

  // Move to the next clip while playing
  useEffect(() => {
    if (!playing || !current) return;
    const t = setTimeout(() => {
      if (index === clips.length - 1) {
        setPlaying(false);
        setIndex(0);
        if (audio.current) audio.current.currentTime = 0;
      } else setIndex(index + 1);
    }, isPhoto ? PHOTO_MS : VIDEO_MS);
    return () => clearTimeout(t);
  }, [playing, index, current, isPhoto, clips.length]);

  // Keep the music and the current video in step with the play button
  useEffect(() => {
    for (const el of [audio.current, video.current]) {
      if (playing) el?.play().catch(() => {});
      else el?.pause();
    }
  }, [playing, index]);

  const finish = async (next: "save" | "download") => {
    // TODO: download the rendered file once your backend produces one
    if (next === "download") return setNotice("You are signed in. Downloading will work once rendering is connected.");
    const uid = firebaseAuth().currentUser?.uid;
    if (!uid) return;
    setNotice("Saving…");
    try {
      await saveProject(uid, id, { photos: files.photo.length, videos: files.video.length, hasMusic: files.audio.length > 0 });
      setNotice("Project details saved. Your media files are not stored yet.");
    } catch {
      setNotice("Saving failed. Check that Firestore is created and its rules are published.");
    }
  };

  const ask = async (next: "save" | "download") => {
    setAction(next);
    setNotice("");
    if (firebaseReady) {
      await firebaseAuth().authStateReady();
      if (firebaseAuth().currentUser) return finish(next);
    }
    dialog.current?.showModal();
  };

  return (
    <MotionConfig reducedMotion="user">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
          <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
            <Play className="size-3.5 fill-current" />
          </span>
          ReClip
        </Link>
        <Link href={`/upload/${id}`} className="text-sm font-semibold underline underline-offset-4">Change materials</Link>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-20">
        {!current ? (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight">Nothing to preview yet</h1>
            <p className="mt-3 text-muted">Your selected files were cleared. Add them again to continue.</p>
            <Link href={`/upload/${id}`} className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 font-semibold">Add materials</Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Preview your video</h1>
            <p className="mt-2 text-muted">This stand-in plays your files in order. It has no edits applied until rendering is connected.</p>

            <div className="mx-auto mt-6 max-w-xs rounded-2xl bg-brand p-3 text-white">
              <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-ink">
                {isPhoto ? (
                  <motion.img key={current.id} src={current.url} alt={current.file.name} className="size-full object-cover"
                    initial={{ opacity: 0, scale: 1 }} animate={{ opacity: 1, scale: playing ? 1.12 : 1 }}
                    transition={{ opacity: { duration: 0.4 }, scale: { duration: PHOTO_MS / 1000 } }} />
                ) : (
                  <video key={current.id} ref={video} src={current.url} muted playsInline preload="auto" className="size-full object-cover" />
                )}
                <button onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"}
                  className="absolute bottom-3 left-3 grid size-12 place-items-center rounded-full bg-accent text-ink">
                  {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
                </button>
              </div>
              <div className="mt-3 flex gap-1">
                {clips.map((clip, i) => (
                  <button key={clip.id} onClick={() => setIndex(i)} aria-label={`Show clip ${i + 1}`} aria-current={i === index}
                    className="flex-1 py-2">
                    <span className={`block h-1.5 rounded-full ${i <= index ? "bg-accent" : "bg-white/25"}`} />
                  </button>
                ))}
              </div>
              {music && <audio ref={audio} src={music.url} />}
            </div>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={() => ask("download")} className="flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 font-semibold hover:bg-accent-hover">
                <Download className="size-4" /> Download video
              </button>
              <button onClick={() => ask("save")} className="flex items-center justify-center gap-2 rounded-lg border border-ink/25 px-5 py-3 font-semibold">
                <Save className="size-4" /> Save to my account
              </button>
            </div>
          </>
        )}

        <p role="status" className="mt-4 text-center text-sm">{notice}</p>

        <Link href="/dashboard" className="mt-2 block text-center text-sm font-semibold underline underline-offset-4">My projects</Link>

        <dialog ref={dialog} aria-labelledby="auth-title"
          className="m-auto w-[calc(100%-32px)] max-w-sm rounded-2xl bg-white p-6 text-ink backdrop:bg-ink/60">
          <div className="flex items-start justify-between gap-3">
            <h2 id="auth-title" className="font-display text-2xl font-bold">
              Sign in to {action} your video
            </h2>
            <button onClick={() => dialog.current?.close()} aria-label="Close" className="p-1"><X className="size-5" /></button>
          </div>
          <p className="mt-2 text-sm text-muted">Create a free account or sign in. Your project stays here while you do.</p>
          <div className="mt-5">
            <AuthForm onSuccess={() => { dialog.current?.close(); finish(action); }} />
          </div>
        </dialog>
      </main>
    </MotionConfig>
  );
}
