// The create screen: one big screen that lights the room, your results beside it, and the desk with the words,
// a few choices and one button.
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { shortGpu } from "../../src/api";
import { useStore } from "../../src/store";
import { ACCEPT, ASPECTS, canStop, estimateCost, fileName, fitsGpu, isPaid, longest, money, needsConsent, QUALITY, SLOT_KEYS, slotKind, slotLabel, startsNow, voiceLabel } from "../../src/tools";
import { at, CLIPS, EXAMPLES, film, modelArt, pic, PRESET_ART, PRESET_ICON, SHAPE, sound } from "./clips";
import { paletteOf, setLight } from "./light";
import { auto, canFix, friendly, gb, kindOf, NAME, nextSteps, presetOn, presetsFor, putPreset, dropPreset, readiness, tagsOf, titleOf, wait, where, working } from "./logic";
import { SITE } from "./site";
import { Choice, Clock, Icon, LazyClip, Menu, Pick, player, useCalm, useLeft, usePlayer, Wave } from "./ui";

// The ways to start, in plain words (tab ids of ../../src/tools.js).
const WAY = { t2i: "From words", style_ref: "Copy a style", edit: "Change with words", swap: "Put someone in", cutout: "Cut out", t2v: "From words", i2v: "From a photo", flf2v: "First and last photo", camera: "Move the camera",
              motion: "Copy the moves", restyle: "Restyle a clip", replace: "Swap a person", avatar: "One person", duet: "Two people", song: "Song", sfx: "Sound effect", image: "Picture", video: "Clip", smooth: "Smoother" };
const SHAPES = { "1:1": ["Square", "square"], "16:9": ["Wide", "wide"], "9:16": ["Tall", "ratio"], "4:3": ["Classic", "wide"], "3:4": ["Portrait", "ratio"], "21:9": ["Cinema", "cinema"] };
const long = (d) => (d >= 60 ? `${d / 60} min` : `${d} seconds`);
const RUNS = (x) => !["locked", "nodisk", "paidkey"].includes(x.st);

// ------------------------------------------------------------------ the big screen
// A tiny live copy of the result, blurred across the wall. It stops as soon as nothing moves.
function Glow({ media, watch, moving }) {
  const ref = useRef(null);
  useEffect(() => {
    const g = ref.current.getContext("2d");
    let raf = 0, last = 0, n = 0;
    const loop = (t) => {
      const el = media.current;
      if (t - last > 90 && !document.hidden && el && (el.tagName === "VIDEO" ? el.readyState > 1 : el.complete && el.naturalWidth)) { last = t; n += 1; g.globalAlpha = 0.28; g.drawImage(el, 0, 0, 32, 18); }
      if (moving || n < 16) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [media, watch, moving]);
  return <canvas className="glow" ref={ref} width="32" height="18" aria-hidden="true" />;
}

function Working({ j }) {
  const { jobAction, jobList } = useStore();
  const left = useLeft(j), pct = Math.round((j.progress || 0) * 100), waiting = j.status === "queued", first = startsNow(j, jobList);
  return <div className="step">
    <strong>{waiting ? (first ? "Starting" : "Waiting its turn") : `${pct}%`}</strong>
    <span>{waiting ? (first ? "The model is getting ready." : "It starts when the job before it is done.") : j.message || "Working"}</span>
    <i role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ "--p": `${Math.max(2, pct)}%` }} />
    {left != null && <span>{left < 4 ? "Almost done" : `About ${wait(left)} left`}</span>}
    {canStop(j) && <button type="button" className="btn dark" onClick={() => jobAction(j, "cancel")}><Icon name="stop" size={18} />{waiting ? "Cancel" : "Stop"}</button>}
  </div>;
}

function Failed({ j }) {
  const { jobAction } = useStore();
  const [advice, details] = friendly(j.error);
  return <div className="step bad">
    <strong>That one didn&apos;t work</strong>
    <span>{advice}</span>
    <div className="step-go"><button type="button" className="btn lamp" onClick={() => jobAction(j, "retry")}><Icon name="redo" size={18} />Try again</button>
      <button type="button" className="btn dark" onClick={() => jobAction(j, "reuse")}>Change the settings</button></div>
    {details && <details><summary>What the engine said</summary><p>{details.slice(0, 600)}</p></details>}
  </div>;
}

