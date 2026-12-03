import Header from "./Header";

export default function Legal({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-5 pb-20">
        <h1 className="font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-4 rounded-lg border border-accent bg-accent/15 p-4 text-sm">
          Draft placeholder. Have it reviewed and completed before launch.
        </p>
        {sections.map(([heading, body]) => (
          <section key={heading} className="mt-8">
            <h2 className="font-display text-xl font-bold">{heading}</h2>
            <p className="mt-2 text-muted">{body}</p>
          </section>
        ))}
      </main>
    </>
  );
}
