// The online preview has no studio behind it. This file answers like one, from data.json (scripts/site_data.py).
// Everything that would make, save, delete or download something opens the "Get Homefield" window instead.
import { CLIPS, film, pic, SHAPE, sound } from "../src/clips";
import { ASK, PREVIEW } from "../src/site";
import data from "./data.json";
import "./site.css";

export { fmtSecs, shortGpu, timeAgo } from "../../src/api";

window.EventSource = class { close() {} };             // no live updates without a studio
localStorage.removeItem("hf.sel.v2");                  // a file added on the last visit is gone, so start fresh

// The library shows our own examples, each with the model that made it: [how `by` starts, model id, page, mode]
const MODEL = [["MiniMax H3", "h3-flex", "video", "t2v"], ["Z-Image", "z-image-turbo", "image", "t2i"], ["Krea", "krea2-turbo", "image", "t2i"], ["FLUX.3", "flux3-klein", "edit", "edit"],
               ["Wan 2.2 + FastWan", "wan22-5b-fast", "video", "i2v"], ["Wan 2.2 5B", "wan22-5b", "video", "t2v"], ["Wan 2.2 Fun", "wan22-5b-control", "motion", "restyle"], ["Wan Animate", "wan-animate-2", "motion", "motion"],
               ["ACE", "ace-music-flash", "music", "song"], ["Stable Audio", "stable-audio-3", "music", "sfx"], ["Kokoro", "kokoro", "voice", "tts"]];
const SHOWN = ["tiger", "gold", "bird", "look-clay", "fox", "whale", "rain", "vinyl", "dance", "anime", "bike", "look-outfit", "food", "restyle", "shoe", "dragon", "fashion", "mic", "nook", "astronaut", "look-neon", "greenhouse", "storm", "boat", "look-drawn", "bicycle"];
const NEAR = [["16:9", 1.6], ["4:3", 1.2], ["1:1", 0.9], ["3:4", 0.7], ["9:16", 0]];
const jobs = SHOWN.map((id, i) => {
  const c = CLIPS[id], [, model, tool, mode] = MODEL.find(([by]) => c.by.startsWith(by)), kind = c.audio ? "audio" : c.clip ? "video" : "image";
  const url = c.audio ? sound(c.audio) : c.clip ? film(id) : pic(id), aspect = NEAR.find(([, r]) => (SHAPE[id] || 1.733) >= r)[0];
  return { id, created: 1e9 - i, tool, model, model_name: c.by.split(/[,.] /)[0], mode, backend: c.by.includes("Kaggle") ? "kaggle" : "local", status: "done", progress: 1,
           params: { prompt: c.words, ...(kind !== "audio" && { aspect }) }, files: {}, outputs: [{ name: url.split("/").at(-1), kind, url }], error: null };
});

let files = 0;
const mixed = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const ask = () => { window.dispatchEvent(new Event(ASK)); throw new Error(PREVIEW); };

export async function api(path, { method = "GET", body } = {}) {
  if (method === "GET") return { "/api/state": data.state, "/api/catalog": data.catalog, "/api/jobs": { jobs }, "/api/voices": data.voices }[path] || ask();
  if (path === "/api/upload") {                        // the file stays in this browser
    const f = body.get("file");
    return { id: `here-${files += 1}`, name: f.name, kind: f.type.split("/")[0], url: URL.createObjectURL(f) };
  }
  if (path === "/api/ai/prompt" && body.action === "ideas" && !body.prompt?.trim()) return { prompts: mixed(data.ideas[body.tool] || data.ideas.image).slice(0, 5), by: "Homefield's own list", source: "builtin" };
  return ask();
}