function Stage({ tool, j, ex, onWords }) {
  const { jobs, refs, setModal, jobAction, toolOptions } = useStore();
  const calm = useCalm(), p = usePlayer();
  const media = useRef(null), box = useRef(null);
  const [shape, setShape] = useState({});               // real width / height of what was loaded, by address
  const [vid, setVid] = useState({ on: false, loud: false, sound: false });
  const c = ex ? CLIPS[ex] : null, art = CLIPS[EXAMPLES[tool][0]];
  const busy = !!j && working(j), failed = j?.status === "failed", out = j?.status === "done" ? j.outputs?.[0] : null;
  const kind = c ? (c.audio ? "audio" : c.clip ? "video" : "image") : out ? out.kind : null;
  const src = c ? (c.clip && !c.audio ? film(ex) : pic(ex)) : kind === "audio" ? pic(EXAMPLES[tool][0]) : out?.url;
  const audio = kind === "audio" ? (c ? sound(c.audio) : out.url) : null;
  // the photo it started from: ours, the one kept with the job, or an earlier result
  const [fromJob, fromOut] = (j?.files?.image || "").startsWith("job:") ? j.files.image.slice(4).split(":") : [];
  const start = (j?.files?.image && refs[j.id]?.image?.kind === "image" && refs[j.id].image.url) || jobs.get(fromJob)?.outputs?.[fromOut || 0]?.url || null;
  const before = c?.before ? pic(c.before) : out?.kind === "image" && ["edit", "upscale"].includes(tool) ? start : null;
  const [w, h] = (j?.params?.aspect || (kindOf(j || {}) === "video" ? "16:9" : "1:1")).split(":").map(Number);
  const ar = shape[src] || (ex ? SHAPE[ex] || 1.733 : kind === "audio" || failed ? 1.733 : w / h);
  const same = before && shape[before] && shape[src] && Math.abs(shape[before] / shape[src] - 1) < 0.04;

  useEffect(() => { if (c || kind === "audio" || !j) setLight(c || art); }, [c, kind, art, j]);
  useEffect(() => { player.stop(); }, [src]);
  useEffect(() => { const v = media.current; if (kind !== "video" || !v) return; if (calm) v.pause(); else v.play().catch(() => {}); }, [kind, src, calm]);
  const seen = (e) => {
    const el = e.currentTarget, a = (el.videoWidth || el.naturalWidth) / (el.videoHeight || el.naturalHeight);
    const url = el.dataset.src;
    if (a) setShape((s) => (Math.abs((s[url] || 0) - a) < 0.001 ? s : { ...s, [url]: a }));
    if (!c && el === media.current && kind !== "audio") { const light = paletteOf(el); if (light) setLight(light); }
  };
  const hears = (e) => { const v = e.currentTarget; if (!vid.sound && (v.mozHasAudio || v.webkitAudioDecodedByteCount || v.audioTracks?.length)) setVid((x) => ({ ...x, sound: true })); };
  const o = j && toolOptions(j.tool).find((x) => x.id === j.model);
  const hasSound = kind === "video" && (vid.sound || c?.sound || o?.audio || tool === "lipsync");
  const name = c ? c.name : titleOf(j), playing = kind === "audio" ? p.owner === audio && p.on : vid.on;
  const play = () => { if (audio) player.toggle(audio); else if (media.current.paused) media.current.play().catch(() => {}); else media.current.pause(); };
  const steps = j ? nextSteps(j) : [];
  return <>
    <Glow media={media} watch={src} moving={kind === "video" && vid.on && !calm} />
    <div className="fit" ref={box}>
      <figure className={`frame k-${kind || "none"} ${j?.mode === "cutout" ? "clear" : ""}`} style={{ "--ar": ar }}>
        {kind === "video" && <video key={src} ref={media} src={src} data-src={src} poster={c ? pic(ex) : undefined} muted={!vid.loud} loop playsInline aria-label={name} onClick={play} onLoadedData={seen} onTimeUpdate={vid.sound ? undefined : hears}
                                    onPlay={() => setVid((x) => ({ ...x, on: true }))} onPause={() => setVid((x) => ({ ...x, on: false }))} />}
        {(kind === "image" || kind === "audio") && <img key={src} ref={media} src={src} data-src={src} alt={kind === "audio" ? "" : name} onLoad={seen} />}
        {before && <Compare src={before} same={same} onLoad={seen} />}
        {audio && <><button type="button" className="bigplay" aria-label={playing ? "Pause" : "Play"} onClick={play}><Icon name={playing ? "pause" : "play"} size={34} /></button><Wave url={audio} name={c?.audio} /></>}
        {(busy || failed) && start && <img className="soft" ref={media} src={start} alt="" />}
        {busy && <Working j={j} />}
        {failed && <Failed j={j} />}
      </figure>
    </div>
    <div className="under">
      <div className="who">
        <strong>{name}</strong>
        <span>{c ? <>An example, made by {c.by}{audio && <>. <Clock url={audio} name={c.audio} /></>}</> : <>{j.model_name}, {where(j)}{j.took ? `, in ${wait(j.took)}` : ""}{audio && <>. <Clock url={audio} /></>}</>}</span>
      </div>
      {!busy && !failed && <div className="acts">
        {kind === "video" && <button type="button" className="sq" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={play}><Icon name={playing ? "pause" : "play"} size={20} /></button>}
        {hasSound && <button type="button" className="sq" aria-pressed={vid.loud} aria-label={vid.loud ? "Turn the sound off" : "Turn the sound on"} title={vid.loud ? "Sound off" : "Sound on"} onClick={() => setVid((x) => ({ ...x, loud: !x.loud }))}><Icon name={vid.loud ? "volume" : "mute"} size={20} /></button>}
        {c?.words && tool !== "upscale" && <button type="button" onClick={() => onWords(c)}><Icon name="text" size={18} />Use these words</button>}
        {out && <>
          <a href={out.url} download={fileName(j, out)}><Icon name="down" size={18} />Save</a>
          {canFix(j) && <button type="button" onClick={() => setModal({ type: "fix", id: j.id })}><Icon name="redo" size={18} />Fix it</button>}
          {steps.slice(0, 1).map(([a, l, ic]) => <button key={a} type="button" onClick={() => jobAction(j, a)}><Icon name={ic} size={18} />{l}</button>)}
          <button type="button" onClick={() => setModal({ type: "viewer", id: j.id })}><Icon name="info" size={18} />Details</button>
          <JobMenu j={j} skip={1} />
        </>}
      </div>}
    </div>
  </>;
}

