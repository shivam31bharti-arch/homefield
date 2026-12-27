// Big examples for pages that would open almost empty. Each one was made with the page it stands on; "Use this" fills the page in.
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";
import { ArtMedia, clipOf, fileOf, LoopVideo, picOf } from "./showcase";
import { TOOL, whereLine } from "./tools";

// `ratio` = width / height of the media: cards in one row get the same height.
export const EXAMPLES = {
  motion: [
    { type: "pair", ratio: 1.778, art: clipOf("pair"), left: "The video", right: "The result", title: "Restyle a video", by: "Wan 2.2 Fun Control",
      text: "Same walk, new look. The words: everything in the clip is folded from layered coloured paper.", use: "Restyle a video",
      open: { tab: "restyle", prompt: "Everything in the clip is folded from layered coloured paper, crisp paper edges, soft studio light, the same movement" } },
    { type: "pair", ratio: 1.204, art: clipOf("copy"), left: "The moves", right: "The result", title: "Copy the moves", by: "Wan Animate 2", text: "One photo of him, and the moves of a dance clip.", use: "Copy a dance", open: { tab: "motion" } },
  ],
  lipsync: [
    { type: "talk", ratio: 1.778, art: clipOf("talk"), title: "“Hello! I was a single photo a minute ago.”", by: "LTX 2.3 Avatar · voice: Emma", from: "anchor", text: "One photo and one typed sentence. The voice was made on the way.", use: "Use these words",
      open: { tab: "avatar", typed: true, params: { say: "Hello! I was a single photo a minute ago. Then somebody typed these words, picked a voice, and pressed one button.", say_voice: "bf_emma" } } },
    { type: "talk", ratio: 0.765, art: clipOf("talk-tall"), title: "“Good morning.”", by: "Voice: Nicole", text: "A tall photo makes a tall video.", use: "Use these words",
      open: { tab: "avatar", typed: true, params: { say: "Good morning. This is a talking photo. You can write what I say, in many languages, and choose the voice.", say_voice: "af_nicole" } } },
  ],
  music: [
    { type: "sound", ratio: 1.5, art: picOf("vinyl"), sound: fileOf("lofi.mp3"), title: "Lo-fi piano", by: "ACE Music V1 Flash", text: "Upbeat lo-fi hip hop with soft piano", use: "Use these words",
      open: { tab: "song", prompt: "Upbeat lo-fi hip hop with soft piano", params: { lyrics: "[instrumental]" } } },
    { type: "sound", ratio: 1.05, art: clipOf("storm"), sound: fileOf("thunder.mp3"), title: "Thunder and rain", by: "Stable Audio 3", text: "Thunder rolling over a city, heavy rain", use: "Use these words",
      open: { tab: "sfx", prompt: "Thunder rolling over a city, heavy rain" } },
  ],
  upscale: [
    { type: "slider", ratio: 1.765, before: picOf("chameleon-before"), after: picOf("chameleon"), title: "Drag the line", by: "SeedVR2 7B", text: "Left: part of a small picture, 416 pixels wide. Right: the same part after one press." },
    { type: "slider", ratio: 0.766, before: picOf("balloon-before"), after: picOf("balloon"), title: "400 pixels in, 1600 out", by: "SeedVR2 7B", text: "The same press on a small saved picture." },
  ],
};

// A clip with a voice: it moves silently until somebody wants to hear it.
export function TalkClip({ art, label }) {
  const box = useRef(null);
  const [loud, setLoud] = useState(false);
  const toggle = () => {
    const v = box.current?.querySelector("video");
    if (!v) return;
    v.muted = loud;
    if (!loud) { v.currentTime = 0; v.play().catch(() => {}); }
    setLoud(!loud);
  };
  return (
    <div className="ex-talk" ref={box}>
      <LoopVideo src={art.url} poster={art.poster} label={label} />
      <button type="button" className={`ex-hear ${loud ? "on" : ""}`} onClick={toggle}><Icon name={loud ? "pause" : "volume"} size={16} />{loud ? "Mute" : "Hear it"}</button>
    </div>
  );
}

function SoundArt({ x }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {      // only one sound at a time
    const other = (e) => { if (e.detail !== ref.current) ref.current?.pause(); };
    window.addEventListener("hf-audio-play", other);
    return () => window.removeEventListener("hf-audio-play", other);
  }, []);
  const toggle = () => {
    const a = ref.current;
    if (a.paused) { window.dispatchEvent(new CustomEvent("hf-audio-play", { detail: a })); a.play().catch(() => {}); } else a.pause();
  };
  return (
    <div className="ex-sound">
      <ArtMedia art={x.art} />
      <button type="button" className="ex-play" onClick={toggle} aria-label={`${on ? "Pause" : "Play"} ${x.title}`}><Icon name={on ? "pause" : "play"} size={26} /></button>
      <span className="ex-bar"><i style={{ width: `${at * 100}%` }} /></span>
      <audio ref={ref} src={x.sound} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setAt(0)}
             onTimeUpdate={(e) => setAt(e.currentTarget.currentTime / (e.currentTarget.duration || 1))} />
    </div>
  );
}

export function BeforeAfter({ before, after }) {
  const [at, setAt] = useState(50);
  return (
    <div className="ex-ba" style={{ "--at": `${at}%` }}>
      <img src={after.url} alt="After: sharp" /><img className="b" src={before.url} alt="Before: small and soft" />
      <i className="ex-line" /><span className="ex-tag l">Before</span><span className="ex-tag r">After</span>
      <input type="range" min={0} max={100} value={at} aria-label="Compare before and after" onChange={(e) => setAt(Number(e.target.value))} />
    </div>
  );
}

function Example({ x, tool }) {
  const { openTool } = useStore();
  return (
    <article className="ex-one" style={{ "--ratio": x.ratio }}>
      <div className="ex-media">
        {x.type === "slider" ? <BeforeAfter before={x.before} after={x.after} /> : x.type === "sound" ? <SoundArt x={x} /> : x.type === "talk" ? <TalkClip art={x.art} label={x.title} /> : <ArtMedia art={x.art} label={x.title} />}
        {x.type === "pair" && <><span className="ex-tag l">{x.left}</span><span className="ex-tag r">{x.right}</span></>}
        {x.from && <span className="ex-from"><img src={picOf(x.from).url} alt="" /><i>The photo</i></span>}
      </div>
      <div className="ex-text"><div><b>{x.title}</b><p>{x.text}</p><small>{x.by}</small></div>
        {x.open && <button type="button" className="btn sm" onClick={() => openTool(tool, x.open)}><Icon name="wand" size={14} />{x.use}</button>}</div>
    </article>
  );
}

export function BigExample({ tool, o, s }) {
  return (
    <div className="bigex">
      <div className="bigex-head"><h1>Start creating with <em>{o?.name || TOOL[tool].name}</em></h1><p>{o?.backend === "local" ? o.blurb : TOOL[tool].desc} {whereLine(s, o)}</p></div>
      <div className="bigex-row">{EXAMPLES[tool].map((x) => <Example key={x.title} x={x} tool={tool} />)}</div>
      <p className="sample-note">Made with Homefield. Your own results appear here.</p>
    </div>
  );
}
