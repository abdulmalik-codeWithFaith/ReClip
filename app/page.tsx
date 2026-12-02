"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { motion, MotionConfig, type Variants } from "framer-motion";
import {
  ArrowRight, AudioLines, Brain, Check, ChevronDown, Clapperboard, FolderClock, GraduationCap,
  Image as ImageIcon, LayoutDashboard, Link2, ListChecks, Map, Menu, Music, Play, Scissors,
  Sparkles, Type, Upload, Video, Wand2, X,
} from "lucide-react";

const img = (id: string, w = 1200) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=75&w=${w}`;

const PHOTOS = {
  timeline: "1574717024653-61fd2cf4d44d",
  clapboard: "1485846234645-a62644f84728",
  editor: "1627244714766-94dab62ed964",
  headphones: "1490810194309-344b3661ba39",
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
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 text-sm font-semibold transition hover:-translate-y-0.5";
const PRIMARY = `${BTN} bg-linear-to-r from-violet-500 to-pink-500 shadow-lg shadow-violet-500/30`;
const GHOST = `${BTN} border border-white/10 bg-white/5 hover:bg-white/10`;
const SECTION = "mx-auto max-w-6xl px-5 py-20 md:py-28";
const PANEL = "rounded-3xl border border-white/10 bg-[#11111c]";
const MUTED = "text-[#a5a3ba]";
const H2 = "text-3xl font-bold leading-tight tracking-tight md:text-5xl";
const EYEBROW = "mb-3 text-xs font-bold uppercase tracking-[0.15em] text-cyan-400";
// Chain links drawn with a repeating gradient
const LINK_BG =
  "bg-[radial-gradient(ellipse_at_center,transparent_38%,#b9b6d6_42%,#b9b6d6_62%,transparent_66%)]";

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

function Head({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <Reveal className="mx-auto mb-14 max-w-2xl text-center">
      <p className={EYEBROW}>{eyebrow}</p>
      <h2 className={H2}>{title}</h2>
    </Reveal>
  );
}

function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2 text-lg font-extrabold">
      <span className="grid size-7 place-items-center rounded-lg bg-linear-to-r from-violet-500 to-pink-500">
        <Play className="size-3.5 fill-white" />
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

  const say = (text: string, isError = false) => {
    setMsg(text);
    setError(isError);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const host = new URL(link.trim()).hostname.replace(/^(www|m|vm|vt)\./, "");
      if (!["tiktok.com", "instagram.com", "youtube.com", "youtu.be"].includes(host)) throw new Error();
      // TODO: send the link to the FastAPI backend, then route to /analyze/[id]
      say("Link looks good. Analysis will start here once the backend is connected.");
    } catch {
      say("Paste a full TikTok, Instagram or YouTube link (starting with https://).", true);
    }
  };

  const takeFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) return say("Please choose a video file.", true);
    // TODO: upload to storage, then route to /analyze/[id]
    say(`Selected “${file.name}”. Upload will start once the backend is connected.`);
  };

  return (
    <div
      id={id}
      className={`w-full max-w-lg rounded-2xl border bg-[#13131f]/90 p-4 text-left transition ${drag ? "border-cyan-400 ring-4 ring-cyan-400/20" : "border-white/10"}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); takeFile(e.dataTransfer.files[0]); }}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url" value={link} onChange={(e) => setLink(e.target.value)}
          placeholder="Paste a video link…" aria-label="Video link"
          className="min-w-0 rounded-xl border border-white/10 bg-[#07070d] px-4 py-3 sm:flex-1"
        />
        <button type="submit" className={PRIMARY}>Start <ArrowRight className="size-4" /></button>
      </form>
      <div className={`my-3 flex items-center gap-3 text-xs ${MUTED}`}>
        <span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" />
      </div>
      <button type="button" className={`${GHOST} w-full`} onClick={() => fileRef.current?.click()}>
        <Upload className="size-4" /> Upload a video
      </button>
      <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
      <p role="status" className={`mt-3 text-center text-sm ${error ? "text-rose-300" : MUTED}`}>
        {msg || "No account needed to start."}
      </p>
    </div>
  );
}

