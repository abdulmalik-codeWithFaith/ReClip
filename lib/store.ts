import { create } from "zustand";

export type Kind = "media" | "audio";
export type Item = { id: string; file: File; url: string; section?: number };
export type Files = Record<Kind, Item[]>;

export const emptyFiles = (): Files => ({ media: [], audio: [] });
const revoke = (items: Item[]) => items.forEach((i) => URL.revokeObjectURL(i.url));

export type Edits = { texts: string[]; beatSync: boolean; watermark: string; clipSound: boolean; captions: string[] };
export const emptyEdits = (): Edits => ({ texts: [], beatSync: false, watermark: "", clipSound: true, captions: [] });

type State = {
  edits: Edits;
  setEdits: (projectId: string, change: Partial<Edits>) => void;
  projectId: string | null;
  files: Files;
  needed: number;
  renderId: string | null;
  add: (projectId: string, kind: Kind, items: Item[], max: number) => void;
  remove: (kind: Kind, id: string) => void;
  moveEarlier: (id: string) => void;
  started: (renderId: string, needed: number) => void;
};

// Lives in memory: it survives moving between pages, not a browser refresh.
export const useProject = create<State>((set) => ({
  projectId: null,
  files: emptyFiles(),
  edits: emptyEdits(),
  setEdits: (projectId, change) =>
    set((state) => {
      const same = state.projectId === projectId;
      if (!same) revoke(Object.values(state.files).flat());
      return {
        projectId,
        renderId: null,
        files: same ? state.files : emptyFiles(),
        edits: { ...(same ? state.edits : emptyEdits()), ...change },
      };
    }),
  needed: 0,
  renderId: null,
  add: (projectId, kind, items, max) =>
    set((state) => {
      const same = state.projectId === projectId;
      if (!same) revoke(Object.values(state.files).flat());
      const files = same ? state.files : emptyFiles();
      const all = [...files[kind], ...items];
      revoke(all.slice(max));
      return { projectId, renderId: null, edits: same ? state.edits : emptyEdits(), files: { ...files, [kind]: all.slice(0, max) } };
    }),
  remove: (kind, id) =>
    set((state) => {
      revoke(state.files[kind].filter((i) => i.id === id));
      return { renderId: null, files: { ...state.files, [kind]: state.files[kind].filter((i) => i.id !== id) } };
    }),
  // Swaps a picture with the one before it in the same part of the video
  moveEarlier: (id) =>
    set((state) => {
      const media = [...state.files.media];
      const at = media.findIndex((i) => i.id === id);
      let before = at - 1;
      while (before >= 0 && media[before].section !== media[at]?.section) before--;
      if (at < 0 || before < 0) return state;
      [media[before], media[at]] = [media[at], media[before]];
      return { renderId: null, files: { ...state.files, media } };
    }),
  started: (renderId, needed) => set({ renderId, needed }),
}));