// Drag to compare the photo with the result. Only when both have the same shape.
function Compare({ src, same, onLoad }) {
  const [x, setX] = useState(50);
  return <div className="cmp" hidden={!same} style={{ "--x": `${x}%` }}>
    <img className="before" src={src} data-src={src} alt="The photo before" onLoad={onLoad} />
    <span className="bar" aria-hidden="true"><b><Icon name="swap" size={20} /></b></span>
    <input type="range" min="0" max="100" value={x} onChange={(e) => setX(+e.target.value)} aria-label="Slide between before and after" />
    <span className="tag l">Before</span><span className="tag r">After</span>
  </div>;
}

// Everything else you can do with a result.
export function JobMenu({ j, skip = 0, icon = "more", back }) {
  const { jobAction, setModal } = useStore();
  const rows = [...nextSteps(j).slice(skip), ["retry", "Make it again", "redo"], ["reuse", "Use these settings", "layers"], ...(j.params?.prompt ? [["copy", "Copy the words", "copy"]] : []), ...(SITE ? [] : [["delete", "Delete", "trash"]])];
  return <Menu icon={icon} label="More" chevron={false} className="more">{(close) => <div role="menu" aria-label="More">{rows.map(([a, l, ic]) =>
    <button key={a} type="button" role="menuitem" className={a === "delete" ? "del" : undefined} onClick={() => { close(); if (a === "delete") setModal({ type: "delete", id: j.id, back }); else jobAction(j, a); }}><Icon name={ic} size={18} /><b>{l}</b></button>)}</div>}</Menu>;
}

// ------------------------------------------------------------------ results and examples beside the screen
function Rail({ tool, mine, job, ex, onPick }) {
  const { jobList } = useStore();
  const thumb = (j) => {
    const out = j.outputs?.[0];
    if (working(j)) return <span className="t-run"><b>{j.status === "queued" && !startsNow(j, jobList) ? "Next" : `${Math.round((j.progress || 0) * 100)}%`}</b></span>;
    if (j.status === "failed" || !out) return <span className="t-bad"><Icon name="info" size={20} />Didn&apos;t work</span>;
    if (out.kind === "image") return <img src={out.url} alt="" loading="lazy" />;
    if (out.kind === "video") return <><LazyClip src={out.url} /><Icon name="play" size={16} className="t-ic" /></>;
    return <><img src={pic(EXAMPLES[tool][0])} alt="" loading="lazy" className="dimmed" /><b className="t-name">{titleOf(j)}</b></>;
  };
  const list = mine.filter((j, i) => j.status !== "failed" || i === 0 || j.id === job?.id);      // older failures live in the library
  return <aside className="rail" aria-label="Results and examples">
    {list.length > 0 && <><div className="rail-h"><h2>Yours</h2><a href="#/assets">See all</a></div>
      <ul>{list.slice(0, 24).map((j) => <li key={j.id}><button type="button" aria-label={titleOf(j)} title={titleOf(j)} aria-current={j.id === job?.id || undefined} onClick={() => onPick({ job: j.id })}>{thumb(j)}</button></li>)}</ul></>}
    <div className="rail-h"><h2>Examples</h2></div>
    <ul>{EXAMPLES[tool].map((id) => <li key={id}><button type="button" aria-label={`Example: ${CLIPS[id].name}`} title={CLIPS[id].name} aria-current={id === ex || undefined} onClick={() => onPick({ ex: id })}><img src={pic(id)} alt="" loading="lazy" />{(CLIPS[id].clip || CLIPS[id].audio) && <Icon name={CLIPS[id].audio ? "volume" : "play"} size={16} className="t-ic" />}</button></li>)}</ul>
  </aside>;
}