export default function Home() {
  const [menu, setMenu] = useState(false);

  const chips = [
    { Icon: Scissors, label: "Transition detected", pos: "-left-2 top-[18%] sm:-left-8" },
    { Icon: AudioLines, label: "Beat synced", pos: "-right-2 top-[48%] sm:-right-6" },
    { Icon: Type, label: "Text style found", pos: "left-0 bottom-[12%] sm:-left-4" },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <header className="fixed left-1/2 top-3 z-50 flex w-[calc(100%-24px)] max-w-6xl -translate-x-1/2 items-center gap-4 rounded-full border border-white/10 bg-[#0b0b14]/80 py-2.5 pl-5 pr-3 backdrop-blur-xl">
        <Logo />
        <nav className={`mx-auto gap-7 text-sm ${MUTED} max-md:absolute max-md:inset-x-0 max-md:top-full max-md:mt-2 max-md:flex-col max-md:rounded-3xl max-md:border max-md:border-white/10 max-md:bg-[#0b0b14] max-md:p-5 ${menu ? "flex" : "hidden md:flex"}`}>
          {NAV.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMenu(false)} className="hover:text-white">{label}</a>
          ))}
        </nav>
        <a href="#start" className={`${PRIMARY} rounded-full! py-2! max-md:ml-auto`}>Get started</a>
        <button className="md:hidden" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-14 px-5 pb-16 pt-32 lg:grid-cols-[1.1fr_0.9fr]">
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -left-40 top-10 -z-10 size-96 rounded-full bg-violet-500/30 blur-[120px]"
            animate={{ x: [0, 80, 0], y: [0, 60, 0] }}
            transition={{ duration: 14, repeat: Infinity }}
          />
          <motion.div initial="hidden" animate="show" transition={{ staggerChildren: 0.12 }}>
            <motion.span variants={VARIANTS.up} className={`inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-1.5 text-sm ${MUTED}`}>
              <Sparkles className="size-4 text-cyan-400" /> AI video recreation and learning
            </motion.span>
            <motion.h1 variants={VARIANTS.up} className="my-5 text-5xl font-extrabold leading-[1.02] tracking-tighter md:text-7xl">
              See it. Learn it.<br />
              <motion.span
                className="bg-linear-to-r from-violet-500 via-pink-500 to-cyan-400 bg-size-[200%] bg-clip-text text-transparent"
                animate={{ backgroundPosition: ["0% 50%", "100% 50%"] }}
                transition={{ duration: 4, repeat: Infinity, repeatType: "reverse" }}
              >
                Recreate it.
              </motion.span>
            </motion.h1>
            <motion.p variants={VARIANTS.up} className={`mb-7 max-w-lg text-lg ${MUTED}`}>
              Found an edit you love? Paste it. ReClip shows you how it was made, or makes your own version with your photos and clips.
            </motion.p>
            <motion.div variants={VARIANTS.up}><StartBox id="start" /></motion.div>
          </motion.div>

          <Reveal from="zoom" className="relative w-full max-w-90 justify-self-center">
            <motion.div
              className="relative aspect-[9/14] overflow-hidden rounded-[2rem] border border-white/20 bg-[#11111c] shadow-2xl shadow-violet-500/25"
              animate={{ y: [0, -12, 0] }}
              transition={{ duration: 6, repeat: Infinity }}
            >
              <img src={img(PHOTOS.headphones)} alt="Person editing video in a dark room" className="size-full object-cover" />
              <motion.div
                className="absolute inset-x-0 h-0.5 bg-cyan-400 shadow-[0_0_24px_8px_#22d3ee88]"
                animate={{ top: ["0%", "100%"] }}
                transition={{ duration: 3.5, repeat: Infinity, repeatType: "reverse" }}
              />
            </motion.div>
            {chips.map(({ Icon, label, pos }, i) => (
              <motion.div
                key={label}
                className={`absolute flex items-center gap-2 whitespace-nowrap rounded-xl border border-white/10 bg-[#151524]/95 px-3 py-2 text-sm ${pos}`}
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 4, delay: i * 1.2, repeat: Infinity }}
              >
                <Icon className="size-4 text-cyan-400" /> {label}
              </motion.div>
            ))}
          </Reveal>
        </section>

        {/* Marquee */}
        <div aria-hidden="true" className={`overflow-hidden whitespace-nowrap border-y border-white/10 py-4 text-lg font-semibold ${MUTED}`}>
          <motion.div className="flex w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 24, ease: "linear", repeat: Infinity }}>
            {[0, 1].map((k) => (
              <span key={k}>Transitions ✦ Zooms ✦ Text effects ✦ Beat sync ✦ Clip timing ✦ Animations ✦ Storytelling ✦&nbsp;</span>
            ))}
          </motion.div>
        </div>

        {/* Problem */}
        <section className={`${SECTION} grid items-center gap-14 md:grid-cols-2`}>
          <Reveal from="left">
            <p className={EYEBROW}>The problem</p>
            <h2 className={H2}>You love the edit. You don’t know how it was done.</h2>
            <p className={`mt-5 text-lg ${MUTED}`}>Traditional editors hand you tools and expect you to know them. ReClip starts from the video you admire and works backwards, in words anyone can follow.</p>
          </Reveal>
          <Reveal from="right" className={`${PANEL} aspect-[4/3] overflow-hidden`}>
            <img src={img(PHOTOS.screen)} alt="Video editing software with a timeline" loading="lazy" className="size-full object-cover transition duration-700 hover:scale-110" />
          </Reveal>
        </section>

        {/* Chain: one rail, three cards hanging from it (vertical on phones) */}
        <section id="how" className={`${SECTION} scroll-mt-10`}>
          <Head eyebrow="How it works" title="One chain from inspiration to your video" />
          <Reveal from="drop" className="relative grid px-2 pt-3 md:grid-cols-3 md:gap-7 md:px-0">
            <div aria-hidden="true" className={`absolute inset-x-0 top-0 hidden h-5.5 bg-size-[30px_20px] bg-repeat-x md:block ${LINK_BG}`} />
            {CHAIN.map((c, i) => (
              <motion.div
                key={c.n}
                className="flex flex-col items-center"
                animate={{ x: [-10, 10] }}
                transition={{ duration: 3.2, delay: i * 0.6, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
              >
                <div aria-hidden="true" className={`h-14 w-5 bg-size-[18px_27px] bg-top bg-repeat-y md:h-20 ${LINK_BG}`} />
                <article className="relative w-full flex-1 rounded-3xl border border-white/15 bg-[#11111c] p-3.5 pb-6 shadow-2xl">
                  <span aria-hidden="true" className="absolute -top-3 left-1/2 size-5 -translate-x-1/2 rounded-full border-4 border-[#b9b6d6]" />
                  <img src={img(c.photo, 700)} alt="" loading="lazy" className="mb-4 h-44 w-full rounded-2xl bg-white/5 object-cover" />
                  <span className="rounded-lg bg-linear-to-r from-violet-500 to-pink-500 px-2.5 py-0.5 text-xs font-bold">{c.n}</span>
                  <h3 className="mt-3 text-lg font-semibold">{c.title}</h3>
                  <p className={`mt-1 text-sm ${MUTED}`}>{c.text}</p>
                </article>
              </motion.div>
            ))}
          </Reveal>
        </section>

        {/* Modes */}
        <section id="modes" className={SECTION}>
          <Head eyebrow="Two ways to use it" title="Learn the craft, or skip to the result" />
          <div className="grid gap-6 [perspective:1200px] md:grid-cols-2">
            {[
              { Icon: GraduationCap, title: "Learn to recreate", text: "A beginner-friendly tutorial for your reference video.", photo: PHOTOS.editor, alt: "Editor wearing headphones at a computer", cta: "Start learning", style: GHOST,
                items: ["How each transition works", "How animations and text were made", "How clips were arranged", "How music and cuts line up"] },
              { Icon: Wand2, title: "Create it for me", text: "Add your media and AI builds your version.", photo: PHOTOS.clapboard, alt: "Film clapperboard held by a road", cta: "Start creating", style: PRIMARY,
                items: ["Clear list of what to upload", "Your clips placed in order", "Supported effects applied", "Audio synced, then preview"] },
            ].map((m, i) => (
              <Reveal key={m.title} from="flip" delay={i * 0.15} className={`${PANEL} overflow-hidden`}>
                <img src={img(m.photo)} alt={m.alt} loading="lazy" className="h-60 w-full bg-white/5 object-cover" />
                <div className="p-7">
                  <h3 className="flex items-center gap-2 text-xl font-semibold"><m.Icon className="size-6 text-violet-400" /> {m.title}</h3>
                  <p className={`mt-1 ${MUTED}`}>{m.text}</p>
                  <ul className={`my-5 space-y-2 text-sm ${MUTED}`}>
                    {m.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-cyan-400" />{x}</li>)}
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
            <p className={EYEBROW}>Smart asset requirements</p>
            <h2 className={H2}>No guessing what to upload</h2>
            <p className={`mt-5 text-lg ${MUTED}`}>After analysis, you get a simple checklist. Fill each slot and ReClip takes it from there.</p>
          </Reveal>
          <motion.div className={`${PANEL} p-6`} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.4 }} transition={{ staggerChildren: 0.35 }}>
            <small className={MUTED}>Example recreation</small>
            {([[ImageIcon, "4 photos"], [Video, "2 video clips"], [Music, "Background music"]] as const).map(([Icon, label]) => (
              <motion.div key={label} variants={VARIANTS.right} className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-white/20 p-4">
                <Icon className="size-5 text-violet-400" />{label}<Check className="ml-auto size-4 text-cyan-400" />
              </motion.div>
            ))}
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full bg-linear-to-r from-violet-500 to-pink-500" initial={{ width: 0 }} whileInView={{ width: "100%" }} viewport={{ once: true }} transition={{ duration: 2, delay: 0.4 }} />
            </div>
          </motion.div>
        </section>

        {/* Features */}
        <section id="features" className={SECTION}>
          <Head eyebrow="Platform" title="Everything in one workflow" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(([Icon, title, text], i) => (
              <Reveal key={title} from="zoom" delay={(i % 4) * 0.09}>
                <article className={`${PANEL} h-full p-6 transition hover:-translate-y-1 hover:border-violet-500`}>
                  <Icon className="mb-4 size-7 text-violet-400" />
                  <h3 className="font-semibold">{title}</h3>
                  <p className={`mt-1 text-sm ${MUTED}`}>{text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Guest-first journey */}
        <section className={SECTION}>
          <Head eyebrow="Guest-first" title="Value first. Sign up later." />
          <ol className="relative mx-auto max-w-xl">
            <motion.div
              aria-hidden="true"
              className="absolute bottom-12 left-[21px] top-3 w-0.5 origin-top bg-linear-to-b from-violet-500 via-pink-500 to-cyan-400"
              initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, amount: 0.5 }} transition={{ duration: 1.8 }}
            />
            {JOURNEY.map(([title, text], i) => (
              <motion.li key={title} className="relative flex gap-5 pb-8" variants={VARIANTS.up} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ delay: i * 0.15 }}>
                <b className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-violet-500 bg-[#11111c]">{i + 1}</b>
                <div><h3 className="font-semibold">{title}</h3><p className={`text-sm ${MUTED}`}>{text}</p></div>
              </motion.li>
            ))}
          </ol>
        </section>

        {/* Pricing */}
        <section id="pricing" className={SECTION}>
          <Head eyebrow="Pricing" title="Start free" />
          <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
            {PLANS.map((p, i) => (
              <Reveal key={p.name} delay={i * 0.15} className={`${PANEL} p-7 ${i ? "border-violet-500! shadow-2xl shadow-violet-500/20" : ""}`}>
                <small className={MUTED}>{p.tag}</small>
                <h3 className="text-3xl font-bold">{p.name}</h3>
                <ul className="my-6 space-y-2 text-sm">
                  {p.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-cyan-400" />{x}</li>)}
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
          <Head eyebrow="FAQ" title="Good to know" />
          {FAQS.map(([q, a], i) => (
            <Reveal key={q} from="left" delay={i * 0.08}>
              <details className="group mb-3 rounded-2xl border border-white/10 bg-[#11111c] px-5 py-4">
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
          <Reveal from="zoom" className="flex flex-col items-center gap-4 rounded-[2rem] border border-white/10 bg-linear-to-br from-[#2a1457] via-[#4a1238] to-[#0c2f40] px-5 py-16 text-center">
            <h2 className={H2}>Found a video you love?</h2>
            <p>Learn how it was made, or make your own version.</p>
            <StartBox id="start-bottom" />
          </Reveal>
        </section>
      </main>

      <footer className={`flex flex-col items-center gap-2 border-t border-white/10 px-5 py-10 ${MUTED}`}>
        <Logo />
        <p>See it. Learn it. Recreate it.</p>
        <small>© 2026 ReClip · Photos from Unsplash</small>
      </footer>
    </MotionConfig>
  );
}