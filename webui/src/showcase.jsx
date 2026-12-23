// The pictures and clips that come with Homefield, so the studio never opens on empty boxes.
// Made with Homefield's own local models, except two clips made with a paid online studio, NOT with Homefield:
//   horse.mp4 (first frame Nano Banana 3, video Seedance 2.6), 22 Dec 2026;
//   motion.mp4: its first 2 s are real footage ("A Woman Dancing" by Yan Krukau, Pexels video 7315669, free Pexels licence),
//   the next 4 s are motion transfers of that same dance; motion.webp is a frame of it.
// Pictures and voice: Z-Image Turbo, Krea 2 Turbo, FLUX.3 Image Klein, Kokoro. app-restyle.mp4: Wan 2.2 Fun
// Control over tiger.mp4. bike, whale, saturn, tiger, dragon.mp4 and dragonflf.mp4: MiniMax H3 (6-step) on a 12 GB RTX 5070, Dec 2026
// (Powered by MiniMax H3). app-*.webp: the edit presets run with FLUX.3 Image Klein on portraits of a different made-up
// person for every card, and on rain.webp and whale.webp.
// Files: webui/public/showcase -> /static/showcase.
import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";

const at = (f) => `${import.meta.env.BASE_URL}showcase/${f}`;
const img = (name) => ({ kind: "image", url: at(`${name}.webp`) });
const clip = (name) => ({ kind: "video", url: at(`${name}.mp4`), poster: at(`${name}-poster.webp`) });

// The big cards at the top of Explore
export const FEATURE_ART = { animate: clip("bike"), video: clip("horse"), motion: clip("motion") };
// One picture per tool, for the tool cards and the "How it works" steps
// The dragon: close-up (dragonflf) in small places, wide shot (dragon) in big ones.
export const TOOL_ART = { image: img("fashion"), edit: img("goldface"), video: clip("dragonflf"), motion: clip("motion"),
                          lipsync: img("anchor"), voice: img("voice"), music: img("music"), upscale: img("house") };
export const FAN_ART = { image: ["astronaut", "fashion", "anime", "food"], edit: ["app-relight", "app-outfit", "app-hairstyle", "app-neon-light"],
                         video: ["horse", "bike", "whale", "dragonflf"], motion: ["motion", "astronaut", "app-restyle-poster", "bike"],
                         lipsync: ["goldface", "anchor", "rain", "fashion"], voice: ["voice", "anchor", "music", "rain"],
                         music: ["music", "voice", "anime", "bike"], upscale: ["house", "whale", "shoe", "dragonflf"] };
export const fanArt = (tool) => (FAN_ART[tool] || FAN_ART.image).map((n) => at(`${n}.webp`));
export const toolThumb = (tool) => TOOL_ART[tool].poster || TOOL_ART[tool].url;
export const WIDE_ART = { cloud: clip("whale"), upscale: img("house") };
export const artOf = (name, moving) => (moving ? clip(name) : img(name));

// The picture beside each model name. Models without their own picture take their tool's.
const MODEL_ART = { "z-image-turbo": "fashion", "flux3-klein": "goldface", "krea2-turbo": "anime", "ming-image": "shoe", "h3-image": "rain",
                    "nvidia-flux3-klein": "food", "nvidia-flux2-klein": "house", "flux2-klein-4b": "rain", "qwen-image-edit": "app-outfit", birefnet: "app-cutout",
                    "h3-flex": "bike", h3: "whale", fasth3: "astronaut", "wan22-5b": "dragonflf", "wan22-5b-fast": "dragonflf", "wan21-fun-camera": "whale", "ltx-2.5": "horse",
                    "wan-animate-2": "motion", "wan22-5b-control": "app-restyle-poster", "scail-2": "astronaut", "ltx-2.3-avatar": "anchor", infinitetalk: "goldface",
                    voxcpm2: "voice", kokoro: "anchor", "ace-music-flash": "music", "ace-step-1.5": "anime", "minimax-music-3": "bike", "stable-audio-3": "lighthouse",
                    "seedvr2-7b": "house", "seedvr2-3b": "shoe", relayvsr: "dragonflf", "frame-interp": "horse", "real-esrgan": "whale" };
export const modelThumb = (id, tool) => (MODEL_ART[id] ? at(`${MODEL_ART[id]}.webp`) : fanArt(tool)[0]);

