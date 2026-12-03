import {
  collection, deleteDoc, doc, getDocs, getFirestore, orderBy, query, serverTimestamp, setDoc, Timestamp,
} from "firebase/firestore";
import { firebaseAuth } from "./firebase";

export type Project = {
  id: string; photos: number; videos: number; hasMusic: boolean; updatedAt: Timestamp | null;
};

const db = () => getFirestore(firebaseAuth().app);
const projectsOf = (uid: string) => collection(db(), "users", uid, "projects");

// Saves the project details only. The media files need Cloudflare R2 and your backend.
export function saveProject(uid: string, id: string, data: Pick<Project, "photos" | "videos" | "hasMusic">) {
  return setDoc(doc(projectsOf(uid), id), { ...data, updatedAt: serverTimestamp() });
}

export async function listProjects(uid: string): Promise<Project[]> {
  const result = await getDocs(query(projectsOf(uid), orderBy("updatedAt", "desc")));
  return result.docs.map((d) => ({ ...(d.data() as Omit<Project, "id">), id: d.id }));
}

export function deleteProject(uid: string, id: string) {
  return deleteDoc(doc(projectsOf(uid), id));
}
