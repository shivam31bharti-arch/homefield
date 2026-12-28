// Static copy for every tool: names, prompts, upload slot labels, nav groups and "How it works" notes.

import { SITE } from "./site";

export const TOOLS = ["image", "edit", "video", "motion", "lipsync", "voice", "music", "upscale"];

export const TOOL = {
  image: { name: "Create Image", short: "Image", icon: "image", desc: "Turn words into pictures.",
           prompt: "Describe the scene you imagine", example: "An astronaut crossing a red desert dune, a ringed planet filling the sky, 35mm film still" },
  edit: { name: "Edit Image", short: "Edit", icon: "wand", desc: "Change a photo with words. Keep the same face.",
          prompt: "Say what should change", example: "Make the jacket red and add soft studio light" },
  video: { name: "Create Video", short: "Video", icon: "film", desc: "Text or image to video, with sound on newer models.",
           prompt: "Describe the shot", example: "A motorcycle leans through a wet neon corner at night, sparks flying, low tracking shot" },
  motion: { name: "Motion Control", short: "Motion", icon: "run", desc: "Your character copies the moves from any video.",
            prompt: "Describe your character and the background", example: "A dancer in a flowing red silk dress on a dark stage, one spotlight" },
  lipsync: { name: "Lip Sync", short: "Lip Sync", icon: "mouth", desc: "A photo + your words, or a voice clip = a talking video.",
             prompt: "Describe the scene", example: "A podcast host talking to camera in a warm, softly lit studio" },
  voice: { name: "Voice", short: "Voice", icon: "mic", desc: "Voiceovers, voice design and voice cloning.",
           prompt: "Text to speak", example: "Welcome back to the channel! Today we're building a free AI studio." },
  music: { name: "Music", short: "Music", icon: "music", desc: "Songs, instrumentals and sound effects.",
           prompt: "Style of the track", example: "Cinematic synthwave, deep bass, driving drums, wide pads, 110 BPM" },
  upscale: { name: "Upscale", short: "Upscale", icon: "sparkle", desc: "Sharper, bigger, smoother. The clarity layer.",
             prompt: "", example: "" },
  // A page of its own (film.jsx), not one of the TOOLS: it joins what the others make and has no model to pick.
  film: { name: "Short Film", short: "Film", icon: "reel", desc: "Several shots in one video, with a voice and music.",
          prompt: "Describe the next shot", example: "" },
};

// Top navigation. Each group opens a dropdown, like a studio app's mega menu.
export const NAV = [
  { id: "explore", label: "Explore", route: "explore" },
  { id: "image", label: "Image", route: "image", items: ["image", "edit"] },
  { id: "video", label: "Video", route: "video", items: ["video", "motion", "lipsync", "film"] },
  { id: "audio", label: "Audio", route: "voice", items: ["voice", "music"] },
  { id: "upscale", label: "Upscale", route: "upscale", items: ["upscale"] },
  { id: "assets", label: "Assets", route: "assets" },
];
// Pages outside the nav groups (Models) highlight nothing.
export const groupOf = (route) => NAV.find((g) => g.id === route || (g.items || []).includes(route))?.id || null;
export const NEW_BADGE = new Set(["motion", "lipsync", "film"]);

