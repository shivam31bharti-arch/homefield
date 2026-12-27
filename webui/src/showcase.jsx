// The pictures and clips that come with Homefield, so the studio never opens on empty boxes.
// Made with Homefield's own local models, except two clips made with a paid online studio, NOT with Homefield:
//   horse.mp4 (first frame Nano Banana 3, video Seedance 2.6), 22 Dec 2026;
//   motion.mp4: its first 2 s are real footage ("A Woman Dancing" by Yan Krukau, Pexels video 7315669, free Pexels licence),
//   the next 4 s are motion transfers of that same dance; motion.webp is a frame of it.
// Pictures and voice: Z-Image Turbo, Krea 2 Turbo, FLUX.3 Image Klein, Kokoro. app-restyle.mp4: Wan 2.2 Fun
// Control over tiger.mp4. bike, whale, saturn, tiger, dragon.mp4 and dragonflf.mp4: MiniMax H3 (6-step) on a 12 GB RTX 5070, Dec 2026
// (Powered by MiniMax H3). app-*.webp: the edit presets run with FLUX.3 Image Klein on portraits of a different made-up
// person for every card, and on rain.webp and whale.webp.
// Added on 27 Dec 2026, all with Homefield's own models on that same PC unless noted:
//   Z-Image Turbo: host, duet, skate, stage, drums, nora, glider, bicycle, nook, bottle, car, vinyl, chameleon; Krea 2 Turbo: fox.
//   chameleon.webp is a picture 416 pixels wide (chameleon-before.webp) after SeedVR2 7B. greenhouse.webp: a photo and its FLUX.3 Image Klein edit, side by side.
//   sunflowers.webp: the saved character Nora (nora.webp), drawn by FLUX.3 Image Klein. koi, wave, train, bird, film-1 to film-4: MiniMax H3 (6-step).
//   film.mp4: the Short Film page itself (film-1 to film-4, voice Kokoro, music ACE Music V1 Flash); film-cut.mp4 is a short silent cut of it.
//   talk.mp4, talk-tall.mp4: LTX 2.3 Avatar with Kokoro voices. boat: Wan 2.2 5B. storm: Wan 2.2. moves: Wan Animate 2 from one Z-Image Turbo photo and a dance clip, twice as big with RelayVSR; copy.mp4 shows both side by side.
//   balloon.webp: part of a 400-pixel picture (balloon-before.webp) after SeedVR2 7B.
//   pair.mp4: tiger.mp4 and its Wan 2.2 Fun Control restyle, side by side. lofi.mp3: ACE Music V1 Flash; thunder.mp3: Stable Audio 3 on Kaggle.
// Files: webui/public/showcase -> /static/showcase.
import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";

export const fileOf = (f) => `${import.meta.env.BASE_URL}showcase/${f}`;
export const picOf = (name) => ({ kind: "image", url: fileOf(`${name}.webp`) });
export const clipOf = (name) => ({ kind: "video", url: fileOf(`${name}.mp4`), poster: fileOf(`${name}-poster.webp`) });

// Behind the prompt box on Explore
export const HERO_ART = clipOf("koi");
// The big cards under it
export const FEATURE_ART = { animate: clipOf("bike"), video: clipOf("horse"), motion: clipOf("motion") };
// One picture per tool, for the tool cards. No picture is on the home page twice.
// The dragon: close-up (dragonflf) in small places, wide shot (dragon) in big ones.
export const TOOL_ART = { image: picOf("fox"), edit: picOf("greenhouse"), video: clipOf("train"), motion: picOf("freeze"),
                          lipsync: picOf("duet"), voice: picOf("stage"), music: picOf("drums"), upscale: picOf("house") };
export const FAN_ART = { image: ["astronaut", "fashion", "anime", "food"], edit: ["app-relight", "app-outfit", "app-hairstyle", "app-neon-light"],
                         video: ["horse", "bike", "whale", "dragonflf"], motion: ["motion", "astronaut", "app-restyle-poster", "bike"],
                         lipsync: ["goldface", "anchor", "rain", "fashion"], voice: ["voice", "anchor", "music", "rain"],
                         music: ["music", "voice", "anime", "bike"], upscale: ["house", "whale", "shoe", "dragonflf"] };
