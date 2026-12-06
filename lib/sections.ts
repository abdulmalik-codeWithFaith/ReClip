import type { Section } from "./api";

export const sectionName = (section: Section, i: number) =>
  section.kind === "montage" ? "Fast part" : section.kind === "end_card" ? "Ending" : i === 0 ? "Opening" : `Part ${i + 1}`;

export const TRANSITION_NAMES = { tear: "wave tear", flash: "white flash", blur: "blur", spin: "spin" } as const;

export const transitionsIn = (section: Section) =>
  (Object.keys(TRANSITION_NAMES) as (keyof typeof TRANSITION_NAMES)[]).filter((kind) => section.shots.some((s) => s.enter === kind));

/** What the engine measured, as a short list of plain facts. */
export function sectionFacts(section: Section): string[] {
  if (section.kind === "end_card") {
    return ["Your name in dripping letters on black", ...(section.title?.at != null ? ["Changes colour near the end"] : [])];
  }
  const facts: string[] = [];
  if (section.kind === "montage") {
    const each = (section.end - section.start) / section.shots.length;
    facts.push(`${section.shots.length} quick shots, about ${each.toFixed(1)}s each`);
  }
  const names = transitionsIn(section).map((kind) => TRANSITION_NAMES[kind]);
  if (names.length) facts.push(`Transitions: ${names.join(", ")}`);
  if (section.look && section.look.chroma < 10) facts.push("Faded, washed-out colour");
  else if (section.look && section.look.chroma > 25) facts.push("Strong, rich colour");
  if (section.streaks > 0.3) facts.push("Blurred streaks around the edges");
  if (section.shots.some((s) => s.fringe)) facts.push("Coloured edge fringes");
  if (section.mono?.length) facts.push("Black and white flickers");
  if (section.captions) facts.push("Glowing words that appear one at a time");
  if (section.banner) facts.push("Title strip that slides down from the top");
  return facts;
}
