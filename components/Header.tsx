import Link from "next/link";
import { Play } from "lucide-react";

export default function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-5">
      <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
        <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
          <Play className="size-3.5 fill-current" />
        </span>
        ReClip
      </Link>
      <div className="flex items-center gap-4 text-sm font-semibold">{children}</div>
    </header>
  );
}
