// The top of the home page: type something and start, without choosing a page first.
import { useEffect, useRef, useState } from "react";
import { CharacterChip } from "./characters";
import { LengthChip, ModelChip, QualityChip, ShapeChip } from "./chips";
import { DownloadNote, GenerateButton, readiness } from "./components";
import { PromptTools, ShortPromptHint } from "./help";
import { Icon } from "./icons";
import { VoiceSelect } from "./say";
import { ArtMedia, HERO_ART } from "./showcase";
import { useStore } from "./store";

const KINDS = [
  { tool: "video", tab: "t2v", icon: "film", label: "Video", hint: "Describe a shot: who, where, what moves", ideas: [
    ["Steam train", "Aerial tracking shot of a red steam train crossing a high curved stone viaduct above a deep autumn forest of orange and gold trees at sunrise, thick white steam rolls back over the carriages, mist lies in the valley. The camera flies alongside at the same speed. Sound: the rhythm of the wheels, a long steam whistle."],
    ["Inside a wave", "A surfer rides deep inside a huge turquoise wave at sunrise, the glassy wall curls overhead, low sun shines through the water, spray flies toward the lens. The camera glides backwards just ahead of the board. Sound: roaring water."],
    ["Coffee, close up", "Macro shot, cold milk is poured into a glass of black iced coffee and blooms into slow white clouds, ice cubes shift and crack, backlit by warm morning sun. The camera moves in slowly. Sound: ice clinking, a soft pour."]] },
  { tool: "image", tab: "t2i", icon: "image", label: "Picture", hint: "Describe the picture you want", ideas: [
    ["Golden portrait", "Dramatic close-up portrait of a man with gold leaf patterns painted across his face, black turtleneck, black background, single warm key light, intense gaze, luxury campaign photography"],
    ["Colour storm", "A drummer hits a snare drum covered in bright powder, orange, turquoise and pink clouds burst upward, frozen motion, hard side light, black background, high-speed photography"],
    ["Paper city", "A tiny city made of layered white paper with glowing windows, canals and bridges, one red paper boat, soft evening light, tilt-shift macro photo"]] },
  { tool: "voice", tab: "tts", icon: "mic", label: "Voice", hint: "Type the words to say", ideas: [
    ["Welcome", "Welcome back! Today I will show you how to make a whole short film with a computer you already own."],
    ["Audiobook", "The harbour was still asleep when Nora untied the little boat. She had waited all winter for this one night."],
    ["Phone greeting", "Hello, you have reached our studio. We are out making something new. Leave a message and we will call you back."]] },
  { tool: "music", tab: "song", icon: "music", label: "Music", hint: "Describe the style, the instruments and the mood", ideas: [
    ["Lo-fi piano", "Upbeat lo-fi hip hop with soft piano, warm vinyl crackle, 82 BPM"],
    ["Film score", "Slow cinematic score, solo cello over soft piano and wide strings, hopeful, builds to a big warm ending"],
    ["Summer pop", "Bright summer pop, clean electric guitar, claps, bouncy bass, happy female vocals, 118 BPM"]] },
];

function StartBox({ k }) {
  const { castModel, chooseTab, generate, go, patchSel, resolve, state } = useStore();
  const { tool, tab } = k;
  const r = resolve(tool, tab);
  const ta = useRef(null);
  const text = r.s.params.prompt || "";
  const set = (v) => patchSel(tool, (x) => { x.params.prompt = v; x.preset = null; }, tab);
  useEffect(() => { const el = ta.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 150)}px`; } }, [text]);
  const started = () => { chooseTab(tool, tab); go(tool); };       // the page of the tool shows it being made
  const onKey = async (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (readiness(state, r, castModel) === "ready" && await generate(tool, { tab })) started();
  };
  return (
    <>
      <div className="pbar">
        <div className="pbar-left">
          <div className="pbar-main"><textarea ref={ta} rows={2} value={text} placeholder={k.hint} aria-label={k.hint} onKeyDown={onKey} onChange={(e) => set(e.target.value)} /></div>
          <ShortPromptHint tool={tool} tab={tab} />
          <div className="pbar-chips">
            <ModelChip tool={tool} tab={tab} />
            {tool === "voice" ? r.o.id === "kokoro" && <VoiceSelect value={r.s.params.voice} only="kokoro" onChange={(v) => patchSel(tool, (x) => { x.params.voice = v; }, tab)} />
              : <><LengthChip tool={tool} tab={tab} /><ShapeChip tool={tool} tab={tab} /><QualityChip tool={tool} tab={tab} /><CharacterChip tool={tool} tab={tab} /></>}
            <PromptTools tool={tool} tab={tab} />
          </div>
        </div>
        <GenerateButton tool={tool} tab={tab} variant="bar" onDone={started} />
      </div>
      <DownloadNote tool={tool} tab={tab} brief />
      <div className="start-ideas"><span>Try</span>{k.ideas.map(([name, words]) => <button key={name} type="button" onClick={() => { set(words); ta.current?.focus(); }}>{name}</button>)}</div>
    </>
  );
}

export function StartBand() {
  const { resolve } = useStore();
  const [on, setOn] = useState(() => localStorage.getItem("hf.start") || "video");
  const kinds = KINDS.filter((k) => resolve(k.tool, k.tab));
  const k = kinds.find((x) => x.tool === on) || kinds[0];
  const pick = (t) => { setOn(t); localStorage.setItem("hf.start", t); };
  if (!k) return null;
  return (
    <section className="start">
      <div className="start-art"><ArtMedia art={HERO_ART} /></div>
      <div className="start-in">
        <h1>Say it. <em>See it.</em></h1>
        <p>Videos, pictures, voices and music, made on your own computer. Free, with no watermark.</p>
        <div className="start-kinds" role="tablist" aria-label="What to make">{kinds.map((x) => (
          <button key={x.tool} type="button" role="tab" aria-selected={x === k} className={x === k ? "on" : ""} onClick={() => pick(x.tool)}><Icon name={x.icon} size={16} />{x.label}</button>))}</div>
        <StartBox key={k.tool} k={k} />
      </div>
    </section>
  );
}
