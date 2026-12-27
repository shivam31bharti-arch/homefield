// Words and rules of v2 that are not in the shared files (../../src/tools.js, store.jsx, api.js).
import { APPS } from "../../src/apps";
import { ASPECTS, closed, fillWords, fitsGpu, isPaid, longest, providerName, QUALITY, TABS, voiceLabel } from "../../src/tools";
import { SITE } from "./site";

// Short names for the eight things you can make. The keys are the pages and the API's tool ids.
export const NAME = {
  video: { tab: "Video", icon: "film", h: "Make a video", ask: "Describe the shot: who, where, what moves, what the camera does, what you hear." },
  image: { tab: "Picture", icon: "image", h: "Make a picture", ask: "Describe the picture: subject, place, light, style." },
  edit: { tab: "Edit", icon: "wand", h: "Edit a photo", ask: "Say the one thing to change. Everything else stays." },
  motion: { tab: "Move", icon: "run", h: "Copy a move", ask: "Describe your person and the place around them." },
  lipsync: { tab: "Talk", icon: "mouth", h: "Make a photo talk", ask: "How do they say it? Calm, happy, to the camera?" },
  voice: { tab: "Voice", icon: "mic", h: "Make a voice", ask: "Type what the voice should say." },
  music: { tab: "Music", icon: "music", h: "Make music or a sound", ask: "Describe the music or the sound: style, instruments, mood." },
  upscale: { tab: "Sharper", icon: "sparkle", h: "Make it sharper", ask: "" },
};
export const TOOL_ORDER = ["video", "image", "edit", "motion", "lipsync", "voice", "music", "upscale"];