// The ways to start on each page. Every way is a tab at the top of the page; a model shows up under each tab it can do.
// `modes` = the catalog modes (catalog/models.yaml) behind a tab.
export const TABS = {
  image: [{ id: "t2i", label: "Text to image", icon: "text", modes: ["t2i"], hint: "Only words" },
          { id: "style_ref", label: "Copy a style", icon: "layers", modes: ["style_ref"], hint: "Words + a picture with the style you like" }],
  edit: [{ id: "edit", label: "Edit with words", icon: "wand", modes: ["edit"], hint: "Say what changes" },
         { id: "swap", label: "Put someone in", icon: "swap", modes: ["swap"], hint: "Two photos: the scene and the person" },
         { id: "cutout", label: "Remove background", icon: "cut", modes: ["cutout"], hint: "One click, transparent PNG" }],
  video: [{ id: "t2v", label: "Text to video", icon: "text", modes: ["t2v"], hint: "Only words" },
          { id: "i2v", label: "Image to video", icon: "image", modes: ["i2v"], hint: "Bring a photo to life" },
          { id: "flf2v", label: "First + last frame", icon: "frames", modes: ["flf2v"], hint: "Two photos, one shot" },
          { id: "camera", label: "Camera moves", icon: "film", modes: ["camera"], hint: "Pan, zoom or rotate" }],
  motion: [{ id: "motion", label: "Copy the moves", icon: "run", modes: ["motion"], hint: "A photo + a video with the moves" },
           { id: "restyle", label: "Restyle a video", icon: "wand", modes: ["restyle"], hint: "Same moves, new look" },
           { id: "replace", label: "Swap a person", icon: "swap", modes: ["replace"], hint: "Put your character in a video" }],
  lipsync: [{ id: "avatar", label: "One person", icon: "mouth", modes: ["avatar"], hint: "A photo that talks" },
            { id: "duet", label: "Two people", icon: "swap", modes: ["duet"], hint: "A photo + two voices" }],
  voice: [{ id: "tts", label: "Text to speech", icon: "mic", modes: ["tts"], hint: "" }],
  music: [{ id: "song", label: "Song", icon: "music", modes: ["song"], hint: "Vocals or instrumental" },
          { id: "sfx", label: "Sound effect", icon: "volume", modes: ["sfx"], hint: "Effects and ambience" }],
  upscale: [{ id: "image", label: "Image", icon: "image", modes: ["image"], hint: "Sharper and bigger" },
            { id: "video", label: "Video", icon: "film", modes: ["video", "video2x", "video4x"], hint: "Sharper and bigger" },
            { id: "smooth", label: "Smoother", icon: "smooth", modes: ["smooth"], hint: "More frames per second" }],
};
// Which uploads a cloud model needs under a tab (cloud models have one "default" mode that takes words or a photo).
const CLOUD_TAB = { t2i: [], edit: ["image"], t2v: [], i2v: ["image"], flf2v: ["image", "image2"], motion: ["image", "video"],
                    avatar: ["audio"], tts: [], image: ["image"], video: ["video"] };

// The mode a model uses under a tab, or null when it can't do it.
export function modeFor(o, tab, wanted) {
  if (o.backend === "local") {
    const list = o.modes.filter((m) => tab.modes.includes(m.id));
    return list.find((m) => m.id === wanted) || list[0] || null;
  }
  const need = CLOUD_TAB[tab.id];
  const m = o.modes[0];
  if (!need || !need.every((k) => m.inputs.includes(k))) return null;
  // "text to video" with a cloud model: hide its photo slot, that is what the next tab is for
  return { ...m, id: tab.id, inputs: tab.id === "t2v" ? m.inputs.filter((k) => k !== "image") : m.inputs };
}

// Can this model run, and what is missing? ready | download | nodisk | kaggle | paid | paidkey | locked
export function runState(state, o, mode) {
  if (o.backend !== "local") return state?.paid?.[o.backend] ? "paid" : "paidkey";
  if (o.fits) return o.installed ? "ready" : o.disk_ok === false ? "nodisk" : "download";
  if (mode ? mode.kaggle : o.kaggle) return "kaggle";
  return "locked";
}
const RANK = { ready: 0, download: 1, kaggle: 2, nodisk: 3, paid: 4, paidkey: 5, locked: 6 };

// Every model for a tab, best usable one first: [{o, mode, st}]
export function modelsFor(state, options, tab) {
  return options.map((o) => { const mode = modeFor(o, tab); return mode && { o, mode, st: runState(state, o, mode) }; })
    .filter(Boolean)
    .sort((a, b) => RANK[a.st] - RANK[b.st] || !!a.o.not_default - !!b.o.not_default || !!b.o.recommended - !!a.o.recommended
      || (a.o.backend !== "local") - (b.o.backend !== "local") || (b.o.quality || 0) - (a.o.quality || 0) || (b.o.speed || 0) - (a.o.speed || 0));
}

