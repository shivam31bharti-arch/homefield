// One-click apps: each opens the right page, tab and preset with the words filled in. `need` = the model must be able to
// do the tab on this computer (or on Kaggle), else the card is switched off and says why.
// `at`: which part of a wide picture the tall card shows. `wide`: the picture also looks good on a card of double width.
// `before`: a small picture of the photo it started from (<art>-before.webp), `tag`: what is written on it.
export const APP_KINDS = [["all", "All"], ["video", "Video"], ["photo", "Photo"], ["sound", "Sound"]];

export const APPS = [
  { id: "say", kind: "video", name: "Make a photo talk", sub: "Type the words, pick a voice", tool: "lipsync", tab: "avatar", typed: true, art: "talk", at: "50% 40%", clip: true, isNew: true, wide: true },
  { id: "film", kind: "video", name: "Short film", sub: "Join shots, add a voice and music", tool: "film", art: "film-cut", at: "50% 40%", clip: true, isNew: true, wide: true },
  { id: "cast", kind: "photo", name: "Same person again", sub: "Save a face, use it everywhere", tool: "image", tab: "t2i", cast: true, art: "sunflowers", before: true, tag: "Saved", isNew: true },
  { id: "animate", kind: "video", name: "Photo to video", sub: "Bring any photo to life", tool: "video", tab: "i2v", art: "wave", clip: true, hot: true, wide: true,
    prompt: "The subject moves naturally, hair and clothes react to the wind, small things in the background keep moving. The camera glides slowly closer. Soft natural sound." },
  { id: "morph", kind: "video", name: "First to last frame", sub: "Two photos, one smooth shot", tool: "video", tab: "flf2v", art: "dragonflf", at: "66% 50%", clip: true, isNew: true, wide: true,
    prompt: "One smooth continuous shot that moves from the first picture to the last. Natural movement, no cuts." },
  { id: "dance", kind: "video", name: "Copy a dance", sub: "Your character does the moves", tool: "motion", tab: "motion", art: "moves", clip: true, at: "50% 12%", hot: true },
  { id: "restyle", kind: "video", name: "Restyle a video", sub: "Same moves, new look", tool: "motion", tab: "restyle", art: "app-restyle", clip: true, isNew: true, preset: "re-paper", wide: true },
  { id: "camera", kind: "video", name: "Camera moves", sub: "Pan, zoom or rotate a photo", tool: "video", tab: "camera", art: "boat", clip: true, wide: true },
  { id: "talk", kind: "video", name: "Talking photo", sub: "A photo and a voice clip", tool: "lipsync", tab: "avatar", typed: false, art: "host" },
  { id: "swap-video", kind: "video", name: "Swap a person", sub: "Your character in a video", tool: "motion", tab: "replace", art: "skate" },
  { id: "new-bg", kind: "photo", name: "New background", sub: "Same person, new place", tool: "edit", tab: "edit", preset: "new-bg", art: "app-new-bg", before: true, isNew: true },
  { id: "cutout", kind: "photo", name: "Remove background", sub: "Transparent PNG in seconds", tool: "edit", tab: "cutout", art: "app-cutout", before: true, isNew: true },
  { id: "outfit", kind: "photo", name: "Change outfit", sub: "Try clothes on a photo", tool: "edit", tab: "edit", preset: "outfit", art: "app-outfit", before: true },
  { id: "hair", kind: "photo", name: "New hairstyle", sub: "See it before the cut", tool: "edit", tab: "edit", preset: "hairstyle", art: "app-hairstyle", before: true, isNew: true },
  { id: "relight", kind: "photo", name: "Golden-hour light", sub: "Relight a flat photo", tool: "edit", tab: "edit", preset: "relight", art: "app-relight", before: true, isNew: true },
  { id: "neon", kind: "photo", name: "Neon light", sub: "Magenta and cyan night look", tool: "edit", tab: "edit", preset: "neon-light", art: "app-neon-light", before: true, isNew: true },
  { id: "object", kind: "photo", name: "Swap an object", sub: "Change one thing only", tool: "edit", tab: "edit", preset: "swap-object", art: "app-swap-object", isNew: true },
  { id: "remove", kind: "photo", name: "Remove something", sub: "Erase it, fill the gap", tool: "edit", tab: "edit", preset: "remove-object", art: "app-remove-object", isNew: true },
  { id: "toy", kind: "photo", name: "Toy in a box", sub: "You as an action figure", tool: "edit", tab: "edit", preset: "toy-box", art: "app-toy-box", before: true, hot: true },
  { id: "clay", kind: "photo", name: "Clay figure", sub: "Handmade clay look", tool: "edit", tab: "edit", preset: "clay", art: "app-clay", before: true, isNew: true },
  { id: "anime", kind: "photo", name: "Photo to anime", sub: "Clean lines, bright colours", tool: "edit", tab: "edit", preset: "anime-style", art: "app-anime-style", before: true },
  { id: "ad", kind: "photo", name: "Product ad", sub: "Studio shot from words", tool: "image", tab: "t2i", preset: "product-ad", art: "bottle", wide: true },
  { id: "thumb", kind: "photo", name: "YouTube thumbnail", sub: "Big subject, readable text", tool: "image", tab: "t2i", preset: "thumbnail", art: "car", at: "62% 50%", wide: true },
  { id: "sharp", kind: "photo", name: "4× sharper", sub: "Upscale an old photo", tool: "upscale", tab: "image", art: "chameleon", at: "50% 50%", wide: true },
  { id: "clone", kind: "sound", name: "Clone a voice", sub: "From a short clip", tool: "voice", tab: "tts", model: "voxcpm2", art: "voice", wide: true },
  { id: "song", kind: "sound", name: "Full song", sub: "Vocals in 30 languages", tool: "music", tab: "song", art: "vinyl", wide: true },
  { id: "sfx", kind: "sound", name: "Sound effects", sub: "Rain, whoosh, engine", tool: "music", tab: "sfx", art: "storm", clip: true, at: "30% 50%", wide: true,
    prompt: "Heavy rain on a tin roof, distant thunder, water dripping close by" },
];
