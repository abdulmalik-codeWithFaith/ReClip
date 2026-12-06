const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Shot = {
  number: number;
  visual: string;
  transition_out: string;
  motion: string;
  text_on_screen: string;
  text_style: string;
  how_to: string;
};

export type Section = {
  kind: "clip" | "montage" | "end_card";
  start: number;
  end: number;
  shots: { start: number; end: number; enter: "cut" | "tear" | "flash" | "blur" | "spin"; fringe?: number }[];
  mono?: [number, number][];
  look: { light: number[]; tint: number[]; chroma: number } | null;
  streaks: number;
  banner: { height: number; from: number; full: number; until: number } | null;
  title?: { at: number | null };
  captions: { y: number; from: number } | null;
};

export type Analysis = {
  blueprint: { sections: Section[]; flashes: number[] };
  duration: number;
  width: number;
  height: number;
  scenes: { start: number; end: number }[];
  audio: { has_audio: boolean; tempo: number | null; beats: number[] };
  ai?: { summary: string; shots: Shot[] } | null;
  ai_error?: string;
};

export type Job =
  | { status: "queued" | "processing" }
  | { status: "done"; result: Analysis }
  | { status: "failed"; error: string };

const OFFLINE = "Cannot reach the ReClip engine. Check that it is running on port 8000.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, init);
  } catch {
    throw new Error(OFFLINE);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(typeof body?.detail === "string" ? body.detail : "The engine returned an error.");
  }
  return body as T;
}

export function startAnalysis(file: File) {
  const form = new FormData();
  form.append("file", file);
  return request<{ id: string }>("/analyses", { method: "POST", body: form });
}

export const getAnalysis = (id: string) =>
  request<Job>(`/analyses/${encodeURIComponent(id)}`, { cache: "no-store" });

export type RenderStatus = {
  status: "queued" | "processing" | "done" | "failed";
  done: number;
  total: number;
  error?: string;
};

export function startRender(
  analysisId: string,
  media: File[],
  music: File | undefined,
  edits: { texts: string[]; slots: number[]; beatSync: boolean; watermark: string; clipSound: boolean; captions: string[] },
) {
  const form = new FormData();
  form.append("analysis_id", analysisId);
  media.forEach((file) => form.append("files", file));
  if (music) form.append("music", music);
  form.append("texts", JSON.stringify(edits.texts));
  form.append("slots", JSON.stringify(edits.slots));
  form.append("captions", JSON.stringify(edits.captions));
  form.append("watermark", edits.watermark.trim());
  form.append("clip_sound", String(edits.clipSound));
  form.append("beat_sync", String(edits.beatSync && Boolean(music)));
  return request<{ id: string }>("/renders", { method: "POST", body: form });
}

export const getRender = (id: string) =>
  request<RenderStatus>(`/renders/${encodeURIComponent(id)}`, { cache: "no-store" });

export const videoUrl = (id: string) => `${API}/renders/${encodeURIComponent(id)}/video`;

// Full quality. The engine checks the Firebase token before sending it.
export async function downloadVideo(id: string, token: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${API}/renders/${encodeURIComponent(id)}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error(OFFLINE);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "Download failed.");
  }
  return response.blob();
}

// Saved videos (Cloudflare R2). The engine checks the Firebase token on each call.
async function authed<T>(path: string, token: string, method = "GET") {
  return request<T>(path, { method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
}

export const saveVideo = (renderId: string, projectId: string, token: string) =>
  authed(`/renders/${encodeURIComponent(renderId)}/save?project_id=${encodeURIComponent(projectId)}`, token, "POST");

export const videoLink = (projectId: string, token: string) =>
  authed<{ url: string }>(`/library/${encodeURIComponent(projectId)}/link`, token);

export const deleteVideo = (projectId: string, token: string) =>
  authed(`/library/${encodeURIComponent(projectId)}`, token, "DELETE");
