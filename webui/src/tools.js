// Static copy for every tool: names, prompts, upload slot labels, nav groups and "How it works" notes.

export const TOOLS = ["image", "edit", "video", "motion", "lipsync", "voice", "music", "upscale"];

export const TOOL = {
  image: { name: "Create Image", short: "Image", icon: "image", desc: "Turn words into pictures.",
           prompt: "Describe the scene you imagine", example: "An astronaut crossing a red desert dune, a ringed planet filling the sky, 35mm film still" },
  edit: { name: "Edit Image", short: "Edit", icon: "wand", desc: "Change a photo with words. Keep the same face.",
          prompt: "Say what should change", example: "Make the jacket red and add soft studio light" },
  video: { name: "Create Video", short: "Video", icon: "film", desc: "Text or image to video, with sound on newer models.",
           prompt: "Describe the shot", example: "A motorcycle leans through a wet neon corner at night, sparks flying, low tracking shot" },
  motion: { name: "Motion Control", short: "Motion", icon: "run", desc: "Your character copies the moves from any video.",
            prompt: "Describe your character and the background", example: "A chrome robot with glowing cyan joints on a dark stage" },
  lipsync: { name: "Lip Sync", short: "Lip Sync", icon: "mouth", desc: "A photo + a voice clip = a talking video.",
             prompt: "Describe the scene", example: "A podcast host talking to camera in a warm, softly lit studio" },
  voice: { name: "Voice", short: "Voice", icon: "mic", desc: "Voiceovers, voice design and voice cloning.",
           prompt: "Text to speak", example: "Welcome back to the channel! Today we're building a free AI studio." },
  music: { name: "Music", short: "Music", icon: "music", desc: "Songs, instrumentals and sound effects.",
           prompt: "Style of the track", example: "Cinematic synthwave, deep bass, driving drums, wide pads, 110 BPM" },
  upscale: { name: "Upscale", short: "Upscale", icon: "sparkle", desc: "Sharper, bigger, smoother. The clarity layer.",
             prompt: "", example: "" },
};

// Top navigation. Each group opens a dropdown, like a studio app's mega menu.
export const NAV = [
  { id: "explore", label: "Explore", route: "explore" },
  { id: "image", label: "Image", route: "image", items: ["image", "edit"] },
  { id: "video", label: "Video", route: "video", items: ["video", "motion", "lipsync"] },
  { id: "audio", label: "Audio", route: "voice", items: ["voice", "music"] },
  { id: "upscale", label: "Upscale", route: "upscale", items: ["upscale"] },
  { id: "assets", label: "Assets", route: "assets" },
];
// Pages outside the nav groups (Models) highlight nothing.
export const groupOf = (route) => NAV.find((g) => g.id === route || (g.items || []).includes(route))?.id || null;
export const NEW_BADGE = new Set(["motion", "lipsync"]);

export const SLOT_LABEL = {
  image: { i2v: "Start frame", flf2v: "First frame", motion: "Your character", replace: "Your character", avatar: "Photo of the person",
           duet: "Photo of two people", edit: "Image to edit", swap: "Main photo", style_ref: "Style reference", image: "Image to upscale", default: "Image" },
  image2: { flf2v: "Last frame", swap: "Person to put in", edit: "Second reference", default: "Second image" },
  video: { motion: "Video with the moves", replace: "Video to change", video: "Video to upscale", video2x: "Video to upscale",
           video4x: "Video to upscale", smooth: "Video to smooth", default: "Video" },
  audio: { avatar: "Voice clip", duet: "Voice of person 1", tts: "Voice to clone (optional)", default: "Audio" },
  audio2: { duet: "Voice of person 2", default: "Second audio" },
};
export const slotLabel = (key, modeId) => (SLOT_LABEL[key] || {})[modeId] || (SLOT_LABEL[key] || {}).default || key;
export const ACCEPT = { image: "image/*", image2: "image/*", video: "video/*", audio: "audio/*", audio2: "audio/*" };
export const SLOT_KEYS = ["image", "image2", "video", "audio", "audio2"];

export const ASPECTS = ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"];
export const QUALITY = [["draft", "Draft", "Fastest"], ["standard", "Standard", "Balanced"], ["high", "High", "Sharpest, slower"]];

// Motion, lip-sync and swaps put a real person's face or body in a new result: ask for consent first.
export const needsConsent = (tool, modeId) => ["motion", "lipsync"].includes(tool) || ["swap", "replace"].includes(modeId);