export const fanArt = (tool) => (FAN_ART[tool] || FAN_ART.image).map((n) => fileOf(`${n}.webp`));
export const toolThumb = (tool) => TOOL_ART[tool].poster || TOOL_ART[tool].url;
export const WIDE_ART = { cloud: picOf("glider"), upscale: picOf("nook") };
export const artOf = (name, moving) => (moving ? clipOf(name) : picOf(name));

// The picture beside each model name. Models without their own picture take their tool's.
const MODEL_ART = { "z-image-turbo": "fashion", "flux3-klein": "goldface", "krea2-turbo": "anime", "ming-image": "shoe", "h3-image": "rain",
                    "flux2-klein-4b": "rain", "qwen-image-edit": "app-outfit", birefnet: "app-cutout",
                    "h3-flex": "bike", h3: "whale", fasth3: "astronaut", "wan22-5b": "dragonflf", "wan22-5b-fast": "dragonflf", "wan21-fun-camera": "whale", "ltx-2.5": "horse",
                    "wan-animate-2": "motion", "wan22-5b-control": "app-restyle-poster", "scail-2": "astronaut", "ltx-2.3-avatar": "anchor", infinitetalk: "goldface",
                    voxcpm2: "voice", kokoro: "anchor", "ace-music-flash": "music", "ace-step-1.5": "anime", "minimax-music-3": "bike", "stable-audio-3": "lighthouse",
                    "seedvr2-7b": "house", "seedvr2-3b": "shoe", relayvsr: "dragonflf", "frame-interp": "horse", "real-esrgan": "whale" };
export const modelThumb = (id, tool) => (MODEL_ART[id] ? fileOf(`${MODEL_ART[id]}.webp`) : fanArt(tool)[0]);

// Clips made with MiniMax H3 on this PC. Click = the same prompt in Create Video.
export const H3_WALL = [
  { tab: "t2v", art: clipOf("bird"), name: "First light", how: "Text to video", prompt: "Extreme close-up of a hummingbird hovering at a glowing orange trumpet flower in a misty cloud forest at dawn, wings a blur of emerald light, tiny water drops flying off its feathers. The camera drifts slowly around it. Sound: the deep hum of wings, distant birds, dripping leaves." },
  { tab: "t2v", art: clipOf("tiger"), name: "Snow tiger", how: "Text to video", prompt: "A tiger walks straight toward the camera through deep snow, powder falling from its whiskers, breath steaming, amber eyes locked on the lens, dark pine forest behind in soft blue dusk. The camera pulls back at walking pace, very low to the ground. Sound: crunching snow, a low rumble, wind in the trees." },
  { tab: "i2v", art: clipOf("whale"), name: "Whale song", how: "Image to video", prompt: "The whale glides past the diver, its fin sweeping slowly, sun rays moving through the water, bubbles rising, the camera drifts closer. Deep whale song." },
  { tab: "i2v", art: clipOf("saturn"), name: "Ringed planet", how: "8 GB size", prompt: "The astronaut walks forward across the red dune, sand sliding under the boots, the ringed planet glowing overhead, the camera slowly rises. Wind and breathing inside the helmet." },
];

