import type { Analysis, Section } from "./api";
import { sectionName, transitionsIn } from "./sections";

export type Lesson = { title: string; steps: string[]; check: string };

const secs = (n: number) => `${n.toFixed(1)} seconds`;

function ratio(width: number, height: number) {
  const options: [string, number][] = [["9:16", 9 / 16], ["3:4", 3 / 4], ["1:1", 1], ["4:3", 4 / 3], ["16:9", 16 / 9]];
  const value = width / height;
  return options.reduce((best, next) => (Math.abs(next[1] - value) < Math.abs(best[1] - value) ? next : best))[0];
}

const HOW = {
  tear: "For the wave tears, look through the glitch-style transitions for one that breaks the picture into wavy sideways lines.",
  flash: "For the white flashes, look for a white flash transition and keep it very short.",
  blur: "For the blur changes, look for a blur or zoom-blur transition.",
  spin: "For the spins, look for a spin or rotate transition.",
};

function montage(section: Section): Lesson {
  const each = (section.end - section.start) / section.shots.length;
  const used = transitionsIn(section);
  const times = (kind: string) =>
    section.shots.filter((s) => s.enter === kind).slice(0, 6).map((s) => `${s.start.toFixed(1)}s`).join(", ");
  const fringed = section.shots.some((s) => s.fringe);
  const faded = section.look !== null && section.look.chroma < 10;
  return {
    title: "Fast part",
    steps: [
      `This part starts at ${secs(section.start)} and has ${section.shots.length} very short shots.`,
      `Add your pictures for this part. Trim each one to about ${each.toFixed(2)} seconds. Some are shorter or longer, so match the original by eye.`,
      `Copy and reorder pictures until you have ${section.shots.length} short pieces.`,
      "Pinch some pieces bigger and leave others normal, so each change is easy to see.",
      ...(used.length ? ["Add transitions: tap the small white square between two pieces. Button names can differ between CapCut versions."] : []),
      ...used.map((kind) => `${HOW[kind]} The first ones are at ${times(kind)}.`),
      ...(fringed ? ["For the coloured edges, look in Video effects for a colour-split or chromatic effect and keep it gentle."] : []),
      ...(faded ? ["For the faded look, tap Adjust: turn Saturation far down, Brightness up a little and Contrast up a little. Apply it to every piece in this part."] : []),
      ...(section.streaks > 0.3 ? ["For the smeared edges, tap Effects, then Video effects, and try the blur choices until the edges streak but the person stays clear."] : []),
    ],
    check: `Play it. The picture should change about every ${each.toFixed(2)} seconds until ${secs(section.end)}.`,
  };
}

function ending(section: Section): Lesson {
  return {
    title: "Ending",
    steps: [
      "Add a plain black picture after your last piece. Look for it in the stock or library choices when adding media.",
      `Make it ${secs(section.end - section.start)} long.`,
      "Tap Text, Add text and type your name in capital letters.",
      "In the fonts, pick a dripping or horror style. Add a white glow.",
      ...(section.title?.at != null ? [`Split the text at ${(section.start + section.title.at).toFixed(1)}s and make the second piece red.`] : []),
    ],
    check: "Your name shows on black at the end.",
  };
}

