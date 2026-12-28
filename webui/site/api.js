// The online preview has no studio behind it. This file answers like one, from data.json (scripts/site_data.py).
// Everything that would make, save, delete or download something opens the "Get Homefield" window instead.
import { FILM_EXAMPLE, fileOf, H3_WALL, picOf, WALL } from "../src/showcase";
import { ASK, PREVIEW } from "../src/site";
import data from "./data.json";
import "./site.css";

export { fmtSecs, shortGpu } from "../src/api";
export const timeAgo = () => "Example";

window.EventSource = class { close() {} };             // no live updates without a studio
for (const k of ["hf.sel.v2", "hf.refs.v1", "hf.film.v1"]) localStorage.removeItem(k);      // a file added on the last visit is gone, so start fresh

// Assets shows our own examples: [file, model id, its name, page, mode, the words, other settings]
const words = (name) => [...H3_WALL, ...WALL].find((w) => w.name === name).prompt;
const H3 = ["h3-flex", "MiniMax H3"], Z = ["z-image-turbo", "Z-Image Turbo", "image", "t2i"], TALK = "Hello! I was a single photo a minute ago. Then somebody typed these words, picked a voice, and pressed one button.";
const EXAMPLES = [
  ["bird.mp4", ...H3, "video", "t2v", words("First light")], ["goldface.webp", ...Z, words("Gold leaf portrait"), { aspect: "3:4" }], ["tiger.mp4", ...H3, "video", "t2v", words("Snow tiger")],
  ["fashion.webp", ...Z, words("Cobalt editorial"), { aspect: "4:3" }], ["film.mp4", "film", "Short film", "film", "film", FILM_EXAMPLE.plan.title, { say: FILM_EXAMPLE.plan.say, say_voice: "af_heart", music_style: FILM_EXAMPLE.plan.style }],
  ["lofi.mp3", "ace-music-flash", "ACE Music V1 Flash", "music", "song", "Upbeat lo-fi hip hop with soft piano"], ["fox.webp", "krea2-turbo", "Krea 2 Turbo", "image", "t2i", "A watercolor fox in a misty forest", { aspect: "1:1" }],
  ["whale.mp4", ...H3, "video", "i2v", words("Whale song")], ["rain.webp", ...Z, words("Neon rain"), { aspect: "3:4" }], ["food.webp", ...Z, words("Maple pour"), { aspect: "4:3" }],
  ["talk.mp4", "ltx-2.3-avatar", "LTX-2.3 Talking Avatar", "lipsync", "avatar", "", { say: TALK, say_voice: "bf_emma" }], ["anime.webp", ...Z, words("Floating islands"), { aspect: "16:9" }],
  ["dragon.mp4", ...H3, "video", "t2v", words("Dragon fire")], ["bicycle.webp", ...Z, words("Red bicycle"), { aspect: "1:1" }], ["shoe.webp", ...Z, words("Liquid chrome"), { aspect: "16:9" }],
  ["sample-voice.mp3", "kokoro", "Kokoro", "voice", "tts", "Hi! I am a sample voice from Homefield. I was made on a laptop with no graphics card, in a few seconds, for free.", { voice: "af_heart" }],
  ["thunder.mp3", "stable-audio-3", "Stable Audio 3", "music", "sfx", "Thunder rolling over a city, heavy rain"], ["boat.mp4", "wan22-5b", "Wan 2.2 5B", "video", "t2v", "A paper boat floating on a calm lake at sunrise"],
];
const KIND = { mp4: "video", mp3: "audio", webp: "image" };
const jobs = EXAMPLES.map(([file, model, model_name, tool, mode, prompt, more], i) => {
  const kind = KIND[file.split(".").pop()];
  return { id: `ex${i}`, created: 1e9 - i, tool, model, model_name, mode, backend: file === "thunder.mp3" ? "kaggle" : "local", status: "done", progress: 1, error: null, files: {},
           params: { prompt, ...(kind === "video" && { aspect: "16:9" }), ...more }, outputs: [{ name: file, kind, url: fileOf(file) }] };
});
const characters = [{ id: "nora", name: "Nora", url: picOf("nora").url, created: 0 }];      // the made-up person of our own examples
let files = 0;
const mixed = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const ask = () => { window.dispatchEvent(new Event(ASK)); throw new Error(PREVIEW); };

export async function api(path, { method = "GET", body } = {}) {
  if (method === "GET") return { "/api/state": data.state, "/api/catalog": data.catalog, "/api/jobs": { jobs }, "/api/characters": { characters }, "/api/voices": data.voices }[path] || ask();
  if (path === "/api/upload") {                        // the file stays in this browser
    const f = body.get("file");
    return { id: `here-${files += 1}`, name: f.name, kind: f.type.split("/")[0], url: URL.createObjectURL(f) };
  }
  if (path === "/api/ai/prompt" && body.action === "ideas" && !body.prompt?.trim()) return { prompts: mixed(data.ideas[body.tool] || data.ideas.image).slice(0, 5), by: "Homefield's own list", source: "builtin" };
  return ask();
}
