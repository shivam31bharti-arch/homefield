// The pictures and clips that come with Homefield, so the studio never opens on empty boxes.
// Made with Homefield's own local models (Z-Image Turbo, Wan 2.2 and Kokoro, all Apache-2.0), except horse.mp4 on the
// Create Video card: made with Higgsfield (first frame Nano Banana 3, video Seedance 2.6), 22 Dec 2026; and
// motion.mp4 on the Motion Control card: its first 2 s are real footage ("A Woman Dancing" by Yan Krukau, Pexels
// video 7315669, free Pexels licence), the next 6 s are Higgsfield Genjutsu motion transfers of that same dance.
// Files: webui/public/showcase -> /static/showcase.
import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";

const at = (f) => `${import.meta.env.BASE_URL}showcase/${f}`;
const img = (name) => ({ kind: "image", url: at(`${name}.webp`) });
const clip = (name) => ({ kind: "video", url: at(`${name}.mp4`), poster: at(`${name}-poster.webp`) });

// The big cards at the top of Explore
export const FEATURE_ART = { image: img("bike"), video: clip("horse"), motion: clip("motion") };
// One picture per tool, for the tool cards and the "How it works" steps
export const TOOL_ART = { image: img("fashion"), edit: img("goldface"), video: clip("dragon"), motion: clip("motion"),
                          lipsync: img("anchor"), voice: img("voice"), music: img("music"), upscale: img("house") };
export const FAN_ART = { image: ["astronaut", "fashion", "anime", "robot"], edit: ["goldface", "fashion", "rain", "robot"],
                         video: ["horse", "bike", "whale", "dragon"], motion: ["motion", "astronaut", "robot", "bike"],
                         lipsync: ["goldface", "anchor", "rain", "fashion"], voice: ["voice", "anchor", "music", "rain"],
                         music: ["music", "voice", "anime", "bike"], upscale: ["house", "whale", "shoe", "dragon"] };
export const fanArt = (tool) => (FAN_ART[tool] || FAN_ART.image).map((n) => at(`${n}.webp`));
export const toolThumb = (tool) => TOOL_ART[tool].poster || TOOL_ART[tool].url;
export const WIDE_ART = { cloud: img("whale"), upscale: img("house") };

// The inspiration wall. "Use" puts the prompt into the right tool.
export const WALL = [
  { tool: "video", art: clip("dragon"), size: "w2", name: "Ice dragon",
    prompt: "The ice dragon spreads its wings and roars, snow bursts off the castle towers, glowing blue eyes, drifting clouds, slow cinematic push in" },
  { tool: "image", art: img("goldface"), name: "Gold leaf portrait",
    prompt: "Dramatic close-up portrait of a man with gold leaf patterns painted across his face, black turtleneck, black background, single warm key light, intense gaze, luxury campaign photography" },
  { tool: "image", art: img("rain"), name: "Neon rain",
    prompt: "Cinematic portrait of a woman holding a transparent umbrella in heavy rain at night, neon signs blurred behind her, red and teal reflections, shallow depth of field, film grain" },
  { tool: "image", art: img("whale"), size: "w2", name: "Deep blue",
    prompt: "Underwater cinematic wide shot, a tiny freediver beside an enormous humpback whale, sun rays piercing deep turquoise water, silver bubbles, epic sense of scale" },
  { tool: "image", art: img("anime"), size: "w2", name: "Floating islands",
    prompt: "Anime film still, a traveller in a long dark coat and a red scarf on a grassy cliff, floating islands with waterfalls and a white airship at golden sunset, towering painterly clouds, vibrant colours" },
  { tool: "image", art: img("robot"), name: "Mars gardener",
    prompt: "Stylised 3D animated film still, a small round friendly robot gardener watering glowing plants inside a glass greenhouse on Mars, warm sunset light, charming character design" },
  { tool: "image", art: img("fashion"), name: "Cobalt editorial",
    prompt: "High-fashion editorial photo of a woman with copper curly hair and freckles wearing a sculptural cobalt blue coat, hard orange rim light, deep teal studio backdrop, magazine quality, 85mm" },
  { tool: "image", art: img("shoe"), size: "w2", name: "Liquid chrome",
    prompt: "Hero product shot, a translucent running shoe floating in mid-air, liquid chrome splashing around it, magenta and electric blue rim lights, pure black background, commercial photography" },
];