// The inspiration wall. "Use" puts the prompt into the right tool.
export const WALL = [
  { tool: "video", art: clipOf("dragon"), size: "w2", name: "Dragon fire",
    prompt: "Real film footage, very long telephoto lens on a tripod, the camera does not move. A huge dragon stands on a snowy slope. It breathes in, then it pushes its head forward, opens its jaws and breathes out an immense blast of fire without a stop until the end: big billowing masses of orange and yellow flame, blurred by their speed, with a white-hot core near the mouth and deep red edges that melt into heavy black smoke. Warm light flickers on its head, its chest and the snow, and steam rises from the snow. The dragon is heavy; wings and feet stay planted on the ground. Sound: wind, then the deep roar of an enormous fire." },
  { tool: "image", art: picOf("goldface"), name: "Gold leaf portrait",
    prompt: "Dramatic close-up portrait of a man with gold leaf patterns painted across his face, black turtleneck, black background, single warm key light, intense gaze, luxury campaign photography" },
  { tool: "image", art: picOf("rain"), name: "Neon rain",
    prompt: "Cinematic portrait of a woman holding a transparent umbrella in heavy rain at night, neon signs blurred behind her, red and teal reflections, shallow depth of field, film grain" },
  { tool: "image", art: picOf("bicycle"), size: "w2", name: "Red bicycle",
    prompt: "A red vintage bicycle against a yellow wall, film photo" },
  { tool: "image", art: picOf("anime"), size: "w2", name: "Floating islands",
    prompt: "Anime film still, a traveller in a long dark coat and a red scarf on a grassy cliff, floating islands with waterfalls and a white airship at golden sunset, towering painterly clouds, vibrant colours" },
  { tool: "image", art: picOf("food"), name: "Maple pour",
    prompt: "Advertising food photo, a tall stack of blueberry pancakes, thick maple syrup pouring in a glossy ribbon, melting butter, fresh berries, steam, low morning sun, dark wood table, macro" },
  { tool: "image", art: picOf("fashion"), name: "Cobalt editorial",
    prompt: "High-fashion editorial photo of a woman with copper curly hair and freckles wearing a sculptural cobalt blue coat, hard orange rim light, deep teal studio backdrop, magazine quality, 85mm" },
  { tool: "image", art: picOf("shoe"), size: "w2", name: "Liquid chrome",
    prompt: "Hero product shot, a translucent running shoe floating in mid-air, liquid chrome splashing around it, magenta and electric blue rim lights, pure black background, commercial photography" },
];

// Default results, shown until the user has made something of their own (Explore's "Your creations", a tool's
// History, Assets). Each is marked "Sample": it can be played, copied and downloaded, never rerun or deleted.
// All made with Homefield's own models; the voice was made by Kokoro on a laptop with no graphics card in 5.5 s.
const sample = (tool, kind, file, model_name, prompt, params = {}, extra = {}) =>
  ({ id: `sample-${tool}`, sample: true, status: "done", tool, model_name, backend: "local", created: 0,
     params: { prompt, ...params }, outputs: [{ name: file, kind, url: fileOf(file) }], ...extra });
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

// The example on the Short Film page, and the words it was made from
const RAINCOAT = "A woman around thirty in a mustard-yellow raincoat";
export const FILM_EXAMPLE = {
  film: clipOf("film"), shots: ["film-1", "film-2", "film-3", "film-4"].map(clipOf),
  plan: { name: "The night the sky turned green", title: "The night the sky turned green",
    say: "Every winter, Nora waits for one night. She takes the small boat out, past the last lamp of the harbour. And then the sky begins to move.",
    style: "soft piano and warm strings, slow, hopeful, cinematic",
    shots: [`Full shot. ${RAINCOAT} walks along a wooden pier toward the camera at blue hour, hands in the pockets, thin fog over the harbour, warm round lamps glow behind her, a small red fishing boat rocks beside the pier. The camera glides slowly backwards. Sound: soft steps on wood, water against the boat.`,
            `Medium close shot inside the small cabin of a fishing boat at night. ${RAINCOAT} stands at the wooden steering wheel, both hands on it, and looks ahead through the wet window, a warm lamp lights her face from the side, water drops run down the glass. The camera is handheld and calm. Sound: a low boat engine, rain on glass.`,
            "Wide night shot of a calm black sea with one tiny fishing boat, a single warm lamp on it. Above it bright green and violet northern lights sweep across the whole sky like curtains and are mirrored in the water, snowy mountains on the horizon. The camera drifts slowly forward, low above the water. Sound: gentle waves, a soft wind.",
            `Close-up at night on the open deck of a boat. ${RAINCOAT} lifts her head and looks up at the sky, warm light from the cabin lamp on her face, her breath steams in the cold air, and slowly she smiles. Behind her the dark sea and tall green northern lights in the sky, out of focus. The camera moves in very slowly. Sound: quiet wind, small waves.`] },
};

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
      <LoopVideo src={fileOf("motion-strip.mp4")} poster={fileOf("motion-strip-poster.webp")}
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