// Does a clip of this length and quality fit this computer's GPU? `max_work` = megapixels x seconds, measured per GPU size.
export const fitsGpu = (mode, quality, secs) =>
  !mode.max_work || !mode.size || Number(mode.size[quality] ?? mode.size.standard ?? 1) * Number(secs) <= mode.max_work + 0.01;
export const longest = (mode, quality) => Math.max(0, ...(mode.durations || []).filter((d) => fitsGpu(mode, quality, d)));
// The same settings, made shorter (or lower quality) until they run here.
export function fitParams(mode, params) {
  if (!mode.durations || fitsGpu(mode, params.quality || "standard", params.duration)) return params;
  const q = [params.quality || "standard", "standard", "draft"].find((x) => longest(mode, x)) || "draft";
  return { ...params, quality: q, duration: longest(mode, q) || mode.durations[0] };
}

// Seconds this job should take here, from the last measured run of the same model and mode. null = never measured.
// `runs` = this computer's own finished jobs with the same model and mode, newest first: the run with the closest settings
// is the best guide. Without one, the setup test is.
export function estimateSecs(o, mode, params = {}, runs = []) {
  const mp = (q) => Number(mode.size?.[q] ?? mode.size?.standard ?? 1);
  const work = (x) => mp(x.quality || "standard") * (mode.durations ? Number(x.duration || mode.durations[0]) : 1);
  const far = (x) => Math.abs(Math.log(work(x) / work(params)));
  const setup = o.tested?.[mode?.id];
  const t = runs.length ? runs.reduce((a, b) => (far(b) < far(a) - 0.01 ? b : a)) : setup?.ok ? setup : null;
  if (!t?.secs) return null;
  if (!mode.size && !mode.durations) return t.secs;
  if (!t.quality) return null;         // measured by an older version that didn't store the settings
  const load = Math.min(20, t.secs * 0.3);        // part of every run is loading the model
  const len = mode.durations && t.duration ? Number(params.duration || t.duration) / Number(t.duration) : 1;
  return load + (t.secs - load) * (mp(params.quality || "standard") / mp(t.quality)) * len;
}

export const SLOT_LABEL = {
  image: { i2v: "Start frame", flf2v: "First frame", motion: "Your character", replace: "Your character", avatar: "Photo of the person",
           duet: "Photo of two people", edit: "Image to edit", swap: "Main photo", cutout: "Photo to cut out", camera: "Your picture", style_ref: "Style reference", image: "Image to upscale", default: "Image" },
  image2: { flf2v: "Last frame", swap: "Person to put in", edit: "Second reference", default: "Second image" },
  video: { motion: "Video with the moves", replace: "Video to change", restyle: "Video to restyle", video: "Video to upscale", video2x: "Video to upscale",
           video4x: "Video to upscale", smooth: "Video to smooth", default: "Video" },
  audio: { avatar: "Voice clip", duet: "Voice of person 1", tts: "Voice to clone (optional)", default: "Audio" },
  audio2: { duet: "Voice of person 2", default: "Second audio" },
};
export const slotLabel = (key, modeId) => (SLOT_LABEL[key] || {})[modeId] || (SLOT_LABEL[key] || {}).default || key;
export const ACCEPT = { image: "image/*", image2: "image/*", video: "video/*", audio: "audio/*", audio2: "audio/*" };
export const SLOT_KEYS = ["image", "image2", "video", "audio", "audio2"];
export const slotKind = (key) => ACCEPT[key].split("/")[0];
export const KIND_WORD = { image: "a picture", video: "a video", audio: "a sound file" };

