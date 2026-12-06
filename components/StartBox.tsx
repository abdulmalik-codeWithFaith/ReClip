"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { startAnalysis } from "../lib/api";

const BTN =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-3 text-sm font-semibold transition-colors";
const PRIMARY = `${BTN} bg-accent text-ink hover:bg-accent-hover`;
const GHOST = `${BTN} border border-ink/25 hover:bg-ink/5`;
const MUTED = "text-muted";

export default function StartBox({ id, mode = "learn" }: { id: string; mode?: "learn" | "create" }) {
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState(false);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const say = (text: string, isError = false) => {
    setMsg(text);
    setError(isError);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    say("Links are not supported yet. Download your own copy and upload the file.", true);
  };

  const takeFile = async (file?: File) => {
    if (!file || busy) return;
    if (!/\.(mp4|mov|m4v|webm)$/i.test(file.name)) return say("Upload an MP4, MOV, M4V or WebM video.", true);
    if (file.size > 100 * 1024 * 1024) return say("Videos must be 100 MB or smaller.", true);
    setBusy(true);
    say("Uploading your video…");
    try {
      const { id: jobId } = await startAnalysis(file);
      router.push(`/analyze/${jobId}?mode=${mode}&source=${encodeURIComponent(file.name)}`);
      say("");
    } catch (problem) {
      say((problem as Error).message, true);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div
      id={id}
      className={`w-full max-w-lg rounded-2xl border bg-white p-4 text-left text-ink transition ${drag ? "border-brand ring-4 ring-brand/20" : "border-line"}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); takeFile(e.dataTransfer.files[0]); }}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url" value={link} onChange={(e) => setLink(e.target.value)}
          placeholder="Paste a video link…" aria-label="Video link"
          className="min-w-0 rounded-lg border border-ink/25 bg-white px-4 py-3 sm:flex-1"
        />
        <button type="submit" disabled={busy} className={PRIMARY}>Start</button>
      </form>
      <div className={`my-3 flex items-center gap-3 text-xs ${MUTED}`}>
        <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" disabled={busy} className={`${GHOST} w-full disabled:opacity-50`} onClick={() => fileRef.current?.click()}>
        <Upload className="size-4" /> {busy ? "Uploading…" : "Upload a video"}
      </button>
      <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
      <p role="status" className={`mt-3 text-center text-sm ${error ? "text-red-700" : MUTED}`}>
        {msg || "No account needed. Videos may be analysed with Google Gemini."}
      </p>
    </div>
  );
}