// "5 min 40 sec" for the numbers people wait for
export const wait = (s) => {
  s = Math.max(1, Math.round(s));
  if (s < 60) return `${s} sec`;
  if (s < 600) { const r = Math.round((s % 60) / 10) * 10; return r === 60 ? `${Math.floor(s / 60) + 1} min` : `${Math.floor(s / 60)} min${r ? ` ${r} sec` : ""}`; }
  return s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} hours`;
};
export const mmss = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
export const gb = (n) => `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} GB`;

// The graphics cards people have, by their memory, and the one that is nearest to this PC (0 = none).
export const SIZES = [[6, "6 GB"], [8, "8 GB"], [12, "12 GB"], [16, "16 GB"], [24, "24 GB"], [32, "32 GB +"]];
export const cardSize = (m) => (m.runtime === "cpu" ? 0 : [[30, 32], [22, 24], [15, 16], [11, 12], [7.5, 8], [5.5, 6]].find(([least]) => m.vram_gb >= least)?.[1] || 0);

export const working = (j) => j.status === "queued" || j.status === "running";
export const where = (j) => (j.backend === "local" ? (SITE ? "on a home PC" : "on this PC") : `on ${providerName(j.backend)}`);
export const kindOf = (j) => j.outputs?.[0]?.kind || (["voice", "music"].includes(j.tool) ? "audio" : ["video", "motion", "lipsync"].includes(j.tool) ? "video" : "image");

// A short name for a result: the first words of its prompt.
export function titleOf(j) {
  const p = (j.params?.prompt || "").replace(/^\([^)]*\)\s*/, "").trim();
  if (p) { const s = p.split(/[.,:;!?\n]/)[0].trim(); const n = s[0].toUpperCase() + s.slice(1); return n.length > 46 ? `${n.slice(0, 44).replace(/\s+\S*$/, "")}…` : n; }
  return j.mode === "cutout" ? "Cut-out" : j.tool === "upscale" ? (j.mode === "smooth" ? "Smoother clip" : "Sharper copy") : NAME[j.tool]?.tab || "Result";
}

export function factsOf(j) {
  const p = j.params || {}, visual = !["voice", "music", "upscale"].includes(j.tool);
  return [visual && p.aspect, visual && p.quality && p.quality[0].toUpperCase() + p.quality.slice(1),
          p.duration && (p.duration >= 60 ? `${p.duration / 60} min long` : `${p.duration} sec long`), voiceLabel(p.voice), p.camera,
          p.multiplier && `${p.multiplier}× frames`, p.seed != null && p.seed !== "" && `Seed ${p.seed}`].filter(Boolean);
}

// What the big button does right now: make | download | downloading | key | nodisk | off
export function readiness(state, { s, o, st }) {
  if (s.backend === "kaggle") return state.kaggle.configured ? "make" : "key";
  if (st === "locked") return "off";
  if (st === "nodisk") return "nodisk";
  if (st === "paidkey") return "key";
  if (st === "download") return state.downloads?.[o.id]?.status === "running" ? "downloading" : "download";
  return "make";
}

// ------------------------------------------------------------------ the choices of a page, the same on the home page and the create pages
export const SHAPES = { "1:1": ["Square", "square"], "16:9": ["Wide", "wide"], "9:16": ["Tall", "ratio"], "4:3": ["Classic", "wide"], "3:4": ["Portrait", "ratio"], "21:9": ["Cinema", "cinema"] };
export const long = (d) => (d >= 60 ? `${d / 60} min` : `${d} seconds`);
export const RUNS = (x) => !["locked", "nodisk", "paidkey"].includes(x.st);

// What can be chosen with this model, each as [{value, label, sub, disabled}] or null when it has no such choice.
export function choicesOf(tool, { s, mode, inputs, durations, local }) {
  const p = s.params, here = local && s.backend !== "kaggle", sized = inputs.has("aspect") || inputs.has("width");
  const len = durations && (inputs.has("duration") || inputs.has("frames")) && tool !== "upscale";
  const cap = len && here && mode.max_work;                     // this graphics card has a measured limit
  const voiceCap = here && !durations && inputs.has("audio") && inputs.has("duration") && mode.max_work;      // as long as the voice clip
  const fit = (q, sub) => (voiceCap ? `${sub}. Voice up to ${Math.floor(voiceCap / Number(mode.size?.[q] ?? mode.size?.standard ?? 1) + 0.01)} seconds on this PC` : cap && longest(mode, q) < Math.max(...durations) ? `${sub}. Up to ${longest(mode, q)} seconds on this PC` : sub);
  const tooLong = (d) => (cap && !fitsGpu(mode, p.quality || "standard", d) ? { disabled: true, sub: fitsGpu(mode, "standard", d) ? "Pick Standard for this" : fitsGpu(mode, "draft", d) ? "Pick Draft for this" : "Needs a bigger graphics card" } : {});
  return {
    keeps: sized && mode.keeps_shape ? (mode.size?.shape_of === "video" ? "clip" : "photo") : null,
    aspect: sized && !mode.keeps_shape ? ASPECTS.map((a) => ({ value: a, label: `${SHAPES[a][0]} ${a}`, icon: SHAPES[a][1] })) : null,
    duration: len ? durations.map((d) => ({ value: d, label: long(d), ...tooLong(d) })) : null,
    quality: local && (sized || inputs.has("megapixels")) ? QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub: fit(v, sub) })) : null,
    count: inputs.has("prompt") && ["image", "edit"].includes(tool) ? [1, 2, 3, 4].map((n) => ({ value: n, label: n === 1 ? "1 picture" : `${n} pictures` })) : null,
  };
}

// One line about a model: where it runs, how long it takes, if it makes sound.
export function modelLine({ o, mode, st }, params, howLong) {
  const size = o.download_gb ?? o.needs?.disk, secs = st === "ready" ? howLong(o, mode, params) : null;
  const from = SITE && (o.needs?.vram ? `For cards from ${o.needs.vram} GB` : "Runs on any computer");
  return [{ ready: from || "On this PC", download: from || `${size} GB to download`, kaggle: "Free on Kaggle", nodisk: `Needs ${Math.ceil(size + 2)} GB of free disk`, locked: o.why_not || "Too big for this PC" }[st] || `${o.price}, beta`,
          secs && `about ${wait(secs)}${SITE && o.needs?.vram ? " on 12 GB" : ""}`, o.audio && "with sound", o.fits && o.memory_note?.ok && o.memory_note.short].filter(Boolean).join(", ");
}

// The models of a page in three groups: free ones that run here, paid ones, and the ones this computer can't use.
export function modelGroups(all) {
  const paid = all.filter((x) => isPaid(x.o.backend)), off = all.filter((x) => ["locked", "nodisk"].includes(x.st));
  return { paid, off, open: all.filter((x) => !paid.includes(x) && !off.includes(x)) };
}

// "Plain advice. Details: <engine text>": the advice without raw links or exception names, and the details apart.
export function friendly(raw) {
  const [advice, details = ""] = (raw || "Something went wrong.").split(" Details: ");
  if (/^Kaggle push failed: 4\d\d/.test(advice)) return ["Kaggle didn't accept the job. Check your Kaggle token in Settings, then try again.", advice];
  if (/^Kaggle setup failed/.test(advice)) return ["The Kaggle worker didn't start. Try again: Kaggle gives you a fresh machine each time.", advice];
  if (/reports 0 installed options|not in list/.test(advice)) return ["A model file is missing. Ask your AI helper to fix Homefield (in OpenCode, type /fix), then try again.", advice];
  if (/has no attribute|Traceback|unexpected keyword|object is not/.test(advice)) return ["The model stopped with an error. Try again, or ask your AI helper to fix Homefield (in OpenCode, type /fix).", advice];
  if (/^\s*[{[]/.test(advice)) return ["The engine refused this job. Try again, or ask your AI helper to fix Homefield (in OpenCode, type /fix).", advice];
  const clean = advice.replace(/Press Rerun\./, "Press Try again.").replace(/\s*(for url:)?\s*https?:\/\/\S+/g, "").replace(/\b\w*(Error|Exception): /g, "").trim();
  return [clean.slice(0, 220), details || (clean === advice ? "" : advice)];
}

// ------------------------------------------------------------------ ready-made looks (catalog/presets.yaml)
export const presetsFor = (cat, tool, modelId, mode) => (cat?.presets?.[tool] || []).filter((p) =>
  !(p.group === "camera" && mode.choices?.camera) && (!p.applies_to || p.applies_to.some((a) => a === modelId || a === `${modelId}:${mode.id}`)));

// Two kinds: a template wraps the user's own words; an `append` look or camera move is one sentence that can stand anywhere in
// them. `all` = every preset of this page, so one can be added or taken out whatever came after it.
const cut = (text, list) => list.reduce((t, q) => (t.includes(q.append) ? t.replace(q.append, "").replace(/ {2,}/g, " ").trim() : t), text);
const sentences = (text, all) => all.filter((q) => q.append && text.includes(q.append)).sort((a, b) => text.indexOf(a.append) - text.indexOf(b.append));
const add = (text, list) => list.reduce((t, q) => (t ? `${closed(t)} ${q.append}` : q.append), text.trim());
const bare = (text, all) => cut(text, sentences(text, all)).trim().replace(/[.,;]+$/, "");

export const presetOn = (p, sel, all) => { const t = sel.params.prompt || ""; return p.append ? t.includes(p.append) : sel.preset?.id === p.id && bare(t, all) === bare(sel.preset.out, all); };

// sel.preset keeps the words from before, so a second look never wraps the first one.
export function putPreset(sel, p, group, all) {
  const now = sel.params.prompt || "";
  if (p.append) { sel.params.prompt = add(cut(now, group.filter((q) => q.append)), [p]); return; }
  const kept = sentences(now, all), on = sel.preset && bare(now, all) === bare(sel.preset.out, all), raw = on ? sel.preset.raw : cut(now, kept);
  const out = fillWords(p.template, raw.trim() || p.example);
  sel.params.prompt = kept.length ? add(out, kept) : out;
  sel.preset = { id: p.id, raw, out };
}
export function dropPreset(sel, p, all) {
  const now = sel.params.prompt || "";
  if (p.append) { sel.params.prompt = cut(now, [p]); return; }
  const kept = sentences(now, all), raw = sel.preset?.raw || "";
  sel.params.prompt = kept.length ? add(raw, kept) : raw;
  sel.preset = null;
}

// "Best quality" and "Fastest" among the free models that can really be used here.
export function tagsOf(list) {
  const own = list.filter((x) => x.o.backend === "local" && !x.o.not_default && ["ready", "download", "kaggle"].includes(x.st));
  if (own.length < 2) return {};
  const best = own.reduce((a, b) => (b.o.quality > a.o.quality ? b : a)), fast = own.reduce((a, b) => (b.o.speed > a.o.speed ? b : a));
  return { [fast.o.id]: "Fastest", [best.o.id]: "Best quality" };
}

// The one-click apps, each with the model it would use here, or the reason it can't run.
export const appsHere = (tabModels, keep = () => true) => APPS.filter(keep).map((a) => {
  const list = tabModels(a.tool, TABS[a.tool].find((t) => t.id === a.tab)).filter((x) => x.o.backend === "local");
  const best = list.find((x) => ["ready", "download", "kaggle"].includes(x.st));
  return { ...a, best, why: best ? "" : list.find((x) => x.st === "locked")?.o.why_not || "needs free disk space" };
});

// ------------------------------------------------------------------ "Not right? Fix it"
export const REASONS = {
  changed: ["It changed my photo", "Keeps the same face, shape and clothes"], generic: ["Looks generic", "Makes it specific and memorable"],
  messy: ["Messy details", "Fewer things, one clear subject"], flat: ["Flat and dull", "More depth, light and contrast"],
  still: ["Barely moves", "One strong action and a camera move"], warped: ["Bends or flickers", "Slower, simpler movement"],
};
const REASONS_FOR = { image: ["generic", "messy", "flat"], edit: ["messy", "flat"], video: ["generic", "still", "warped", "messy", "flat"],
                      motion: ["warped", "messy", "generic"], lipsync: ["warped", "messy"], music: ["generic"] };
export const reasonsFor = (j) => [...(j.tool === "video" && j.files?.image ? ["changed"] : []), ...REASONS_FOR[j.tool]];
export const canFix = (j) => j.status === "done" && !!REASONS_FOR[j.tool] && !!j.params?.prompt;

// What can be done next with a result: [action of the store, words, icon]
export const nextSteps = (j) => ({ image: [["animate", "Make it move", "film"], ["edit", "Edit it", "wand"], ["upscale", "Sharper", "sparkle"], ["cutout", "Cut out", "cut"]],
                                   video: [["upscale", "Sharper", "sparkle"], ["smooth", "Smoother", "smooth"], ["restyle", "Restyle it", "wand"]],
                                   audio: j.mode === "sfx" ? [] : [["lipsync", j.tool === "music" ? "Make a photo sing it" : "Make a photo say it", "mouth"]] }[j.outputs?.[0]?.kind] || []);

// Every local model once, with the tools that use it.
export function localModels(toolOptions) {
  const seen = new Map();
  for (const t of TOOL_ORDER) for (const o of toolOptions(t).filter((x) => x.backend === "local")) { if (seen.has(o.id)) seen.get(o.id).tools.push(t); else seen.set(o.id, { o, tools: [t] }); }
  return [...seen.values()];
}

// Set by the home page's "Make it": the create screen starts this tool as soon as it opens.
export const auto = { tool: null };