// "How it works" headline and the short title of each step.
export const HOW_HEAD = {
  image: ["Make an image in three steps", ["Describe it", "Pick size and quality", "Generate"]],
  edit: ["Edit a photo in three steps", ["Add your photo", "Say what changes", "Generate"]],
  video: ["Make your video in three steps", ["Describe the shot", "Add frames if you like", "Generate"]],
  motion: ["Copy any move in three steps", ["Add your character", "Add the moves", "Generate"]],
  lipsync: ["Make a photo talk", ["Add a photo", "Add a voice", "Generate"]],
  voice: ["Turn text into speech", ["Type the text", "Pick a voice", "Generate"]],
  music: ["Make a song from words", ["Describe the style", "Add lyrics", "Generate"]],
  upscale: ["Make it sharper", ["Add a file", "Pick the size", "Generate"]],
};

export const HOW = {
  image: ["Type what you want to see. Name the subject, the place, the light and the style.",
          "Pick a size and a quality. Draft is fastest; High is sharpest.",
          "Press Generate. Every picture is made on your own GPU. No credits, no watermark."],
  edit: ["Add the photo you want to change (and an optional second reference).",
         "Say what should change: “make the jacket red”, “put her in Paris at night”.",
         "Press Generate. The face and the rest of the photo stay the same."],
  video: ["Text to video: describe the shot, the camera move and the mood.",
          "Image to video: add a start frame (and an end frame if the model allows it).",
          "Pick the length and press Generate. A 5-second clip takes a few minutes on a 12 GB card."],
  motion: ["Add a photo of your character.", "Add a video with the moves you want copied (dance, walk, gesture).",
           "Tick consent and press Generate. Your character copies the motion, frame by frame."],
  lipsync: ["Add a photo of the person (facing the camera works best).", "Add a voice clip, or make one in Voice first.",
            "Tick consent and press Generate. The photo talks in sync with the voice."],
  voice: ["Type the text to speak.", "Pick a voice, describe a new one in brackets, or add a clip to clone.",
          "Press Generate. Save the result, or send it to Lip Sync."],
  music: ["Describe the style: genre, instruments, mood, tempo.", "Add lyrics with [verse] / [chorus] tags, or write [instrumental].",
          "Pick the length and press Generate."],
  upscale: ["Add an image or a video.", "Pick 2× or 4× (or Smoother for more frames per second).",
            "Press Generate. Upscaling is the last step that makes AI results look clean."],
};

// ------------------------------------------------------------------ honest labels (where it runs, what it costs)
const PROVIDER = { fal: "fal.ai", gemini: "Gemini" };
export const providerName = (b) => PROVIDER[b] || b;

// One line under a tool's headline: where this job runs and whether it costs money. Never "free" for paid models.
export function whereLine(s, o) {
  if (!o) return "";
  if (o.backend !== "local") return `Paid: ${o.price} with your ${providerName(o.backend)} key (beta).`;
  if (s?.backend === "kaggle") return `Runs free on your Kaggle account${o.kaggle_beta ? " (beta on Kaggle)" : ""}.`;
  if (!o.fits) {
    return o.kaggle ? "Too big for this computer: it runs free on Kaggle."
      : `Needs a graphics card${o.needs?.vram ? ` with ${o.needs.vram} GB` : ""}. Not on Kaggle yet; paid models (beta) work with your own key.`;
  }
  return "Made on this computer, free.";
}

// Estimated total for a paid job, from prices like "$0.20 / second (1080p)", "$0.10 / clip", "≈$0.04 / image" or
// "$0.04–0.08 / second" (the top of a range). null when the price isn't per second, clip or image.
export function estimateCost(o, params = {}, count = 1) {
  if (!o || o.backend === "local") return null;
  const m = /\$([\d.]+)(?:\s*[–-]\s*([\d.]+))?\s*\/\s*(second|clip|image)\b/i.exec(o.price || "");
  if (!m) return null;
  const rate = parseFloat(m[2] || m[1]);
  // Per-second prices only add up when the job has a set length (video); lip sync follows its audio, so no guess.
  const seconds = m[3].toLowerCase() === "second" ? Number(params.duration) : 1;
  if (!seconds) return null;
  return rate * seconds * Math.max(1, Number(count) || 1);
}
export const money = (x) => `$${x < 0.1 ? x.toFixed(3) : x.toFixed(2)}`;

// Kokoro voice ids ("af_heart") as people read them ("Heart · US English, female"). Other voices pass through.
const KOKORO_LANG = { a: "US English", b: "UK English", e: "Spanish", f: "French", h: "Hindi", i: "Italian",
                      j: "Japanese", p: "Portuguese", z: "Chinese" };
export function voiceLabel(v) {
  const m = /^([a-z])([fm])_([a-z0-9]+)$/i.exec(v || "");
  if (!m) return v;
  return `${m[3].charAt(0).toUpperCase()}${m[3].slice(1)} · ${KOKORO_LANG[m[1].toLowerCase()] || m[1].toUpperCase()}, ${m[2].toLowerCase() === "f" ? "female" : "male"}`;
}
