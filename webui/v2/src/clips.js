// Every picture, clip and sound that comes with v2, with the words that really made it.
// All of them are results of Homefield's own models. Files: homefield/web_v2/public/media.
// room = the dark colour the page takes from the clip, lamp = its bright colour.
export const at = (file) => `${import.meta.env.BASE_URL}media/${file}`;
export const pic = (id) => at(`${id}.webp`);
export const film = (id) => at(`${id}.mp4`);
export const sound = (id) => at(`${id}.mp3`);

const H3 = "MiniMax H3";
const C = (name, room, lamp, by, words, o = {}) => ({ name, room, lamp, by, words, ...o });
const LOOK = (name, preset, room, lamp, words) => ({ name, preset, room, lamp, words, by: "FLUX.3 Image Klein" });

export const LOOKS = {
  clay: LOOK("Clay figure", "clay", "#2a1c06", "#f7c53d", "Replace the whole photo with a stop-motion claymation puppet version of it. Everything is sculpted from thick matte modelling clay, with clear fingerprints and tool marks."),
  neon: LOOK("Neon light", "neon-light", "#1e0a2c", "#ff8be0", "Relight this photo at night with magenta light from the left and cyan light from the right, dark background, glossy reflections. Keep the face, clothes and pose the same."),
  drawn: LOOK("Photo to anime", "anime-style", "#07263c", "#8fd8ff", "Redraw the entire picture as a frame from a hand-drawn anime film. Clean dark ink outlines, flat two-tone shading, big bright clouds and saturated colours."),
  outfit: LOOK("Change outfit", "outfit", "#0a2620", "#8fe0c0", "Keep the same person, face, pose and background. Change their clothes to a midnight green velvet tuxedo jacket with black satin lapels, a white shirt and a black bow tie."),
  hair: LOOK("New hairstyle", "hairstyle", "#33140a", "#ff9d78", "Keep the same person, face, clothes, pose and background. Change only the hair to a short tousled honey-blonde pixie cut."),
  bg: LOOK("New background", "new-bg", "#2d1826", "#ffb3c6", "Keep the person, the pose and the framing exactly the same. Replace only the background with an alpine lake at sunrise with snowy peaks, pink light and soft mist."),
  golden: LOOK("Golden-hour light", "relight", "#2a1706", "#ffc06a", "Relight this photo as late golden hour: warm low sun from the left, long soft shadows, a gentle rim of light on the hair. Keep everything else the same."),
  toy: LOOK("Toy in a box", "toy-box", "#1d2418", "#cfe3a6", "Turn the person into a collectible action figure standing inside a clear plastic toy box, with a tiny camera, sunglasses and a handbag beside it, studio product photo."),
};

