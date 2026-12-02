"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  motion, MotionConfig, useAnimationFrame, useInView, useMotionValue, useReducedMotion,
  useTransform, type MotionValue, type Variants,
} from "framer-motion";
import {
   Brain, Check, ChevronDown, Clapperboard, FolderClock, GraduationCap,
  Image as ImageIcon, LayoutDashboard, Link2, ListChecks, Map, Menu, Music, Play,
  Upload, Video, Wand2, X,
} from "lucide-react";

const img = (id: string, w = 1200) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=75&w=${w}`;

const PHOTOS = {
  timeline: "1574717024653-61fd2cf4d44d",
  clapboard: "1485846234645-a62644f84728",
  editor: "1627244714766-94dab62ed964",
  headphones: "1596725858508-70543890c732",
  screen: "1614963326505-843868e1d83a",
};

const NAV = [
  ["How it works", "#how"],
  ["Modes", "#modes"],
  ["Features", "#features"],
  ["Pricing", "#pricing"],
  ["FAQ", "#faq"],
];

const CHAIN = [
  { n: "01", title: "Drop a reference", text: "Paste a public TikTok, Reels or Shorts link, or upload the video file.", photo: PHOTOS.clapboard },
  { n: "02", title: "AI reads the edit", text: "ReClip maps scenes, transitions, text and beats into an editing blueprint.", photo: PHOTOS.timeline },
  { n: "03", title: "Learn or recreate", text: "Follow a plain-language tutorial, or add your media and get a video.", photo: PHOTOS.editor },
];

const FEATURES = [
  [Link2, "Link or upload", "Start from a public link or a file on your device."],
  [Brain, "AI video analysis", "Understands pacing, scenes and editing style."],
  [Map, "Editing blueprint", "A structured, step-by-step breakdown of the video."],
  [ListChecks, "Smart requirements", "Tells you exactly which photos and clips to add."],
  [Clapperboard, "Video rendering", "Applies supported effects and syncs to audio."],
  [Play, "Preview player", "Watch your result before you download it."],
  [FolderClock, "Project history", "Come back to past creations any time."],
  [LayoutDashboard, "Dashboard", "Manage projects and exports in one place."],
] as const;

const JOURNEY = [
  ["Visit ReClip", "Choose Learn or Create. No account."],
  ["Add your reference", "Link or upload. No account."],
  ["See the result", "Read the tutorial or the list of materials. No account."],
  ["Add your media", "Upload photos and clips for recreation."],
  ["Save and download", "Sign up only now. Your guest project comes with you."],
];

const PLANS = [
  { name: "Free", tag: "Try it first", items: ["Limited video analyses", "Basic tutorials", "Limited recreations", "Standard export quality", "Temporary guest projects"] },
  { name: "Pro", tag: "Coming soon", items: ["More analyses", "Detailed tutorials", "More video exports", "Higher-resolution exports", "Saved project history"] },
];

const FAQS = [
  ["Do I need an account?", "No. You can analyse a video and read the tutorial without one. We ask you to sign in only to save or download a finished video."],
  ["Will my video be an exact copy?", "Not always. A finished video does not reveal every editing decision, and only supported effects can be applied. ReClip aims for a close recreation."],
  ["Do I need editing experience?", "No. Tutorials use plain language, and Create mode does the editing for you."],
  ["What do I have to upload?", "ReClip tells you after analysing the reference, for example 4 photos, 2 clips and a music track."],
  ["What about music and other people's videos?", "Use music and media you have the right to use. A reference is for learning its editing style."],
];

const BTN =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-3 text-sm font-semibold transition-colors";
const PRIMARY = `${BTN} bg-accent text-ink hover:bg-accent-hover`;
const GHOST = `${BTN} border border-ink/25 hover:bg-ink/5`;
const SECTION = "mx-auto max-w-6xl px-5 py-20 md:py-28";
const PANEL = "rounded-2xl border border-line bg-white";
const MUTED = "text-muted";
const H2 = "font-display text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl";

const VARIANTS = {
  up: { hidden: { opacity: 0, y: 40 }, show: { opacity: 1, y: 0 } },
  left: { hidden: { opacity: 0, x: -50 }, show: { opacity: 1, x: 0 } },
  right: { hidden: { opacity: 0, x: 50 }, show: { opacity: 1, x: 0 } },
  zoom: { hidden: { opacity: 0, scale: 0.85 }, show: { opacity: 1, scale: 1 } },
  flip: { hidden: { opacity: 0, rotateY: 25, y: 30 }, show: { opacity: 1, rotateY: 0, y: 0 } },
  drop: { hidden: { opacity: 0, y: -60 }, show: { opacity: 1, y: 0 } },
} satisfies Record<string, Variants>;

function Reveal({ children, from = "up", delay = 0, className }: {
  children: ReactNode; from?: keyof typeof VARIANTS; delay?: number; className?: string;
}) {
  return (
    <motion.div
      className={className}
      variants={VARIANTS[from]}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.7, delay, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

function Head({ title, text }: { title: string; text?: string }) {
  return (
    <Reveal className="mb-12 max-w-2xl">
      <h2 className={H2}>{title}</h2>
      {text && <p className="mt-4 text-lg opacity-80">{text}</p>}
    </Reveal>
  );
}

function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2 text-lg font-extrabold">
      <span className="grid size-7 place-items-center rounded-md bg-brand text-white">
        <Play className="size-3.5 fill-current" />
      </span>
      ReClip
    </a>
  );
}

function StartBox({ id }: { id: string }) {
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const analyze = (source: string) =>
    router.push(`/analyze/${Date.now()}?source=${encodeURIComponent(source)}`);

  const say = (text: string, isError = false) => {
    setMsg(text);
    setError(isError);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const host = new URL(link.trim()).hostname.replace(/^(www|m|vm|vt)\./, "");
      if (!["tiktok.com", "instagram.com", "youtube.com", "youtu.be"].includes(host)) throw new Error();
      // TODO: send the link to the FastAPI backend and use the job id it returns
      analyze(link.trim());
    } catch {
      say("Paste a full TikTok, Instagram or YouTube link (starting with https://).", true);
    }
  };

  const takeFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) return say("Please choose a video file.", true);
    // TODO: upload to storage and use the job id the backend returns
    analyze(file.name);
  };

  return (
    <div
      id={id}
      className={`w-full max-w-lg rounded-2xl border bg-white p-4 text-left text-ink transition ${drag ? "border-brand ring-4 ring-brand/20" : "border-line"}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); takeFile(e.dataTransfer.files[0]); }}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url" value={link} onChange={(e) => setLink(e.target.value)}
          placeholder="Paste a video link…" aria-label="Video link"
          className="min-w-0 rounded-lg border border-ink/25 bg-white px-4 py-3 sm:flex-1"
        />
        <button type="submit" className={PRIMARY}>Start</button>
      </form>
      <div className={`my-3 flex items-center gap-3 text-xs ${MUTED}`}>
        <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" className={`${GHOST} w-full`} onClick={() => fileRef.current?.click()}>
        <Upload className="size-4" /> Upload a video
      </button>
      <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
      <p role="status" className={`mt-3 text-center text-sm ${error ? "text-red-700" : MUTED}`}>
        {msg || "No account needed to start."}
      </p>
    </div>
  );
}