// Clips made with MiniMax H3 on this PC. Click = the same prompt in Create Video.
export const H3_WALL = [
  { tab: "i2v", art: clip("bike"), name: "Neon corner", how: "Image to video", prompt: "The motorcycle leans through the wet neon corner, wheels spinning, sparks and spray flying from the tyres, the camera tracks low alongside at the same speed. Engine howl, tyres on wet asphalt." },
  { tab: "t2v", art: clip("tiger"), name: "Snow tiger", how: "Text to video", prompt: "A tiger walks straight toward the camera through deep snow, powder falling from its whiskers, breath steaming, amber eyes locked on the lens, dark pine forest behind in soft blue dusk. The camera pulls back at walking pace, very low to the ground. Sound: crunching snow, a low rumble, wind in the trees." },
  { tab: "i2v", art: clip("whale"), name: "Whale song", how: "Image to video", prompt: "The whale glides past the diver, its fin sweeping slowly, sun rays moving through the water, bubbles rising, the camera drifts closer. Deep whale song." },
  { tab: "i2v", art: clip("saturn"), name: "Ringed planet", how: "8 GB size", prompt: "The astronaut walks forward across the red dune, sand sliding under the boots, the ringed planet glowing overhead, the camera slowly rises. Wind and breathing inside the helmet." },
];

// The inspiration wall. "Use" puts the prompt into the right tool.
export const WALL = [
  { tool: "video", art: clip("dragon"), size: "w2", name: "Dragon fire",
    prompt: "Real film footage, very long telephoto lens on a tripod, the camera does not move. A huge dragon stands on a snowy slope. It breathes in, then it pushes its head forward, opens its jaws and breathes out an immense blast of fire without a stop until the end: big billowing masses of orange and yellow flame, blurred by their speed, with a white-hot core near the mouth and deep red edges that melt into heavy black smoke. Warm light flickers on its head, its chest and the snow, and steam rises from the snow. The dragon is heavy; wings and feet stay planted on the ground. Sound: wind, then the deep roar of an enormous fire." },
  { tool: "image", art: img("goldface"), name: "Gold leaf portrait",
    prompt: "Dramatic close-up portrait of a man with gold leaf patterns painted across his face, black turtleneck, black background, single warm key light, intense gaze, luxury campaign photography" },
  { tool: "image", art: img("rain"), name: "Neon rain",
    prompt: "Cinematic portrait of a woman holding a transparent umbrella in heavy rain at night, neon signs blurred behind her, red and teal reflections, shallow depth of field, film grain" },
  { tool: "image", art: clip("whale"), size: "w2", name: "Deep blue",
    prompt: "Underwater cinematic wide shot, a tiny freediver beside an enormous humpback whale, sun rays piercing deep turquoise water, silver bubbles, epic sense of scale" },
  { tool: "image", art: img("anime"), size: "w2", name: "Floating islands",
    prompt: "Anime film still, a traveller in a long dark coat and a red scarf on a grassy cliff, floating islands with waterfalls and a white airship at golden sunset, towering painterly clouds, vibrant colours" },
  { tool: "image", art: img("food"), name: "Maple pour",
    prompt: "Advertising food photo, a tall stack of blueberry pancakes, thick maple syrup pouring in a glossy ribbon, melting butter, fresh berries, steam, low morning sun, dark wood table, macro" },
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
  video: sample("video", "video", "dragon.mp4", "MiniMax H3", WALL.find((w) => w.name === "Dragon fire").prompt, { aspect: "16:9" }),
};
// Assets shows them as small tiles, so the dragon is the close-up there.
export const TILE_SAMPLES = Object.values({ ...SAMPLES, video: sample("video", "video", "dragonflf.mp4", "MiniMax H3", SAMPLES.video.params.prompt, { aspect: "16:9" }) });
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

export function H3Strip() {
  const { openTool } = useStore();
  return (
    <div className="h3-strip">
      {H3_WALL.map((w) => (
        <button key={w.name} className="insp-card" onClick={() => openTool("video", { tab: w.tab, model: "h3-flex", prompt: w.prompt })} aria-label={`Use the prompt of ${w.name}`}>
          <ArtMedia art={w.art} />
          <span className="h3-how">{w.how}</span>
          <span className="insp-over"><b>{w.name}</b><small>{w.prompt}</small></span>
          <span className="insp-use"><Icon name="wand" size={13} />Use prompt</span>
        </button>
      ))}
    </div>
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
