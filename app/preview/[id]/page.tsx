"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Download, Play, Save, X } from "lucide-react";
import { downloadVideo, getAnalysis, saveVideo, videoUrl } from "../../../lib/api";
import { useProject } from "../../../lib/store";
import AuthForm from "../../../components/AuthForm";
import { firebaseAuth, firebaseReady } from "../../../lib/firebase";
import { saveProject, type Project } from "../../../lib/projects";
import { sectionFacts, sectionName } from "../../../lib/sections";

export default function PreviewPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <PreviewView />
    </Suspense>
  );
}

function PreviewView() {
  const { id } = useParams<{ id: string }>();
  const { projectId, files, renderId } = useProject();
  const [action, setAction] = useState<"save" | "download">("download");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const src = projectId === id && renderId ? videoUrl(renderId) : "";

  const download = async () => {
    setNotice("Preparing your download…");
    try {
      const token = await firebaseAuth().currentUser?.getIdToken();
      if (!token || !renderId) throw new Error("Sign in to download your video.");
      const url = URL.createObjectURL(await downloadVideo(renderId, token));
      const link = document.createElement("a");
      link.href = url;
      link.download = "reclip-video.mp4";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setNotice("Download started.");
    } catch (error) {
      setNotice((error as Error).message);
    }
  };

  const finish = async (next: "save" | "download") => {
    if (next === "download") return download();
    const user = firebaseAuth().currentUser;
    if (!user || !renderId) return;
    setNotice("Saving your video…");
    try {
      await saveVideo(renderId, id, await user.getIdToken());
    } catch (error) {
      return setNotice((error as Error).message);
    }
    try {
      const photos = files.media.filter((i) => i.file.type.startsWith("image/")).length;
      // The blueprint is kept with the project so it can be read later. If the engine has forgotten it, save without.
      let blueprint: Project["blueprint"];
      try {
        const job = await getAnalysis(id);
        blueprint = job.status !== "done" ? undefined : job.result.blueprint.sections.map((s, i) => ({
          name: sectionName(s, i),
          time: `${s.start.toFixed(1)}s to ${s.end.toFixed(1)}s`,
          facts: sectionFacts(s),
        }));
      } catch {}
      await saveProject(user.uid, id, {
        photos, videos: files.media.length - photos, hasMusic: files.audio.length > 0, hasVideo: true,
        ...(blueprint ? { blueprint } : {}),
      });
      setNotice("Saved. Find it under My projects.");
    } catch {
      setNotice("Video stored, but the project list was not updated. Check your Firestore rules and press Save again.");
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
        {!src ? (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight">Nothing to preview yet</h1>
            <p className="mt-3 text-muted">Add your materials and generate a video first.</p>
            <Link href={`/upload/${id}`} className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 font-semibold">Add materials</Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Preview your video</h1>
            <p className="mt-2 text-muted">Shot lengths follow your reference, with the text and transitions you chose. This preview is low resolution; sign in to download the full version.</p>
            <video src={src} controls playsInline controlsList="nodownload"
              className="mx-auto mt-6 max-h-[70vh] w-full max-w-sm rounded-2xl bg-ink" />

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