export const CLIPS = {
  tiger: C("Snow tiger", "#0a192b", "#ff9d42", H3, "A tiger walks straight toward the camera through deep snow, powder falling from its whiskers, breath steaming, amber eyes locked on the lens, dark pine forest behind in soft blue dusk. The camera pulls back at walking pace, very low to the ground. Sound: crunching snow, a low rumble, wind in the trees.", { clip: true, sound: true, at: "46% 40%" }),
  bike: C("Neon corner", "#1b0c22", "#ff83bd", H3, "The motorcycle leans through the wet neon corner, wheels spinning, sparks and spray flying from the tyres, the camera tracks low alongside at the same speed. Engine howl, tyres on wet asphalt.", { clip: true, sound: true }),
  whale: C("Whale song", "#022a30", "#84eee2", H3, "The whale glides past the diver, its fin sweeping slowly, sun rays moving through the water, bubbles rising, the camera drifts closer. Deep whale song.", { clip: true, sound: true, at: "42% 50%" }),
  dragon: C("Dragon fire", "#22242b", "#ffd15c", `${H3}. Two takes joined, flames retouched`, "Real film footage, very long telephoto lens on a tripod, the camera does not move. A huge dragon stands on a snowy slope. It breathes in, then it pushes its head forward, opens its jaws and breathes out an immense blast of fire without a stop until the end: big billowing masses of orange and yellow flame, blurred by their speed, with a white-hot core near the mouth and deep red edges that melt into heavy black smoke. Warm light flickers on its head, its chest and the snow, and steam rises from the snow. The dragon is heavy; wings and feet stay planted on the ground. Sound: wind, then the deep roar of an enormous fire.", { clip: true, sound: true, at: "42% 50%" }),
  bird: C("First light", "#0d2012", "#ff8b68", H3, "Extreme close-up of a hummingbird hovering at a glowing orange trumpet flower in a misty cloud forest at dawn, wings a blur of emerald light, tiny water drops flying off its feathers. The camera drifts slowly around it. Sound: the deep hum of wings, distant birds, dripping leaves.", { clip: true, sound: true, at: "40% 50%" }),
  fashion: C("Cobalt coat", "#0b2836", "#ff9a6b", "Z-Image Turbo", "High-fashion editorial photo of a woman with copper curly hair and freckles wearing a sculptural cobalt blue coat, hard orange rim light, deep teal studio backdrop, magazine quality, 85mm", { at: "50% 22%" }),
  anime: C("Sky islands", "#2b1d3d", "#ffc37d", "Z-Image Turbo", "Anime film still, a traveller in a long dark coat and a red scarf on a grassy cliff, floating islands with waterfalls and a white airship at golden sunset, towering painterly clouds, vibrant colours", { at: "70% 50%" }),
  shoe: C("Liquid chrome", "#0f0a1c", "#ff7ad9", "Z-Image Turbo", "Hero product shot, a translucent running shoe floating in mid-air, liquid chrome splashing around it, magenta and electric blue rim lights, pure black background, commercial photography", { at: "50% 40%" }),
  food: C("Pancakes", "#26150a", "#fbcb62", "Z-Image Turbo", "Advertising food photo, a tall stack of blueberry pancakes, thick maple syrup pouring in a glossy ribbon, melting butter, fresh berries, steam, low morning sun, dark wood table, macro", { at: "50% 40%" }),
  vinyl: C("Lo-fi piano", "#061c20", "#66e4d6", "ACE Music V1 Flash", "Upbeat lo-fi hip hop with soft piano", { audio: "lofi", at: "50% 40%", makes: ["music", "song"] }),
  storm: C("Thunder and rain", "#141a37", "#ffb584", "Stable Audio 3, on Kaggle's free GPUs", "Thunder rolling over a city, heavy rain", { audio: "thunder", clip: true, at: "30% 50%", makes: ["music", "sfx"] }),
  mic: C("A calm narrator", "#1d0b27", "#e79bff", "Kokoro, on a laptop with no graphics card", "Hi! I am a sample voice from Homefield. I was made on a laptop with no graphics card, in a few seconds, for free.", { audio: "voice", at: "60% 45%", makes: ["voice", "tts"] }),
  gold: C("Gold leaf", "#120d08", "#f2bf5e", "Z-Image Turbo", "Dramatic close-up portrait of a man with gold leaf patterns painted across his face, black turtleneck, black background, single warm key light, intense gaze, luxury campaign photography"),
  rain: C("Neon rain", "#0e1c20", "#ff8d86", "Z-Image Turbo", "Cinematic portrait of a woman holding a transparent umbrella in heavy rain at night, neon signs blurred behind her, red and teal reflections, shallow depth of field, film grain"),
  astronaut: C("Ringed planet", "#2a180c", "#ffb36b", "Wan 2.2 + FastWan", "The astronaut walks steadily towards the camera across the dune, wind blows golden dust past the boots, the camera slowly dollies in, the giant ringed planet stays in the sky", { clip: true }),
  boat: C("Paper boat", "#1b2218", "#f1d27a", "Wan 2.2 5B", "A paper boat floating on a calm lake at sunrise", { clip: true }),
  nook: C("Rainy window", "#1f130a", "#ffc078", "Z-Image Turbo", "A cozy reading nook by a rainy window, warm lamp light, stack of books, steaming mug, photorealistic"),
  greenhouse: C("Rooftop greenhouse", "#142016", "#f5cfa0", "Z-Image Turbo", "A glass greenhouse on a rooftop at golden hour, lush plants, warm light, 35mm photo"),
  bicycle: C("Red bicycle", "#2c1408", "#ffd772", "Z-Image Turbo", "A red vintage bicycle against a yellow wall, film photo"),
  fox: C("Watercolour fox", "#1c2417", "#ffa766", "Krea 2 Turbo", "A watercolor fox in a misty forest"),
  dance: C("Copied moves", "#230a2a", "#ffd84d", "Wan Animate 2", "A dancer in a dark studio, one spotlight from above", { clip: true }),
  restyle: C("Paper tiger", "#2a0f16", "#ffb38a", "Wan 2.2 Fun Control", "Everything in the clip is folded from layered coloured paper, crisp paper edges, soft studio light, the same movement", { clip: true, at: "50% 30%" }),
  anchor: C("Talking photo", "#1f1b18", "#f3c79b", "Photo by Z-Image Turbo", "She looks into the camera and says the line calmly, small natural head movements."),
  house: C("House by the sea", "#101b28", "#ffc98a", "Z-Image Turbo, 4× by SeedVR2 7B", ""),
  ...Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [`look-${k}`, { ...l, before: `look-${k}-0` }])),
};

