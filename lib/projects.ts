import {
  collection, deleteDoc, doc, getDocs, getFirestore, orderBy, query, serverTimestamp, setDoc, Timestamp,
} from "firebase/firestore";
import { firebaseAuth } from "./firebase";

export type Project = {
  id: string; photos: number; videos: number; hasMusic: boolean; hasVideo?: boolean; blueprint?: { name: string; time: string; facts: string[] }[]; updatedAt: Timestamp | null;
};

const db = () => getFirestore(firebaseAuth().app);
const projectsOf = (uid: string) => collection(db(), "users", uid, "projects");

// Saves the project details. The finished video is stored separately by the engine in R2.
export function saveProject(uid: string, id: string, data: Pick<Project, "photos" | "videos" | "hasMusic" | "hasVideo" | "blueprint">) {
  return setDoc(doc(projectsOf(uid), id), { ...data, updatedAt: serverTimestamp() });
}

export async function listProjects(uid: string): Promise<Project[]> {
  const result = await getDocs(query(projectsOf(uid), orderBy("updatedAt", "desc")));
  return result.docs.map((d) => ({ ...(d.data() as Omit<Project, "id">), id: d.id }));
}

export function deleteProject(uid: string, id: string) {
  return deleteDoc(doc(projectsOf(uid), id));
}