// Default results, shown until the user has made something of their own (Explore's "Your creations", a tool's
// History, Assets). Each is marked "Sample": it can be played, copied and downloaded, never rerun or deleted.
// All made with Homefield's own models; the voice was made by Kokoro on a laptop with no graphics card in 5.5 s.
const sample = (tool, kind, file, model_name, prompt, params = {}, extra = {}) =>
  ({ id: `sample-${tool}`, sample: true, status: "done", tool, model_name, backend: "local", created: 0,
     params: { prompt, ...params }, outputs: [{ name: file, kind, url: at(file) }], ...extra });
export const SAMPLES = {
  voice: sample("voice", "audio", "sample-voice.mp3", "Kokoro (CPU)",
                "Hi! I am a sample voice from Homefield. I was made on a laptop with no graphics card, in a few seconds, for free.",
                { voice: "af_heart" }, { took: 5.5 }),
  image: sample("image", "image", "fashion.webp", "Z-Image Turbo", WALL.find((w) => w.name === "Cobalt editorial").prompt, { aspect: "4:3" }),
  video: sample("video", "video", "dragon.mp4", "Wan 2.2", WALL.find((w) => w.name === "Ice dragon").prompt, { aspect: "16:9" }),
};
export const SAMPLE_NOTE = "Sample made with Homefield's own models. Your own results appear here.";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Plays only while it is on screen, so a page full of clips doesn't eat memory and CPU during a job.
export function LoopVideo({ src, poster, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || still()) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  return <video ref={ref} src={src} poster={poster} aria-label={label} muted loop playsInline preload={poster ? "none" : "metadata"} />;
}

export function ArtMedia({ art, label = "" }) {
  return art.kind === "video" ? <LoopVideo src={art.url} poster={art.poster} label={label || undefined} /> : <img src={art.url} alt={label} loading="lazy" />;
}

// One clip with the moves, then the characters that copy them, side by side in a single file
// (motion-strip.mp4) so they can never drift apart. CAST names the columns; the demo is hidden while it is empty.
export const CAST = [];

export function MotionStrip() {
  if (!CAST.length) return null;
  return (
    <figure className="mstrip" style={{ "--n": CAST.length }}>
      <LoopVideo src={at("motion-strip.mp4")} poster={at("motion-strip-poster.webp")}
                 label="The moves on the left, and characters copying them" />
      <figcaption>{CAST.map((c, i) => <span key={c} className={i ? "" : "src"}>{i ? c : <><Icon name="film" size={13} />{c}</>}</span>)}</figcaption>
    </figure>
  );
}

export function MotionShow() {
  const { go } = useStore();
  if (!CAST.length) return null;
  return (
    <section className="mshow">
      <div className="mshow-head">
        <div><span className="promo-pill">Motion Control</span><h2>One move. <em>Any character.</em></h2></div>
        <div className="mshow-side"><p>Film a dance, a walk or a gesture. Add one picture of a character, and it copies every move.</p>
          <button className="btn accent" onClick={() => go("motion")}>Try Motion Control<Icon name="arrowR" size={15} /></button></div>
      </div>
      <MotionStrip />
    </section>
  );
}

export function Inspiration() {
  const { patchSel, go } = useStore();
  const use = (w) => { patchSel(w.tool, (x) => { x.params.prompt = w.prompt; x.preset = null; }); go(w.tool); };
  return (
    <div className="insp">
      {WALL.map((w) => (
        <button key={w.name} className={`insp-card ${w.size || ""}`} onClick={() => use(w)} aria-label={`Use the prompt of ${w.name}`}>
          <ArtMedia art={w.art} />
          <span className="insp-over"><b>{w.name}</b><small>{w.prompt}</small></span>
          <span className="insp-use"><Icon name="wand" size={13} />Use prompt</span>
        </button>
      ))}
    </div>
  );
}
