"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthForm from "../../components/AuthForm";

export default function Page() {
  const router = useRouter();

  return (
    <main className="mx-auto max-w-sm px-5 py-16">
      <Link href="/" className="text-lg font-extrabold">ReClip</Link>
      <h1 className="mb-6 mt-8 font-display text-4xl font-bold tracking-tight">Create your account</h1>
      <AuthForm initialMode="signup" onSuccess={() => router.push("/dashboard")} />
    </main>
  );
}
