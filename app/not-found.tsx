import Link from "next/link";
import Header from "../components/Header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="font-display text-4xl font-bold tracking-tight">This page does not exist</h1>
        <p className="mt-3 text-muted">The link may be wrong or the page may have moved.</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 font-semibold">Go to the home page</Link>
      </main>
    </>
  );
}