const SWING = 16; // how far each card moves left and right, in px

/** One chain drops from the top, splits into three, and the cards swing like weights on a string. */
function ChainTree() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const inView = useInView(ref);
  const reduce = useReducedMotion();
  const time = useMotionValue(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useAnimationFrame((t) => {
    if (inView && !reduce) time.set(t / 1000);
  });

  const swing = Math.min(SWING, width * 0.015 + 3);
  const joint = useTransform(time, (t) => Math.sin(t * 1.6) * swing * 0.35);
  const left = useTransform(time, (t) => Math.sin(t * 1.9) * swing);
  const middle = useTransform(time, (t) => Math.sin(t * 1.9 - 0.9) * swing);
  const right = useTransform(time, (t) => Math.sin(t * 1.9 - 1.8) * swing);
  const offsets = [left, middle, right];
  const jointX = useJointX(joint, width / 2);

  const gap = width < 640 ? 8 : 28;
  const column = (width - gap * 2) / 3;

  return (
    <div ref={ref}>
      <svg width="100%" height="190" className="block overflow-visible" aria-hidden="true">
        {width > 0 && (
          <>
            <ChainLink joint={joint} from={width / 2} />
            {offsets.map((offset, i) => (
              <Branch key={i} joint={joint} offset={offset} from={width / 2} to={column / 2 + i * (column + gap)} />
            ))}
            <motion.circle cx={jointX} cy="62" r="10" fill="var(--color-brand)" stroke="var(--color-chain)" strokeWidth="5" />
          </>
        )}
        <rect x={width / 2 - 28} y="-6" width="56" height="12" rx="6" fill="var(--color-chain)" />
      </svg>
      <div className="grid grid-cols-3 gap-2 sm:gap-7">
        {CHAIN.map((c, i) => (
          <motion.article key={c.n} style={{ x: offsets[i] }} className="relative -mt-px rounded-xl bg-paper p-2 text-ink sm:rounded-2xl sm:p-4">
            <span aria-hidden="true" className="absolute -top-2 left-1/2 size-4 -translate-x-1/2 rounded-full border-4 border-chain bg-brand" />
            <img src={img(c.photo, 700)} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-lg bg-line object-cover" />
            <h3 className="mt-3 font-display text-sm font-bold leading-tight sm:text-xl">{i + 1}. {c.title}</h3>
            <p className="mt-1.5 text-xs text-muted sm:text-base">{c.text}</p>
          </motion.article>
        ))}
      </div>
    </div>
  );
}