// ------------------------------------------------------------------ the desk
function Slot({ tool, k, mode, s }) {
  const { upload, clearSlot } = useStore();
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const label = slotLabel(k, mode.id), p = s.previews?.[k], has = !!s.files?.[k];
  const icon = k.startsWith("audio") ? "mic" : k === "video" ? "film" : "image";
  return <div className={`slot ${has ? "full" : ""} ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = e.dataTransfer.files[0]; if (f) upload(tool, k, f); }}>
    <button type="button" className="slot-b" aria-label={`${has ? "Change" : "Add"}: ${label}`} onClick={() => input.current.click()}>
      {has && p?.kind === "image" ? <img src={p.url} alt="" /> : has && p?.kind === "video" ? <LazyClip src={p.url} /> : <Icon name={has ? "check" : icon} size={22} />}
      <span>{label}</span>
    </button>
    {has && <button type="button" className="slot-x" aria-label={`Remove: ${label}`} title="Remove" onClick={() => clearSlot(tool, k)}><Icon name="x" size={15} /></button>}
    <input ref={input} type="file" accept={ACCEPT[k]} hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) upload(tool, k, f); }} />
  </div>;
}

function ModelMenu({ tool, r }) {
  const { tabModels, chooseModel, howLong } = useStore();
  const all = tabModels(tool, r.tab), tags = tagsOf(all);
  const paid = all.filter((x) => isPaid(x.o.backend)), off = all.filter((x) => ["locked", "nodisk"].includes(x.st)), open = all.filter((x) => !paid.includes(x) && !off.includes(x));
  const line = ({ o, mode, st }) => {
    const size = o.download_gb ?? o.needs?.disk, secs = st === "ready" ? howLong(o, mode, r.s.params) : null;
    return [{ ready: SITE ? "Runs on 12 GB" : "On this PC", download: `${size} GB to download`, kaggle: "Free on Kaggle", nodisk: `Needs ${Math.ceil(size + 2)} GB of free disk`, locked: o.why_not || "Too big for this PC" }[st] || `${o.price}, beta`,
            secs && `about ${wait(secs)}`, o.audio && "with sound", o.fits && o.memory_note?.ok && o.memory_note.short].filter(Boolean).join(", ");
  };
  return <Menu icon="cpu" name="Model" label={r.o.name} wide="models">{(close) => {
    const row = (x) => <button key={x.o.id} type="button" role="menuitemradio" aria-checked={x.o.id === r.o.id} disabled={off.includes(x)} onClick={() => { chooseModel(tool, x.o, r.tab.id); close(); }}>
      {modelArt(x.o.id) ? <img src={modelArt(x.o.id)} alt="" loading="lazy" /> : <i><Icon name={isPaid(x.o.backend) ? "key" : NAME[tool].icon} size={24} /></i>}<span><b>{x.o.name}{tags[x.o.id] && <em>{tags[x.o.id]}</em>}</b><small>{line(x)}</small>{!off.includes(x) && !isPaid(x.o.backend) && x.o.blurb && <small className="blurb">{x.o.blurb}</small>}</span>{x.o.id === r.o.id && <Icon name="check" size={20} />}</button>;
    return <div role="menu" aria-label="Model">{open.map(row)}{paid.length > 0 && <><p>Paid, with your own key</p>{paid.map(row)}</>}{off.length > 0 && <><p>Not on this computer</p>{off.map(row)}</>}</div>;
  }}</Menu>;
}

function LookMenus({ tool, r }) {
  const { cat, patchSel } = useStore();
  const list = presetsFor(cat, tool, r.o.id, r.mode);
  return [...new Set(list.map((p) => p.group || "look"))].map((g) => {
    const here = list.filter((p) => (p.group || "look") === g), on = here.find((p) => presetOn(p, r.s, list)), name = g === "camera" ? "Camera" : tool === "music" ? "Style" : "Look", art = here.some((p) => PRESET_ART[p.id]);
    return <Menu key={g} icon={g === "camera" ? "film" : "wand"} name={name} label={on?.name || name} lit={!!on} wide={art ? "looks" : "names"}>{(close) => <div role="menu" aria-label={name}>
      <button type="button" role="menuitemradio" aria-checked={!on} onClick={() => { if (on) patchSel(tool, (x) => dropPreset(x, on, list)); close(); }}>{art && <i><Icon name="x" size={22} /></i>}<b>{g === "camera" ? "No camera move" : `No ${name.toLowerCase()}`}</b></button>
      {here.map((p) => <button key={p.id} type="button" role="menuitemradio" aria-checked={p === on} title={p.template || p.append} onClick={() => { patchSel(tool, (x) => putPreset(x, p, here, list)); close(); }}>
        {art && (PRESET_ART[p.id] ? <img src={at(`${PRESET_ART[p.id]}.webp`)} alt="" loading="lazy" /> : <i><Icon name={PRESET_ICON[p.id] || "wand"} size={22} /></i>)}<b>{p.name}</b></button>)}</div>}</Menu>;
  });
}

function VoiceChoice({ tool, r }) {
  const { patchSel, voices, loadVoices } = useStore();
  const { s, o } = r;
  useEffect(() => { loadVoices(); }, [loadVoices]);
  const list = useMemo(() => (o.backend === "gemini" ? (voices?.gemini?.length ? voices.gemini : ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"])
    : voices?.kokoro?.length ? voices.kokoro : ["af_heart", "af_bella", "am_adam", "bf_emma", "bm_george"]), [o.backend, voices]);
  const has = list.includes(s.params.voice);
  useEffect(() => { if (!has) patchSel(tool, (x) => { x.params.voice = list[0]; }); }, [has, list, patchSel, tool]);
  return <Choice icon="mic" name="Voice" value={has ? s.params.voice : list[0]} onPick={(v) => patchSel(tool, (x) => { x.params.voice = v; })}
                 options={list.map((v) => { const [n, sub] = voiceLabel(v).split(" · "); return { value: v, label: n, sub }; })} />;
}

function IdeasMenu({ tool, r }) {
  const { state } = useStore();
  return <Menu icon="bulb" label="Ideas" name="Ideas for the words" chevron={false} wide="ideas" className="quiet">{(close) => <Ideas tool={tool} r={r} writer={state.writer?.local ? "the small text model on this PC" : "Homefield's own idea list"} close={close} />}</Menu>;
}
function Ideas({ tool, r, writer, close }) {
  const { aiPrompt, patchSel } = useStore();
  const [res, setRes] = useState(null), [topic, setTopic] = useState(""), [busy, setBusy] = useState(true);
  const load = async (words) => {
    setBusy(true);
    try { setRes(await aiPrompt("ideas", tool, { prompt: words, mode: r.mode.id })); } catch (e) { setRes({ error: e.message }); }
    setBusy(false);
  };
  const first = useEffectEvent(() => load(""));
  useEffect(() => { const t = setTimeout(() => first(), 0); return () => clearTimeout(t); }, []);
  const use = (p) => { patchSel(tool, (x) => { x.before = x.params.prompt || ""; x.params.prompt = p.prompt; x.preset = null; }); close(); };
  return <>
    <form className="topic" onSubmit={(e) => { e.preventDefault(); if (!busy) load(topic); }}>
      <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="A topic: coffee shop, space, my dog" aria-label="Topic for the ideas" />
      <button className="btn lamp" disabled={busy}>{busy ? "Thinking" : topic.trim() ? "Get ideas" : "New ideas"}</button>
    </form>
    <p>{busy && topic.trim() ? `Asking ${writer}.` : res?.error || `Click one to use it. From ${res?.by || "Homefield"}.`}</p>
    <div role="menu" aria-label="Ideas" className={busy ? "wait" : ""}>{(res?.prompts || []).map((p) => <button key={p.prompt} type="button" role="menuitem" onClick={() => use(p)}><b>{p.title || "Idea"}</b><small>{p.prompt}</small></button>)}</div>
  </>;
}

// Improve rewrites the words, Undo brings the old ones back.
function Improve({ tool, r }) {
  const { aiPrompt, patchSel, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const text = (r.s.params.prompt || "").trim();
  const go = async () => {
    setBusy(true);
    try {
      const x = await aiPrompt("improve", tool, { prompt: text, mode: r.mode.id });
      patchSel(tool, (s) => { s.before = s.params.prompt; s.params.prompt = x.prompts[0].prompt; s.preset = null; });
      toast(`Better words by ${x.by}`, "good");
    } catch (e) { toast(e.message, "bad"); }
    setBusy(false);
  };
  return <>
    <button type="button" className="chip quiet" disabled={busy || !text} title={text ? "Rewrites your words into a stronger description" : "Type a few words first"} onClick={go}><Icon name="sparkle" size={18} /><span>{busy ? "Writing" : "Improve"}</span></button>
    {r.s.before != null && !busy && <button type="button" className="chip quiet" onClick={() => patchSel(tool, (s) => { s.params.prompt = s.before; s.before = null; })}><Icon name="undo" size={18} /><span>Undo</span></button>}
  </>;
}

function Chips({ tool, r }) {
  const { patchSel } = useStore();
  const { s, o, tab, mode, inputs, durations, local } = r, p = s.params, here = local && s.backend !== "kaggle";
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; });
  const words = inputs.has("prompt"), sized = inputs.has("aspect") || inputs.has("width");
  const quality = local && (sized || inputs.has("megapixels")), len = durations && (inputs.has("duration") || inputs.has("frames")) && tool !== "upscale";
  const cap = len && here && mode.max_work;                     // this graphics card has a measured limit
  const voiceCap = here && !durations && inputs.has("audio") && inputs.has("duration") && mode.max_work;      // as long as the voice clip
  const fit = (q, sub) => (voiceCap ? `${sub}. Voice up to ${Math.floor(voiceCap / Number(mode.size?.[q] ?? mode.size?.standard ?? 1) + 0.01)} seconds on this PC` : cap && longest(mode, q) < Math.max(...durations) ? `${sub}. Up to ${longest(mode, q)} seconds on this PC` : sub);
  const tooLong = (d) => (cap && !fitsGpu(mode, p.quality || "standard", d) ? { disabled: true, sub: fitsGpu(mode, "standard", d) ? "Pick Standard for this" : fitsGpu(mode, "draft", d) ? "Pick Draft for this" : "Needs a bigger graphics card" } : {});
  const sizes = local ? o.modes.filter((m) => tab.modes.includes(m.id)) : [];
  const cams = (mode.choices?.camera || []).map((c) => (typeof c === "string" ? { value: c, label: c } : c));
  return <div className="chips">
    <ModelMenu tool={tool} r={r} />
    {sizes.length > 1 && <Pick label="Size" value={mode.id} onPick={(v) => patchSel(tool, (x) => { x.mode = v; })} options={sizes.map((m) => [m.id, m.label.replace(/^Upscale a video /, "")])} />}
    {cams.length > 0 && <Choice icon="film" name="Camera move" value={p.camera || "Zoom In"} options={cams} onPick={(v) => set("camera", v)} lit />}
    {sized && (mode.keeps_shape ? <span className="chip flat"><Icon name="ratio" size={18} /><span>Shape of your {mode.size?.shape_of === "video" ? "clip" : "photo"}</span></span>
      : <Choice icon="ratio" name="Shape" value={p.aspect} onPick={(v) => set("aspect", v)} options={ASPECTS.map((a) => ({ value: a, label: `${SHAPES[a][0]} ${a}`, icon: SHAPES[a][1] }))} />)}
    {len && <Choice icon="clock" name="Length" value={p.duration} onPick={(v) => set("duration", v)} options={durations.map((d) => ({ value: d, label: long(d), ...tooLong(d) }))} />}
    {quality && <Choice icon="gem" name="Quality" value={p.quality} onPick={(v) => set("quality", v)} options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub: fit(v, sub) }))} />}
    {inputs.has("multiplier") && <Choice icon="smooth" name="Smoothness" value={Number(p.multiplier || 2)} onPick={(v) => set("multiplier", Number(v))} options={[2, 3, 4].map((x) => ({ value: x, label: `${x}× frames` }))} />}
    {tool === "voice" && (o.id === "kokoro" || o.backend === "gemini") && <VoiceChoice tool={tool} r={r} />}
    {words && <LookMenus tool={tool} r={r} />}
    {words && (tool === "image" || tool === "edit") && <Choice icon="layers" name="How many" value={Number(p.count || 1)} onPick={(v) => set("count", Number(v))} options={[1, 2, 3, 4].map((n) => ({ value: n, label: n === 1 ? "1 picture" : `${n} pictures` }))} />}
    {local && mode.kaggle && <Choice icon="cpu" name="Where it runs" value={s.backend} onPick={(v) => patchSel(tool, (x) => { x.backend = v; })}
      options={[{ value: "local", label: "This PC", icon: "cpu", sub: o.fits ? "Free, on your own graphics card" : "Too big for this PC", disabled: !o.fits }, { value: "kaggle", label: "Kaggle", icon: "cloud", sub: "Free graphics card in the cloud, about 30 hours a week" }]} />}
    {inputs.has("seed") && <Menu icon="seed" name="Seed" label={p.seed === "" || p.seed == null ? "Random" : `Seed ${p.seed}`} lit={p.seed !== "" && p.seed != null}>{(close) => <form className="topic" onSubmit={(e) => { e.preventDefault(); close(); }}>
      <input type="number" value={p.seed ?? ""} placeholder="Random" aria-label="Seed" onChange={(e) => set("seed", e.target.value)} /><button type="button" className="btn line" onClick={() => { set("seed", ""); close(); }}>Random</button>
      <p>The same seed with the same words gives the same result again.</p></form>}</Menu>}
  </div>;
}

function Notes({ tool, r }) {
  const { state, chooseModel, patchSel, howLong, setModal, tabModels } = useStore();
  const { s, o, mode, inputs, durations, local } = r, p = s.params, here = local && s.backend !== "kaggle", list = [];
  const add = (key, icon, text, bad) => list.push(<p key={key} className={bad ? "bad" : undefined}><Icon name={icon} size={18} /><span>{text}</span></p>);
  if (needsConsent(tool, mode.id)) list.push(<label key="ok" className="agree"><input type="checkbox" checked={!!s.consent} onChange={(e) => patchSel(tool, (x) => { x.consent = e.target.checked; })} /><span>The people in these photos and videos agreed to this (or it&apos;s me). I&apos;ll label the result as AI-made.</span></label>);
  const d = state.downloads?.[o.id];
  if (d?.status === "failed" && !o.installed) add("dl", "info", friendly(d.error)[0], true);
  if (o.gated && !o.installed && here) add("gate", "key", <>This model asks you to accept its licence first, on <a href={`https://huggingface.co/${o.gated}`} target="_blank" rel="noopener noreferrer">its Hugging Face page</a>. Then add your free token in <button type="button" className="link" onClick={() => setModal({ type: "settings", focus: "HF_TOKEN" })}>Settings</button>.</>);
  if (here && o.fits && o.memory_note && !o.memory_note.ok) add("mem", "cpu", o.memory_note.text, true);
  if (here && o.tight?.length && !o.installed) add("tight", "info", `${o.tight.join(". ")}.`);
  if (here && durations && tool !== "upscale" && mode.size?.draft && p.quality !== "draft") {
    const secs = howLong(o, mode, p), quick = howLong(o, mode, { ...p, quality: "draft" });
    if (secs > 420 || (secs == null && o.tight?.length && p.quality === "high" && Number(p.duration) >= 8))
      add("slow", "clock", <>{secs ? `This takes about ${wait(secs)} on your PC.` : "Long clips in High are slow on your graphics card."} Try it in Draft first{quick ? ` (about ${wait(quick)})` : ""}. <button type="button" className="link" onClick={() => patchSel(tool, (x) => { x.params.quality = "draft"; })}>Switch to Draft</button></>);
  }
  if (mode.clip_secs && here) {
    const q = tabModels(tool, r.tab).find((x) => x.o.id === mode.quicker && RUNS(x)), secs = q && howLong(q.o, q.mode, p);
    add("first", "clock", <>It copies about the first {mode.clip_secs} seconds of your clip.{q && <> For a quicker try, <button type="button" className="link" onClick={() => chooseModel(tool, q.o, r.tab.id)}>use {q.o.name}</button>{secs ? ` (about ${wait(secs)})` : ""}.</>}</>);
  }
  if (mode.max_clip && here) add("clip", "clock", `This PC can take up to ${[["540p", 0.518], ["720p", 0.922], ["Full HD", 2.074]].map(([n, mp]) => `${Math.floor(mode.max_clip / mp + 0.01)} seconds at ${n}`).join(", ").replace(/, ([^,]*)$/, " or $1")}. Cut a longer clip into parts.`);
  if (tool === "voice" && o.id === "voxcpm2") add("vox", "mic", "Describe the voice in brackets first: (A calm, deep male voice) Hello and welcome.");
  const n = (p.prompt || "").trim().split(/\s+/).filter(Boolean).length;
  if (["image", "video"].includes(tool) && inputs.has("prompt") && n > 0 && n < 7) add("short", "sparkle", "A few words give a generic result. Press Improve first.");
  return list.length ? <div className="notes">{list}</div> : null;
}

function Go({ r, busy, ready }) {
  const { state, download, howLong, setModal, jobList } = useStore();
  const { s, o, mode } = r, size = o.download_gb ?? o.needs?.disk;
  if (ready === "download" || ready === "downloading") {
    const d = state.downloads?.[o.id], last = (d?.log || []).at(-1) || "Starting";
    return ready === "downloading" ? <div className="go"><button type="button" className="btn lamp" disabled>Downloading</button><p title={last}>{last.slice(0, 60)}</p></div>
      : <div className="go"><button type="button" className="btn lamp" onClick={() => download(o)}><Icon name="down" size={20} />{d?.status === "failed" ? "Try again" : "Download"}</button><p>{size} GB, one time. You have {gb(state.disk_free)} free.</p></div>;
  }
  if (ready === "key") {
    const [name, focus] = s.backend === "kaggle" ? ["Kaggle token", "KAGGLE_API_TOKEN"] : o.backend === "fal" ? ["fal.ai key", "FAL_KEY"] : ["Gemini key", "GEMINI_API_KEY"];
    return <div className="go"><button type="button" className="btn lamp" onClick={() => setModal({ type: "settings", focus })}><Icon name="key" size={20} />Connect</button><p>Add your {name} first.</p></div>;
  }
  if (ready !== "make") return <div className="go"><button type="button" className="btn lamp" disabled>{ready === "nodisk" ? "Disk is full" : "Not on this PC"}</button><p>{ready === "nodisk" ? `It needs ${Math.ceil(size + 2)} GB of free disk.` : "Pick another model."}</p></div>;
  const n = Number(s.params.count || 1), est = estimateCost(o, s.params, n), secs = s.backend === "local" ? howLong(o, mode, s.params) : null;
  const queue = s.backend === "local" && jobList.some((j) => working(j) && j.backend === "local");
  return <div className="go"><button className="btn lamp" disabled={busy}>Make it</button>
    <p>{isPaid(o.backend) ? (est != null ? `About ${money(est)}, with your key` : `${o.price}, with your key`) : s.backend === "kaggle" ? "Free, on Kaggle" : secs ? `About ${wait(secs * n)}${SITE ? " on our test PC" : ""}, free` : `Free, on your ${SITE || state.machine.runtime === "cpu" ? "PC" : shortGpu(state.machine.name)}`}{queue && ". Starts after the one before it"}</p></div>;
}

// ------------------------------------------------------------------ the page
export function Create({ tool }) {
  const store = useStore();
  const { state, jobList, resolve, patchSel, generate, upload, toast, tabsOf, tabModels, chooseTab, go } = store;
  const r = resolve(tool), t = NAME[tool];
  const [picked, setPicked] = useState(null), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const words = useRef(null);
  const mine = SITE ? [] : jobList.filter((j) => j.tool === tool && j.status !== "cancelled"), newest = mine[0]?.id || "";
  // what is on the big screen: the one you clicked (until something new is made), the one being made, or the newest
  const keep = picked && picked.newest === newest && (picked.ex || mine.some((j) => j.id === picked.job)) ? picked : null;
  const job = keep ? mine.find((j) => j.id === keep.job) : mine.find((j) => j.status === "running") || mine.filter((j) => j.status === "queued").at(-1) || mine[0];
  const ex = keep ? keep.ex : job ? null : EXAMPLES[tool][0];
  const ready = r && readiness(state, r), prompt = r?.s.params.prompt || "";

  useLayoutEffect(() => { const el = words.current; if (!el) return; el.style.height = "0"; el.style.height = `${Math.min(Math.max(el.scrollHeight, 60), innerHeight * 0.24)}px`; }, [prompt, r?.mode.id]);
  const make = async () => {
    if (ready !== "make" || busy) return;
    setBusy(true);
    if (await generate(tool)) setPicked(null);
    setTimeout(() => setBusy(false), 600);
  };
  const fromHome = useEffectEvent(() => {      // "Make it" on the home page starts the job here
    if (auto.tool !== tool) return;
    auto.tool = null;
    if (ready === "make") make(); else toast({ download: "This model isn't on your PC yet. Press Download, then Make it.", downloading: "This model is still downloading." }[ready] || "This model can't start yet. The button says what is missing.");
  });
  useEffect(() => { const x = setTimeout(() => fromHome(), 0); return () => clearTimeout(x); }, []);

  // A file dropped or pasted anywhere goes to the first place that takes it.
  const take = (f) => {
    const kind = f.type.split("/")[0], fits = SLOT_KEYS.filter((k) => r.inputs.has(k) && slotKind(k) === kind), k = fits.find((x) => !r.s.files[x]) || fits[0];
    if (k) { upload(tool, k, f); return; }
    if (tool === "image" && kind === "image") { upload("edit", "image", f); go("edit"); return; }
    const tab = tabsOf(tool).find((x) => tabModels(tool, x).some((m) => RUNS(m) && m.mode.inputs.some((i) => SLOT_KEYS.includes(i) && slotKind(i) === kind)));
    if (!tab) { toast("This page can't use that file.", "bad"); return; }
    chooseTab(tool, tab.id);
    upload(tool, SLOT_KEYS.find((i) => slotKind(i) === kind), f);
  };
  const paste = useEffectEvent((e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f && r) { e.preventDefault(); take(f); } });
  useEffect(() => { const f = (e) => paste(e); document.addEventListener("paste", f); return () => document.removeEventListener("paste", f); }, []);

  if (!r) return <main className="page empty"><h1>{t.h}</h1><p>No model for this is in the list yet.</p></main>;
  const { s, mode, inputs } = r, wants = inputs.has("prompt");
  const tabs = tabsOf(tool), slots = SLOT_KEYS.filter((k) => inputs.has(k));
  const useWords = (c) => { patchSel(tool, (x) => { x.before = x.params.prompt || ""; x.params.prompt = c.words; x.preset = null; }); if (c.makes?.[0] === tool) chooseTab(tool, c.makes[1]); words.current?.focus(); };
  return (
    <main className={`create ${over ? "over" : ""}`} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) take(f); }}>
      <h1 className="sr">{t.h}</h1>
      <section className={`stage ${job && working(job) && !ex ? "busy" : ""}`} aria-label="Result"><Stage key={ex || job.id} tool={tool} j={ex ? null : job} ex={ex} onWords={useWords} /></section>
      {/* The small windows (Ideas, Seed) are forms too, and React passes their Enter on to this one: only its own button starts a job. */}
      <form className="desk" onSubmit={(e) => { e.preventDefault(); if (e.target === e.currentTarget) make(); }}
            onKeyDown={(e) => { if (e.key === "Enter" && e.target.matches("input") && e.currentTarget.contains(e.target)) e.preventDefault(); }}>
        {(tabs.length > 1 || wants) && <div className="ways">
          {tabs.length > 1 && <Pick label="How to start" value={r.tab.id} onPick={(x) => chooseTab(tool, x)} options={tabs.map((x) => { const list = tabModels(tool, x); return [x.id, WAY[x.id], !list.some(RUNS) && x.id !== r.tab.id && (list.find((m) => m.st === "locked")?.o.why_not || "Needs free disk space")]; })} />}
          {wants && <div className="help"><IdeasMenu tool={tool} r={r} /><Improve tool={tool} r={r} /></div>}
        </div>}
        <div className="desk-in">
          {slots.length > 0 && <div className="slots">{slots.map((k) => <Slot key={k} tool={tool} k={k} mode={mode} s={s} />)}</div>}
          <div className="say">
            {wants ? <div className="texts"><label><span className="sr">{t.ask}</span><textarea ref={words} rows={2} value={prompt} placeholder={mode.prompt_hint || t.ask} spellCheck={false} onChange={(e) => patchSel(tool, (x) => { x.params.prompt = e.target.value; })}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); make(); } }} /></label>
              {inputs.has("lyrics") && <label><span className="sr">Lyrics</span><textarea rows={2} value={s.params.lyrics || ""} placeholder={"Lyrics: [verse] your words here, or [instrumental]"} onChange={(e) => patchSel(tool, (x) => { x.params.lyrics = e.target.value; })} /></label>}
              {inputs.has("target") && <label className="short"><span className="sr">Who to replace</span><input value={s.params.target || ""} placeholder="Who to replace: man in the blue shirt" onChange={(e) => patchSel(tool, (x) => { x.params.target = e.target.value; })} /></label>}</div>
              : <p className="noword">{mode.id === "cutout" ? "No words needed. You get your photo back with a see-through background." : mode.id === "smooth" ? "No words needed. Your clip gets more frames, so it moves more smoothly." : "No words needed. Add a file and press Make it."}</p>}
            <Chips tool={tool} r={r} />
          </div>
          <Go r={r} busy={busy} ready={ready} />
        </div>
        <Notes tool={tool} r={r} />
      </form>
      <Rail tool={tool} mine={mine} job={ex ? null : job} ex={ex} onPick={(x) => setPicked({ ...x, newest })} />
      {over && <p className="dropnote">Drop it anywhere</p>}
    </main>
  );
}