// The user's words inside a ready-made prompt. Their own full stop goes when the prompt goes on with one ("dawn." -> not "dawn..").
export const fillWords = (template, words) => {
  const w = (words || "").trim(), next = template.match(/\{prompt\}([.,;:])/)?.[1];
  const said = next && /[!?…]$/.test(w) && next === "." ? template.replace("{prompt}.", "{prompt}") : template;
  return said.replace("{prompt}", () => (next ? w.replace(/[.,;:]+$/, "") : w)).replace(/\s+\.\s*$/, ".").trim();
};
// Ready for another sentence behind it. One that ends inside quotes ("... today.") is already closed.
export const closed = (t) => (/[.!?…]["'”’)]*$/.test(t) ? t : `${t.replace(/[,;:]+$/, "")}.`);

export const ASPECTS = ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"];
export const QUALITY = [["draft", "Draft", "Fastest"], ["standard", "Standard", "Balanced"], ["high", "High", "Sharpest, slower"]];

// The photo slots that show a person: a saved character can go in with one click.
export const personSlot = (tool, key, modeId) => key === "image" && (tool === "lipsync" ? modeId === "avatar" : tool === "motion" || (tool === "video" && modeId === "i2v"));
// The tabs where words alone make the result: there a saved character can play in it.
export const personTab = (tool, tabId) => (tool === "image" && tabId === "t2i") || (tool === "video" && tabId === "t2v");
// The shape from the list that is closest to a photo, so a tall photo doesn't lose the top of a head in a wide video.
export const nearestShape = (w, h) => ASPECTS.filter((a) => a !== "21:9").map((a) => { const [x, y] = a.split(":").map(Number); return [a, Math.abs(Math.log((x / y) / (w / h)))]; })
  .sort((a, b) => a[1] - b[1])[0][0];
// Seconds these words take to say, for the hint under the box (about 15 letters a second; the real length is known once the voice is made).
export const sayTime = (text) => Math.max(1, Math.round((text || "").trim().length / 15));

// Motion, lip-sync and swaps put a real person's face or body in a new result: ask for consent first.
export const needsConsent = (tool, modeId) => (["motion", "lipsync"].includes(tool) && modeId !== "restyle") || ["swap", "replace"].includes(modeId);

// "How it works" headline and the short title of each step.
export const HOW_HEAD = {
  image: ["Make an image in three steps", ["Describe it", "Pick size and quality", "Generate"]],
  edit: ["Edit a photo in three steps", ["Add your photo", "Say what changes", "Generate"]],
  video: ["Make your video in three steps", ["Describe the shot", "Add photos if you like", "Generate"]],
  motion: ["Copy any move in three steps", ["Add your character", "Add the moves", "Generate"]],
  lipsync: ["Make a photo talk", ["Add a photo", "Type the words", "Generate"]],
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
          "Pick how you start: only words, a photo to bring to life, or a first and a last photo.",
          "Pick the length and press Generate. A 5-second clip takes a few minutes on a 12 GB card."],
  motion: ["Add a photo of your character.", "Add a video with the moves you want copied (dance, walk, gesture).",
           "Tick consent and press Generate. Your character copies the motion, frame by frame."],
  lipsync: ["Add a photo of the person (facing the camera works best).", "Type what the person says and pick a voice. Or add a voice clip of your own.",
            "Tick consent and press Generate. The photo talks in sync with the voice."],
  voice: ["Type the text to speak.", "Pick a voice, describe a new one in brackets, or add a clip to clone.",
          "Press Generate. Save the result, or send it to Lip Sync."],
  music: ["Describe the style: genre, instruments, mood, tempo.", "Add lyrics with [verse] / [chorus] tags, or write [instrumental].",
          "Pick the length and press Generate."],
  upscale: ["Add an image or a video.", "Pick 2× or 4× (or Smoother for more frames per second).",
            "Press Generate. Upscaling is the last step that makes AI results look clean."],
};

// ------------------------------------------------------------------ honest labels (where it runs, what it costs)
const PROVIDER = { fal: "fal.ai", gemini: "Gemini", kaggle: "Kaggle" };
export const providerName = (b) => PROVIDER[b] || b;

// One line under a tool's headline: where this job runs and whether it costs money. Never "free" for paid models.
export function whereLine(s, o) {
  if (!o) return "";
  if (o.backend !== "local") return `Paid: ${o.price} with your ${providerName(o.backend)} key (beta).`;
  if (s?.backend === "kaggle") return `Runs free on your Kaggle account${o.kaggle_beta ? " (beta on Kaggle)" : ""}.`;
  if (!o.fits) {
    return o.kaggle ? (SITE ? "For bigger graphics cards. It also runs free on Kaggle." : "Too big for this computer: it runs free on Kaggle.")
      : `Needs a graphics card${o.needs?.vram ? ` with ${o.needs.vram} GB` : ""}. Not on Kaggle yet; paid models (beta) work with your own key.`;
  }
  return SITE ? "Runs on your own computer, free." : "Made on this computer, free.";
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
// A name for a saved file that says what it is: "a-fox-in-a-misty-forest-2026-12-26-1432.png"
const NO_WORDS = { cutout: "cut-out", image: "sharper-picture", video: "sharper-clip", video2x: "sharper-clip", video4x: "sharper-clip", smooth: "smoother-clip" };
export function fileName(j, out, i = 0) {
  const words = (j.params?.prompt || "").replace(/^\([^)]*\)\s*/, "").normalize("NFC").toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}\u200c\u200d]+/gu) || [];
  const d = j.created && new Date(j.created * 1000), two = (n) => String(n).padStart(2, "0");
  const when = d && `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
  let name = "";
  for (const w of words.slice(0, 7)) { if (name.length + w.length > 44) break; name += (name && "-") + w; }
  return `${[name || NO_WORDS[j.mode] || j.tool || "homefield", when, i > 0 && i + 1].filter(Boolean).join("-")}.${(out.name || out.url).split(".").pop()}`;
}

// A queued job that nothing is waiting for: it starts this moment. One job at a time per place (three for paid services).
const lane = (j) => (isPaid(j.backend) ? "paid" : j.backend);
export const startsNow = (j, jobs) => j.status === "queued" && jobs.filter((x) => x.id !== j.id && lane(x) === lane(j)
  && (x.status === "running" || (x.status === "queued" && x.created < j.created))).length < (lane(j) === "paid" ? 3 : 1);
// Queued jobs can always be cancelled; a running one only on this PC.
export const canStop = (j) => j.status === "queued" || (j.status === "running" && j.backend === "local");

export const isPaid = (backend) => !["local", "kaggle"].includes(backend);
export const money = (x) => `$${x < 0.1 ? x.toFixed(3) : x.toFixed(2)}`;

// Kokoro voice ids ("af_heart") as people read them ("Heart · US English, female"). Other voices pass through.
const KOKORO_LANG = { a: "US English", b: "UK English", e: "Spanish", f: "French", h: "Hindi", i: "Italian",
                      j: "Japanese", p: "Portuguese", z: "Chinese" };
export function voiceLabel(v) {
  const m = /^([a-z])([fm])_([a-z0-9]+)$/i.exec(v || "");
  if (!m) return v;
  return `${m[3].charAt(0).toUpperCase()}${m[3].slice(1)} · ${KOKORO_LANG[m[1].toLowerCase()] || m[1].toUpperCase()}, ${m[2].toLowerCase() === "f" ? "female" : "male"}`;
}
// The same voices in groups by language, for a long list: [["US English", [ids]], ...]
export function voiceGroups(list) {
  const m = new Map();
  for (const v of list) {
    const lang = /^[a-z][fm]_/.test(v) ? KOKORO_LANG[v[0]] || "Other" : "Voices";
    if (!m.has(lang)) m.set(lang, []);
    m.get(lang).push(v);
  }
  return [...m];
}