/** Turns the measured video into small CapCut mobile steps in plain words. */
export function capcutLessons({ width, height, audio, ai, blueprint }: Analysis): Lesson[] {
  const { sections } = blueprint;
  const pictured = sections.filter((s) => s.kind !== "end_card");
  const count = pictured.length;
  const shots: Lesson[] = sections.map((scene, i) => {
    if (scene.kind === "end_card") return ending(scene);
    if (scene.kind === "montage") return montage(scene);
    const info = ai?.shots.find((s) => s.number === i + 1);
    const length = scene.end - scene.start;
    const motion = info?.motion.toLowerCase() ?? "";
    const steps = [
      info ? `In the video you are copying, this part shows: ${info.visual}` : "Watch this part of the original video first.",
      `At the bottom of the screen is a long strip with your pictures. This is the timeline. Tap the picture for this part so a box appears around it.`,
      `Drag the right edge of the box until it is ${secs(length)} long. If a video clip is too short to stretch, pick a longer clip.`,
    ];
    if (scene.look && scene.look.chroma > 25) steps.push("This part has rich colour. With the picture selected, tap Adjust and move Saturation up a little until it matches.");
    if (scene.mono?.length) {
      const moments = scene.mono.map(([a, b]) => `${a.toFixed(1)}s to ${b.toFixed(1)}s`).join(", ");
      steps.push(`For the black and white flickers, split the clip at these times: ${moments}. Give only those pieces a black and white filter.`);
    }
    if (scene.shots.some((s) => s.fringe)) {
      steps.push("For the coloured edges, look in Video effects for a colour-split or chromatic effect and keep it gentle.");
    }
    if (scene.captions) {
      steps.push(
        "Make the glowing captions. Tap Text, then Add text, and type the first line in capital letters.",
        "In the style options choose white letters, then add a red glow.",
        "Drag the words to the middle of the picture.",
        "Tap Animation and choose an entrance where words appear one after another.",
        "Copy that text for each new line, change the words, and place it where the line is spoken.",
      );
    }
    if (scene.banner) {
      steps.push(
        "Make the title strip. Tap an empty part of the timeline, then tap Text and Add text.",
        "Type your title in capital letters. In the style options, give it a pale grey background and black letters.",
        "Drag it to the very top of the picture and make it wide.",
        "Tap Animation, choose an entrance that slides down, then an exit that slides up.",
        `Drag the ends of the text bar so it shows from ${(scene.start + scene.banner.from).toFixed(1)}s to ${(scene.start + scene.banner.until).toFixed(1)}s.`,
      );
    }
    if (motion.includes("zoom")) {
      const out = motion.includes("out");
      steps.push(
        "Make it zoom. Slide the timeline so the white line is at the start of this picture.",
        "Tap the small diamond button. This is a keyframe: it remembers how big the picture is right now.",
        out ? "First, spread two fingers on the preview to make the picture a bit bigger." : "Leave the picture at its normal size here.",
        "Slide the white line to the end of this picture.",
        out ? "Pinch two fingers to bring the picture back to normal size." : "Spread two fingers on the preview to make the picture a bit bigger.",
      );
    }
    if (info?.text_on_screen && !scene.banner && !scene.captions) {
      steps.push(
        "Tap an empty part of the timeline, then tap Text and Add text.",
        `Type your own words. The original says “${info.text_on_screen}”.`,
        `Make it look similar: ${info.text_style || "choose a clear, bold style"}. Tap the tick.`,
        `Drag the ends of the text bar so it shows from ${scene.start.toFixed(1)}s to ${scene.end.toFixed(1)}s.`,
      );
    }
    if (sections[i + 1] && sections[i + 1].shots[0].enter === "cut" && sections[i + 1].kind !== "end_card") {
      const kind = info?.transition_out;
      if (!kind || kind === "unsure") steps.push("Look at how the original changes to the next shot. If it just jumps, leave it. If not, tap the small white square between the two pictures and try a transition.");
      else if (kind === "cut" || kind === "none") steps.push("No transition here. The picture should simply jump to the next one.");
      else steps.push(`Tap the small white square after this picture. Choose a ${kind === "other" ? "transition that looks like the original" : `${kind.replace("_", " ")} style transition`}, then tap the tick.`);
    }
    return {
      title: `${sectionName(scene, i)}`,
      steps,
      check: `Press play. This part should stay on screen for about ${secs(length)}.`,
    };
  });

  return [
    {
      title: "Get ready",
      steps: [
        "Find the CapCut app on your phone. If you do not have it, install it from your app store. Ask the phone's owner first if it is not yours.",
        pictured.some((s) => s.kind === "montage")
          ? "Choose your photos or clips: one for each normal part, and at least 6 different poses for the fast part."
          : `Choose ${count} photos or video clips and keep them in your gallery.`,
        "Keep ReClip open so you can come back to these steps. Button names can differ a little between CapCut versions.",
      ],
      check: "You have CapCut and your pictures ready.",
    },
    {
      title: "Start your project",
      steps: [
        "Open CapCut and tap New project.",
        "Tap your pictures one by one, in the order they should appear.",
        "Tap Add. You are now on the editing screen.",
        `Scroll the bottom buttons, tap Ratio and choose ${ratio(width, height)}. This sets the shape of your video.`,
      ],
      check: "You can see your pictures in a row at the bottom.",
    },
    ...shots,
    {
      title: "Add music",
      steps: audio.has_audio
        ? [
            "Slide the timeline back to the very start.",
            "Tap Audio, then choose a song you are allowed to use.",
            audio.tempo ? `The original has about ${Math.round(audio.tempo)} beats per minute. A song with a similar speed will feel right.` : "Pick a song with a similar mood to the original.",
            "Play it and listen. Slide the song until a strong beat happens when your picture changes.",
            "Cut off extra music: put the white line at the end of your last picture, tap the song, tap Split, then delete the part after the line.",
          ]
        : ["The original has no sound, so you can skip this lesson."],
      check: "The music starts with your video and stops when it ends.",
    },
    {
      title: "Watch and save",
      steps: [
        "Play the whole video from the start and compare it with the original.",
        "Fix anything that looks off.",
        "Tap Export at the top right. Wait until it finishes, and keep CapCut open.",
      ],
      check: "Your video is in your gallery. You made it yourself.",
    },
  ];
}
