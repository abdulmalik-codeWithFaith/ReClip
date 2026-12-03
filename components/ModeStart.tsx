import Link from "next/link";
import { Check } from "lucide-react";
import Header from "./Header";
import StartBox from "./StartBox";

export default function ModeStart({ mode, title, text, points }: {
  mode: "learn" | "create"; title: string; text: string; points: string[];
}) {
  const other = mode === "learn" ? "create" : "learn";
  return (
    <>
      <Header>
        <Link href={`/${other}`}>{other === "learn" ? "Learn instead" : "Create instead"}</Link>
        <Link href="/login">Sign in</Link>
      </Header>
      <main className="mx-auto grid max-w-5xl items-start gap-10 px-5 pb-20 pt-8 md:grid-cols-2">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight md:text-6xl">{title}</h1>
          <p className="mt-4 text-lg text-muted">{text}</p>
          <ul className="mt-6 space-y-3">
            {points.map((p) => (
              <li key={p} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-brand" />{p}</li>
            ))}
          </ul>
        </div>
        <StartBox id="start" mode={mode} />
      </main>
    </>
  );
}
