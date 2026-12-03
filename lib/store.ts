import { create } from "zustand";

export type Kind = "photo" | "video" | "audio";
export type Item = { id: string; file: File; url: string };
export type Files = Record<Kind, Item[]>;

export const REQUIRED: Partial<Record<Kind, number>> = { photo: 4, video: 2 };
export const emptyFiles = (): Files => ({ photo: [], video: [], audio: [] });
const revoke = (items: Item[]) => items.forEach((i) => URL.revokeObjectURL(i.url));

type State = {
  projectId: string | null;
  files: Files;
  add: (projectId: string, kind: Kind, items: Item[], max: number) => void;
  remove: (kind: Kind, id: string) => void;
};

// Lives in memory: it survives moving between pages, not a browser refresh.
export const useProject = create<State>((set) => ({
  projectId: null,
  files: emptyFiles(),
  add: (projectId, kind, items, max) =>
    set((state) => {
      const same = state.projectId === projectId;
      if (!same) revoke(Object.values(state.files).flat());
      const files = same ? state.files : emptyFiles();
      const all = [...files[kind], ...items];
      revoke(all.slice(max));
      return { projectId, files: { ...files, [kind]: all.slice(0, max) } };
    }),
  remove: (kind, id) =>
    set((state) => {
      revoke(state.files[kind].filter((i) => i.id === id));
      return { files: { ...state.files, [kind]: state.files[kind].filter((i) => i.id !== id) } };
    }),
}));