// The shape of a picture before it has loaded (width / height).
export const SHAPE = { fashion: 1.338, food: 1.338, gold: 0.747, rain: 0.747, nook: 1, greenhouse: 1, bicycle: 1, fox: 1, dance: 0.575, astronaut: 1.818, boat: 1.818, restyle: 1.875, house: 1.5,
                       ...Object.fromEntries(Object.keys(LOOKS).map((k) => [`look-${k}`, 0.803])) };

// The first screen: what changes the channel.
export const REELS = { video: ["tiger", "bike", "whale", "bird", "dragon"], image: ["fashion", "anime", "shoe", "food"], sound: ["vinyl", "storm", "mic"] };

// Examples on the create screen, per tool.
export const EXAMPLES = {
  video: ["tiger", "bike", "whale", "bird", "dragon", "astronaut", "boat"], image: ["fashion", "anime", "shoe", "gold", "food", "rain", "nook", "fox", "bicycle", "greenhouse"],
  edit: ["look-outfit", "look-bg", "look-clay", "look-neon", "look-drawn", "look-hair", "look-golden", "look-toy"], motion: ["dance", "restyle"], lipsync: ["anchor"], voice: ["mic"], music: ["vinyl", "storm"], upscale: ["house"],
};

// Art for the 24 one-click apps (names, tabs and presets come from ../../src/apps.js).
// m = picture, clip = moving tile (t-<m>.mp4), before = the photo it started from, at = which part to show.
export const TILES = {
  animate: { m: "bike", clip: 1, at: "44% 50%" }, hair: { m: "look-hair", before: "look-hair-0" }, morph: { m: "fire", clip: 1, at: "62% 50%" }, cutout: { m: "cut", before: "cut-0", clear: 1 }, dance: { m: "dance", clip: 1, at: "50% 12%" }, thumb: { m: "car", at: "58% 50%" },
  relight: { m: "look-golden", before: "look-golden-0" }, restyle: { m: "restyle", clip: 1, at: "50% 30%" }, anime: { m: "look-drawn", before: "look-drawn-0" }, clone: { m: "mic", at: "62% 50%" }, toy: { m: "look-toy", before: "look-toy-0", at: "50% 12%" }, camera: { m: "bird", clip: 1, at: "38% 50%" },
  song: { m: "vinyl", at: "50% 40%" }, outfit: { m: "look-outfit", before: "look-outfit-0", at: "50% 14%" }, "swap-video": { m: "astronaut", clip: 1, at: "50% 40%" }, neon: { m: "look-neon", before: "look-neon-0" }, ad: { m: "bottle", at: "50% 40%" }, clay: { m: "look-clay", before: "look-clay-0" },
  object: { m: "swap", before: "rain", at: "50% 38%" }, sfx: { m: "storm", clip: 1, at: "24% 50%" }, "new-bg": { m: "look-bg", before: "look-bg-0" }, sharp: { m: "food", at: "50% 45%" }, talk: { m: "anchor", at: "50% 30%" }, remove: { m: "gone", before: "whale", at: "50% 60%" },
};

// The picture beside each model: only where that model really made it (for sound: the picture of its example).
// Every other model shows the sign of its tool.
const MODEL_ART = { "z-image-turbo": "fashion", "flux3-klein": "look-golden", "krea2-turbo": "fox", birefnet: "cut", "h3-flex": "tiger", "wan22-5b": "boat", "wan22-5b-fast": "astronaut", "wan-animate-2": "dance",
                    "wan22-5b-control": "restyle", kokoro: "mic", "ace-music-flash": "vinyl", "stable-audio-3": "storm", "seedvr2-7b": "house" };
export const modelArt = (id) => (MODEL_ART[id] ? pic(MODEL_ART[id]) : null);

// Pictures for the ready-made looks: preset id -> picture, and a sign for the ones without a picture.
export const PRESET_ART = { ...Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [l.preset, `s-look-${k}`])), "swap-object": "s-swap", "remove-object": "s-gone",
                            "product-ad": "s-bottle", thumbnail: "s-car", portrait: "s-fashion", food: "s-food", cinematic: "rain", anime: "anime", watercolor: "fox", "re-paper": "s-restyle" };
export const PRESET_ICON = { packshot: "image", poster: "text", "studio-bg": "image", "daylight-night": "clock", "product-scene": "gem" };