function useJointX(joint: MotionValue<number>, from: number) {
  return useTransform(joint, (j) => from + j);
}

/** Draws a path as interlocking chain links. */
function Links({ d }: { d: MotionValue<string> }) {
  const common = { d, fill: "none", strokeLinecap: "round" as const };
  return (
    <>
      <motion.path {...common} stroke="var(--color-chain)" strokeWidth="2" />
      <motion.path {...common} stroke="var(--color-chain)" strokeWidth="10" strokeDasharray="8 14" />
      <motion.path {...common} stroke="var(--color-brand)" strokeWidth="3" strokeDasharray="8 14" />
    </>
  );
}

function ChainLink({ joint, from }: { joint: MotionValue<number>; from: number }) {
  const d = useTransform(joint, (j) => `M ${from} 4 Q ${from} 32 ${from + j} 62`);
  return <Links d={d} />;
}

function Branch({ joint, offset, from, to }: {
  joint: MotionValue<number>; offset: MotionValue<number>; from: number; to: number;
}) {
  const d = useTransform(() => {
    const x1 = from + joint.get();
    const x2 = to + offset.get();
    return `M ${x1} 62 C ${x1} 125, ${x2} 115, ${x2} 190`;
  });
  return <Links d={d} />;
}

export default function Home() {
  const [menu, setMenu] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <header className="fixed left-1/2 top-3 z-50 flex w-[calc(100%-24px)] max-w-6xl -translate-x-1/2 items-center gap-4 rounded-xl border border-line bg-white py-2.5 pl-4 pr-2.5">
        <Logo />
        <nav className={`mx-auto gap-7 text-sm ${MUTED} max-md:absolute max-md:inset-x-0 max-md:top-full max-md:mt-2 max-md:flex-col max-md:rounded-xl max-md:border max-md:border-line max-md:bg-white max-md:p-5 ${menu ? "flex" : "hidden md:flex"}`}>
          {NAV.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMenu(false)} className="hover:text-ink">{label}</a>
          ))}
        </nav>
        <a href="#start" className={`${PRIMARY} py-2! max-md:ml-auto`}>Get started</a>
        <button className="md:hidden" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-32 lg:min-h-screen lg:grid-cols-[1.15fr_0.85fr]">
          <motion.div initial="hidden" animate="show" transition={{ staggerChildren: 0.1 }}>
            <motion.h1 variants={VARIANTS.up} className="mb-5 font-display text-6xl font-extrabold leading-[0.95] tracking-tight md:text-8xl">
              See it.<br />Learn it.<br />Recreate it.
            </motion.h1>
            <motion.p variants={VARIANTS.up} className={`mb-7 max-w-lg text-lg ${MUTED}`}>
              Found an edit you love? Paste it. ReClip shows you how it was made, or makes your own version with your photos and clips.
            </motion.p>
            <motion.div variants={VARIANTS.up}><StartBox id="start" /></motion.div>
          </motion.div>

          <Reveal from="right" className="w-full max-w-sm justify-self-center rounded-2xl bg-brand p-3 text-white">
            <img src={img(PHOTOS.headphones)} alt="Person editing video in a dark room" className="aspect-[4/5] w-full rounded-lg bg-line object-cover" />
            <p className="mb-3 mt-4 text-sm font-semibold">Example editing blueprint</p>
            <div className="relative space-y-2 overflow-hidden text-xs">
              {[["Clips", [30, 22, 28, 20]], ["Text", [18, 40, 42]], ["Beats", [12, 12, 12, 12, 12, 12, 12, 12]]].map(([label, parts]) => (
                <div key={label as string} className="flex items-center gap-2">
                  <span className="w-10">{label}</span>
                  <div className="flex h-5 flex-1 gap-1">
                    {(parts as number[]).map((p, i) => (
                      <span key={i} style={{ flexGrow: p }} className={`rounded-sm ${label === "Text" && i === 1 ? "bg-accent" : "bg-chain/60"}`} />
                    ))}
                  </div>
                </div>
              ))}
              <div className="pointer-events-none absolute inset-y-0 left-12 right-0 mt-0!">
                <motion.div className="h-full w-0.5 bg-accent" animate={{ marginLeft: ["0%", "99%"] }} transition={{ duration: 5, ease: "linear", repeat: Infinity }} />
              </div>
            </div>
          </Reveal>
        </section>

        {/* Problem */}
        <section className={`${SECTION} grid items-center gap-14 md:grid-cols-2`}>
          <Reveal from="left">
            <h2 className={H2}>You love the edit. You don’t know how it was done.</h2>
            <p className={`mt-5 text-lg ${MUTED}`}>Traditional editors hand you tools and expect you to know them. ReClip starts from the video you admire and works backwards, in words anyone can follow.</p>
          </Reveal>
          <Reveal from="right" className={`${PANEL} aspect-[4/3] overflow-hidden`}>
            <img src={img(PHOTOS.screen)} alt="Video editing software with a timeline" loading="lazy" className="size-full object-cover transition duration-700 hover:scale-110" />
          </Reveal>
        </section>

        {/* How it works */}
        <section id="how" className="overflow-hidden bg-brand text-white">
          <div className="mx-auto max-w-5xl px-5 pb-24 pt-20">
            <Head title="How one video becomes yours" text="Three steps hang from one reference." />
            <ChainTree />
          </div>
        </section>

        {/* Modes */}
        <section id="modes" className={SECTION}>
          <Head title="Learn the craft, or skip to the result" />
          <div className="grid gap-6 [perspective:1200px] md:grid-cols-2">
            {[
              { Icon: GraduationCap, title: "Learn to recreate", text: "A beginner-friendly tutorial for your reference video.", photo: PHOTOS.editor, alt: "Editor wearing headphones at a computer", cta: "Start learning", style: GHOST,
                items: ["How each transition works", "How animations and text were made", "How clips were arranged", "How music and cuts line up"] },
              { Icon: Wand2, title: "Create it for me", text: "Add your media and AI builds your version.", photo: PHOTOS.clapboard, alt: "Film clapperboard held by a road", cta: "Start creating", style: PRIMARY,
                items: ["Clear list of what to upload", "Your clips placed in order", "Supported effects applied", "Audio synced, then preview"] },
            ].map((m, i) => (
              <Reveal key={m.title} from="flip" delay={i * 0.15} className={`${PANEL} overflow-hidden`}>
                <img src={img(m.photo)} alt={m.alt} loading="lazy" className="h-60 w-full bg-line object-cover" />
                <div className="p-7">
                  <h3 className="flex items-center gap-2 text-xl font-semibold"><m.Icon className="size-6 text-brand" /> {m.title}</h3>
                  <p className={`mt-1 ${MUTED}`}>{m.text}</p>
                  <ul className={`my-5 space-y-2 text-sm ${MUTED}`}>
                    {m.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-brand" />{x}</li>)}
                  </ul>
                  <a href="#start" className={m.style}>{m.cta}</a>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Smart requirements */}
        <section className={`${SECTION} grid items-center gap-14 md:grid-cols-2`}>
          <Reveal from="left">
            <h2 className={H2}>No guessing what to upload</h2>
            <p className={`mt-5 text-lg ${MUTED}`}>After analysis, you get a simple checklist. Fill each slot and ReClip takes it from there.</p>
          </Reveal>
          <motion.div className={`${PANEL} p-6`} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.4 }} transition={{ staggerChildren: 0.35 }}>
            <small className={MUTED}>Example recreation</small>
            {([[ImageIcon, "4 photos"], [Video, "2 video clips"], [Music, "Background music"]] as const).map(([Icon, label]) => (
              <motion.div key={label} variants={VARIANTS.right} className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-ink/25 p-4">
                <Icon className="size-5 text-brand" />{label}<Check className="ml-auto size-4 text-brand" />
              </motion.div>
            ))}
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full bg-brand" initial={{ width: 0 }} whileInView={{ width: "100%" }} viewport={{ once: true }} transition={{ duration: 2, delay: 0.4 }} />
            </div>
          </motion.div>
        </section>

        {/* Features */}
        <section id="features" className={SECTION}>
          <Head title="Everything in one workflow" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(([Icon, title, text], i) => (
              <Reveal key={title} from="zoom" delay={(i % 4) * 0.09}>
                <article className={`${PANEL} h-full p-6 transition hover:border-brand`}>
                  <Icon className="mb-4 size-7 text-brand" />
                  <h3 className="font-semibold">{title}</h3>
                  <p className={`mt-1 text-sm ${MUTED}`}>{text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Guest-first journey */}
        <section className={SECTION}>
          <Head title="Value first. Sign up later." />
          <ol className="relative mx-auto max-w-xl">
            <motion.div
              aria-hidden="true"
              className="absolute bottom-12 left-[21px] top-3 w-0.5 origin-top bg-brand"
              initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, amount: 0.5 }} transition={{ duration: 1.8 }}
            />
            {JOURNEY.map(([title, text], i) => (
              <motion.li key={title} className="relative flex gap-5 pb-8" variants={VARIANTS.up} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ delay: i * 0.15 }}>
                <b className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-brand bg-white">{i + 1}</b>
                <div><h3 className="font-semibold">{title}</h3><p className={`text-sm ${MUTED}`}>{text}</p></div>
              </motion.li>
            ))}
          </ol>
        </section>

        {/* Pricing */}
        <section id="pricing" className={SECTION}>
          <Head title="Start free" />
          <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
            {PLANS.map((p, i) => (
              <Reveal key={p.name} delay={i * 0.15} className={`${PANEL} p-7 ${i ? "border-2 border-brand!" : ""}`}>
                <small className={MUTED}>{p.tag}</small>
                <h3 className="text-3xl font-bold">{p.name}</h3>
                <ul className="my-6 space-y-2 text-sm">
                  {p.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-brand" />{x}</li>)}
                </ul>
                {i === 0
                  ? <a href="#start" className={`${PRIMARY} w-full`}>Try free</a>
                  : <span className={`${GHOST} pointer-events-none w-full opacity-50`}>Not available yet</span>}
              </Reveal>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
          <Head title="Good to know" />
          {FAQS.map(([q, a], i) => (
            <Reveal key={q} from="left" delay={i * 0.08}>
              <details className="group mb-3 rounded-2xl border border-line bg-white px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                  {q}<ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className={`mt-3 ${MUTED}`}>{a}</p>
              </details>
            </Reveal>
          ))}
        </section>

        {/* Final CTA */}
        <section className={SECTION}>
          <Reveal from="zoom" className="flex flex-col items-center gap-4 rounded-2xl bg-brand px-5 py-16 text-center text-white">
            <h2 className={H2}>Found a video you love?</h2>
            <p>Learn how it was made, or make your own version.</p>
            <StartBox id="start-bottom" />
          </Reveal>
        </section>
      </main>

      <footer className={`flex flex-col items-center gap-2 border-t border-line px-5 py-10 ${MUTED}`}>
        <Logo />
        <p>See it. Learn it. Recreate it.</p>
        <small>© 2026 ReClip. Photos from Unsplash.</small>
      </footer>
    </MotionConfig>
  );
}