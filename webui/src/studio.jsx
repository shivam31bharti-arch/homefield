// The two creation layouts: the image gallery with a floating prompt bar, and the side-panel studio
// (video, motion, lip sync, voice, music, upscale) with a history feed.
import { useEffect, useMemo, useRef, useState } from "react";
import { AppRow } from "./appcards";
import { Icon } from "./icons";
import { shortClipNote, useShortClip, useStore } from "./store";
import { fmtSecs } from "./api";
import { ASPECTS, closed, fillWords, fitsGpu, HOW, HOW_HEAD, longest, NAV, needsConsent, QUALITY, SLOT_KEYS, TOOL, voiceLabel, whereLine } from "./tools";
import { ChoiceChip, Consent, DownloadNote, FeedCard, GenerateButton, Masonry, ModeTabs, ModelArt, ModelBadges, ModelList, ModelRail,
         Popover, readiness, Seg, Slot, usePop } from "./components";
import { CharacterChip } from "./characters";
import { BigExample, EXAMPLES } from "./examples";
import { PromptTools, ShortPromptHint } from "./help";
import { SayBox } from "./say";
import { CAST, fanArt, MotionStrip, SAMPLE_NOTE, SAMPLES } from "./showcase";
import { SITE } from "./site";

const MY_PC = SITE ? "Your PC" : "This PC", ON_PC = SITE ? "on a 12 GB card" : "on this PC";

const modeLabel = (m) => (m.label === "Tts" ? "Text to speech" : m.label);

// ------------------------------------------------------------------ prompt presets (catalog/presets.yaml)
function presetsFor(cat, tool, modelId, mode) {
  return (cat?.presets?.[tool] || []).filter((pr) =>
    // a model with real camera controls (Fun Camera) gets those, not the "camera sentence" presets
    !(pr.group === "camera" && mode.choices?.camera) &&
    (!pr.applies_to || pr.applies_to.some((a) => a === modelId || a === `${modelId}:${mode.id}`)));
}

const choiceOf = (c) => (typeof c === "string" ? { value: c, label: c } : c);

function CameraChips({ tool }) {
  const { resolve, patchSel } = useStore();
  const { s, mode } = resolve(tool);
  const list = (mode.choices?.camera || []).map(choiceOf);
  const value = s.params.camera || "Zoom In";
  return (
    <div className="fgroup"><Label>Camera move</Label>
      <div className="chips">{list.map((c) => (
        <button key={c.value} className={`chip ${value === c.value ? "on" : ""}`}
                onClick={() => patchSel(tool, (x) => { x.params.camera = c.value; })}>{c.label}</button>))}</div>
    </div>
  );
}

// A template preset rewrites the prompt around what the user typed; an `append` preset adds one sentence and
// replaces the sentence of another preset from the same group (one camera move at a time).
export function applyPreset(prompt, pr, groupPresets) {
  let base = (prompt || "").trim();
  for (const other of groupPresets) {
    if (other.append && base.endsWith(other.append)) base = base.slice(0, -other.append.length).trim();
  }
  if (pr.template) return fillWords(pr.template, base || pr.example);
  if (!base) return pr.append;
  return `${closed(base)} ${pr.append}`;
}

function PresetChips({ tool, compact }) {
  const { cat, resolve, patchSel } = useStore();
  const { s, o, mode } = resolve(tool);
  const list = presetsFor(cat, tool, o.id, mode);
  if (!list.length) return null;
  const prompt = s.params.prompt || "";
  const groups = [...new Set(list.map((pr) => pr.group || "look"))];
  // s.preset = {id, raw, out}: the user's own words before a template wrapped them, so a second template
  // replaces the first instead of wrapping it again
  const isOn = (pr) => (pr.append ? prompt.trim().endsWith(pr.append) : s.preset?.id === pr.id && prompt === s.preset.out);
  const pick = (pr) => patchSel(tool, (x) => {
    const same = list.filter((q) => (q.group || "look") === (pr.group || "look"));
    if (pr.template) {
      const raw = x.preset && x.params.prompt === x.preset.out ? x.preset.raw : (x.params.prompt || "");
      const out = applyPreset(raw, pr, same);
      x.params.prompt = out;
      x.preset = { id: pr.id, raw, out };
    } else {
      x.params.prompt = applyPreset(x.params.prompt, pr, same);
    }
  });
  // back to the user's own words: drop the added sentence, or unwrap the template
  const clear = (g) => patchSel(tool, (x) => {
    const on = list.find((pr) => (pr.group || "look") === g && isOn(pr));
    if (on?.append) x.params.prompt = prompt.trim().slice(0, -on.append.length).trim();
    else if (on) { x.params.prompt = x.preset.raw; x.preset = null; }
  });
  if (!compact) return (
    <div className="preset-picks">
      {groups.map((g) => {
        const inGroup = list.filter((pr) => (pr.group || "look") === g);
        const on = inGroup.find(isOn);
        const name = g === "camera" ? "Camera move" : tool === "music" ? "Style" : "Preset";
        return (
          <ChoiceChip key={g} icon={g === "camera" ? "film" : "wand"} label={name} value={on?.id || ""} lit={!!on} prefer="auto" width={240}
                      options={[{ value: "", label: "None", short: name }, ...inGroup.map((pr) => ({ value: pr.id, label: pr.name }))]}
                      onPick={(v) => (v ? pick(inGroup.find((pr) => pr.id === v)) : clear(g))} />
        );
      })}
    </div>
  );
  return (
    <div className="presets compact">
      {groups.map((g) => (
        <div key={g} className="preset-row">
          <span className="preset-label">{g === "camera" ? "Camera" : tool === "music" ? "Style" : "Presets"}</span>
          {list.filter((pr) => (pr.group || "look") === g).map((pr) => (
            <button key={pr.id} className={`pchip sm ${isOn(pr) ? "on" : ""}`} title={pr.template || pr.append}
                    onClick={() => pick(pr)}>{pr.name}</button>
          ))}
        </div>
      ))}
    </div>
  );
}

function useCols(key, def) {
  const [cols, setCols] = useState(() => Number(localStorage.getItem(key)) || def);
  useEffect(() => { localStorage.setItem(key, String(cols)); }, [key, cols]);
  return [cols, setCols];
}

function SizeSlider({ cols, setCols }) {
  return (
    <label className="size-slider" title="Thumbnail size">
      <Icon name="grid" size={15} />
      <input type="range" aria-label="Thumbnail size" min={2} max={7} step={1} value={9 - cols} onChange={(e) => setCols(9 - Number(e.target.value))} />
    </label>
  );
}

// Four tilted cards from the showcase.
function Fan({ tool }) {
  return <div className="fan">{fanArt(tool).map((u, i) => <span key={u} className={`f${i + 1}`}><img src={u} alt="" /></span>)}</div>;
}

export function EmptyHero({ tool, o, compact }) {
  const { resolve } = useStore();
  const s = o ? resolve(tool)?.s : null;
  // The chosen model's own description (it says e.g. "No sound" or "no cloning"), then where it runs and what it costs.
  const desc = o?.backend === "local" ? o.blurb : TOOL[tool].desc;
  return (
    <div className={`empty-hero ${compact ? "compact" : ""}`}>
      {tool === "motion" && CAST.length ? <MotionStrip /> : <Fan tool={tool} />}
      <h1>Start creating with<em>{o?.name || TOOL[tool].name}</em></h1>
      <p>{desc} {whereLine(s, o)}</p>
    </div>
  );
}

// ------------------------------------------------------------------ image + edit
function Stepper({ value, min = 1, max = 4, onChange }) {
  return (
    <div className="stepper" title="How many">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Fewer"><Icon name="minus" size={14} /></button>
      <span>{value}/{max}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="More"><Icon name="plus" size={14} /></button>
    </div>
  );
}

function SeedChip({ value, onChange }) {
  const pop = usePop();
  return (
    <>
      <button className={`pchip ${pop.open ? "on" : ""}`} onClick={pop.toggle} title="Seed">
        <Icon name="seed" size={15} /><span>{value === "" || value == null ? "Random" : value}</span>
      </button>
      <Popover pop={pop} width={240} prefer="up">
        <div className="pop-title">Seed<span>Same seed + same prompt = the same picture.</span></div>
        <div className="seed-row">
          <input type="number" placeholder="random" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
          <button className="btn sm ghost" onClick={() => { onChange(""); pop.close(); }}>Random</button>
        </div>
      </Popover>
    </>
  );
}

function RunOnChip({ tool }) {
  const { resolve, patchSel } = useStore();
  const { s, o } = resolve(tool);
  return (
    <ChoiceChip icon={s.backend === "kaggle" ? "cloud" : "cpu"} label="Run on" value={s.backend} width={250}
      options={[{ value: "local", label: MY_PC, short: MY_PC, sub: o.fits ? "Free · uses your GPU" : "Doesn't fit this PC", disabled: !o.fits, icon: "cpu" },
                { value: "kaggle", label: "Kaggle", short: "Kaggle", sub: "Free cloud GPU · about 30 h a week", icon: "cloud" }]}
      onPick={(v) => patchSel(tool, (x) => { x.backend = v; })} />
  );
}

function PromptBar({ tool }) {
  const { state, resolve, patchSel, upload, go, generate, castModel } = useStore();
  const r = resolve(tool);
  const { s, mode, inputs, local } = r;
  const file = useRef(null);
  const ta = useRef(null);
  const p = s.params;
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; });
  const refs = ["image", "image2"].filter((k) => inputs.has(k));
  const wantsPrompt = inputs.has("prompt");
  const showAspect = (inputs.has("aspect") || inputs.has("width")) && !mode.keeps_shape;
  const showQuality = local && (inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels"));
  useEffect(() => {
    const el = ta.current;
    if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 168)}px`; }
  }, [p.prompt]);
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (readiness(state, r, castModel) === "ready") generate(tool);
    }
  };
  return (
    <div className="pbar-wrap">
      {needsConsent(tool, mode.id) && <div className="pbar-note"><Consent tool={tool} /></div>}
      <DownloadNote tool={tool} />
      {wantsPrompt && <PresetChips tool={tool} compact />}
      <div className="pbar">
        <div className="pbar-left">
          <div className="pbar-main">
            {refs.length > 0 && <div className="pbar-refs">{refs.map((k) => <Slot key={k} tool={tool} k={k} modeId={mode.id} variant="thumb" />)}</div>}
            {wantsPrompt ? <textarea ref={ta} rows={1} value={p.prompt || ""} placeholder={TOOL[tool].prompt} onKeyDown={onKey}
                                     aria-label={TOOL[tool].prompt} onChange={(e) => set("prompt", e.target.value)} />
              : <p className="pbar-none">Add a photo and press Generate. No words needed: you get a PNG with a transparent background.</p>}
          </div>
          <ShortPromptHint tool={tool} />
          <div className="pbar-chips">
            {tool === "image" && (
              <button className="pchip icon" title="Add a photo to edit it" onClick={() => file.current?.click()}><Icon name="plus" size={16} /></button>
            )}
            {wantsPrompt && <PromptTools tool={tool} />}
            <CharacterChip tool={tool} />
            {showAspect && (
              <ChoiceChip icon="ratio" label="Aspect ratio" value={p.aspect} width={170}
                          options={ASPECTS.map((a) => ({ value: a, label: a }))} onPick={(v) => set("aspect", v)} />
            )}
            {showQuality && (
              <ChoiceChip icon="gem" label="Quality" value={p.quality} width={220}
                          options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub }))} onPick={(v) => set("quality", v)} />
            )}
            {local && mode.kaggle && <RunOnChip tool={tool} />}
            {inputs.has("seed") && <SeedChip value={p.seed} onChange={(v) => set("seed", v)} />}
            {wantsPrompt && <Stepper value={Number(p.count || 1)} onChange={(v) => set("count", v)} />}
          </div>
        </div>
        <GenerateButton tool={tool} variant="bar" />
      </div>
      <input ref={file} type="file" accept="image/*" hidden
             onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) { upload("edit", "image", f); go("edit"); } }} />
    </div>
  );
}

export function ImageStudio({ tool }) {
  const { jobList, resolve } = useStore();
  const [cols, setCols] = useCols("hf.cols.image", 4);
  const r = resolve(tool);
  if (!r) return <div className="page"><EmptyHero tool={tool} /></div>;
  const list = SITE ? [] : jobList.filter((j) => j.tool === tool && j.status !== "cancelled");
  return (
    <div className="studio-image">
      <div className="studio-head">
        <div className="pill-tabs">
          {["image", "edit"].map((t) => <a key={t} href={`#/${t}`} className={t === tool ? "on" : ""}><Icon name={TOOL[t].icon} size={15} />{TOOL[t].name}</a>)}
        </div>
        <div className="head-right">
          {list.length > 0 && <span className="dim">{list.length} {list.length === 1 ? "result" : "results"}</span>}
          <SizeSlider cols={cols} setCols={setCols} />
        </div>
      </div>
      <ModeTabs tool={tool} wide />
      <ModelRail tool={tool} />
      {tool === "edit" && list.length < 12 && <AppRow tool={tool} />}
      {list.length ? <>{tool === "edit" && <div className="sec-head tight"><h2>Your edits</h2></div>}<Masonry jobs={list} cols={cols} /></> : tool !== "edit" && <EmptyHero tool={tool} o={r.o} />}
      <PromptBar tool={tool} />
    </div>
  );
}

// ------------------------------------------------------------------ side-panel studio
const groupTabs = (tool) => NAV.find((g) => g.items?.includes(tool)).items;

// The pages of one menu group, on top of the left panel. Four don't fit with their full names.
export function SideTabs({ tool }) {
  const tabs = groupTabs(tool);
  return <div className={`side-tabs n${tabs.length}`}>{tabs.map((t) => <a key={t} href={`#/${t}`} className={t === tool ? "on" : ""}>{tabs.length > 3 ? TOOL[t].short : TOOL[t].name}</a>)}</div>;
}

export function Label({ children, right }) {
  return <div className="flabel"><span>{children}</span>{right}</div>;
}

function VoicePicker({ tool }) {
  const { resolve, patchSel, voices, loadVoices } = useStore();
  const { s, o } = resolve(tool);
  useEffect(() => { loadVoices(); }, [loadVoices]);
  const list = useMemo(() => (o.backend === "gemini"
    ? (voices?.gemini?.length ? voices.gemini : ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"])
    : (voices?.kokoro?.length ? voices.kokoro : ["af_heart", "af_bella", "am_adam", "bf_emma", "bm_george"])), [o.backend, voices]);
  const value = s.params.voice || list[0];
  useEffect(() => { if (!s.params.voice && list[0]) patchSel(tool, (x) => { x.params.voice = list[0]; }); }, [s.params.voice, list, patchSel, tool]);
  return (
    <div className="select">
      <select value={value} onChange={(e) => patchSel(tool, (x) => { x.params.voice = e.target.value; })}>
        {list.map((v) => <option key={v} value={v}>{voiceLabel(v)}</option>)}
      </select>
      <Icon name="chevD" size={15} />
    </div>
  );
}

function SidePanel({ tool }) {
  const { resolve, patchSel } = useStore();
  const { s, o, tab, mode, inputs, durations, local, canType, typed, canCast } = resolve(tool);
  const p = s.params;
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; });
  const short = useShortClip({ s, mode });
  const slots = SLOT_KEYS.filter((k) => inputs.has(k));
  const wantsPrompt = inputs.has("prompt");
  const sub = local ? o.modes.filter((m) => tab.modes.includes(m.id)) : [];      // e.g. 2x and 4x under "Video"
  const showAspect = (inputs.has("aspect") || inputs.has("width")) && !mode.keeps_shape;
  const showQuality = local && (inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels"));
  const showLen = durations && (inputs.has("duration") || inputs.has("frames")) && tool !== "upscale";
  const capped = showLen && local && s.backend !== "kaggle" && mode.max_work;      // this GPU has a measured limit
  const tooLong = (d) => (capped && !fitsGpu(mode, p.quality || "standard", d)
    ? { disabled: true, sub: fitsGpu(mode, "standard", d) ? "Pick Standard for this" : fitsGpu(mode, "draft", d) ? "Pick Draft for this" : "Needs a bigger GPU" } : {});
  const voiceCap = local && s.backend !== "kaggle" && !durations && mode.inputs.includes("audio") && inputs.has("duration") && mode.max_work;   // as long as the voice clip
  const voiceSecs = (q) => Math.floor(voiceCap / Number(mode.size?.[q] ?? mode.size?.standard ?? 1) + 0.01);
  const qualitySub = (q, sub) => (voiceCap ? `${sub} · voice up to ${voiceSecs(q)}s ${ON_PC}` : capped && longest(mode, q) < Math.max(...durations) ? `${sub} · up to ${longest(mode, q)}s ${ON_PC}` : sub);
  return (
    <aside className="side">
      <div className="side-scroll">
        {groupTabs(tool).length > 1 ? <SideTabs tool={tool} /> : <div className="side-title"><h2>{TOOL[tool].name}</h2><p>{TOOL[tool].desc}</p></div>}

        <ModeTabs tool={tool} />
        <ModelList tool={tool} />
        {local && mode.kaggle && (
          <Seg value={s.backend} onPick={(v) => patchSel(tool, (x) => { x.backend = v; })}
               options={[{ value: "local", label: MY_PC, disabled: !o.fits, title: o.fits ? "" : "Doesn't fit this PC" }, { value: "kaggle", label: "Kaggle · free GPU" }]} />
        )}

        {sub.length > 1 && (
          <Seg value={mode.id} onPick={(v) => patchSel(tool, (x) => { x.mode = v; })}
               options={sub.map((m) => ({ value: m.id, label: modeLabel(m).replace(/^Upscale a video /, "") }))} />
        )}

        {canType && (
          <Seg value={typed ? "words" : "clip"} onPick={(v) => patchSel(tool, (x) => { x.typed = v === "words"; })}
               options={[{ value: "words", label: "Type the words" }, { value: "clip", label: "Add a voice clip" }]} />
        )}
        {slots.length > 0 && (
          <div className={`slots n${slots.length}`}>{slots.map((k) => <Slot key={k} tool={tool} k={k} modeId={mode.id} />)}</div>
        )}
        {mode.max_clip && local && s.backend !== "kaggle" && (
          <small className="hint">This PC can take up to {[["540p", 0.518], ["720p", 0.922], ["Full HD", 2.074]].map(([n, mp]) => `${Math.floor(mode.max_clip / mp + 0.01)}s at ${n}`).join(", ").replace(/, ([^,]*)$/, " or $1")} (24 frames a second). Longer clip? Cut it into parts.</small>
        )}
        {short && <small className="hint">{shortClipNote(short)}</small>}

        {typed && (
          <div className="fgroup"><Label>What the person says</Label>
            <SayBox value={p.say} onChange={(v) => set("say", v)} voice={p.say_voice} onVoice={(v) => set("say_voice", v)} max={voiceCap ? voiceSecs(p.quality || "standard") : null}
                    placeholder="Hi! I was a single photo a minute ago. Now I can say anything you type." />
          </div>
        )}
        {wantsPrompt && (
          <div className="fgroup">
            {typed && <Label>The scene (optional)</Label>}
            <div className={`prompt-box ${typed ? "low" : ""}`}>
              <textarea rows={tool === "voice" ? 6 : typed ? 2 : 4} value={p.prompt || ""} placeholder={TOOL[tool].example}
                        onChange={(e) => set("prompt", e.target.value)} />
              <div className="prompt-foot">
                <PromptTools tool={tool} />
                {o.audio && <span className="pf-chip on"><Icon name="volume" size={13} />Sound on</span>}
                <span className="pf-count">{(p.prompt || "").length}</span>
              </div>
            </div>
            <ShortPromptHint tool={tool} />
            <PresetChips tool={tool} />
            {canCast && <div className="preset-picks"><CharacterChip tool={tool} /></div>}
            {mode.prompt_hint && <small className="hint">{mode.prompt_hint}</small>}
            {tool === "voice" && o.id === "voxcpm2" && <small className="hint">Voice design: start with a description in brackets, e.g. <i>(A calm, deep male voice) Hello…</i></small>}
          </div>
        )}

        {inputs.has("lyrics") && (
          <div className="fgroup"><Label>Lyrics</Label>
            <textarea className="ta" rows={5} value={p.lyrics || ""} placeholder={"[verse]\nYour words here…\n\nor [instrumental]"} onChange={(e) => set("lyrics", e.target.value)} />
          </div>
        )}
        {inputs.has("target") && (
          <div className="fgroup"><Label>Who to replace in the video</Label>
            <input className="inp" value={p.target || ""} placeholder="e.g. man in the blue shirt" onChange={(e) => set("target", e.target.value)} />
          </div>
        )}
        {tool === "voice" && (o.id === "kokoro" || o.backend === "gemini") && <div className="fgroup"><Label>Voice</Label><VoicePicker tool={tool} /></div>}
        {inputs.has("camera") && mode.choices?.camera && <CameraChips tool={tool} />}

        {(showAspect || showLen || showQuality || inputs.has("multiplier")) && (
          <div className="fgroup settings-grid">
            {mode.keeps_shape && showQuality && <small className="hint shape">The clip keeps the shape of your {mode.size?.shape_of === "video" ? "video" : "photo"}.</small>}
            {(showLen || showAspect || showQuality) && (
              <div className="set-row">
                {showLen && <ChoiceChip icon="clock" label="Length" value={p.duration} width={170} prefer="auto"
                                        options={durations.map((d) => ({ value: d, label: d >= 60 ? `${d / 60} min` : `${d}s`, ...tooLong(d) }))} onPick={(v) => set("duration", v)} />}
                {showAspect && <ChoiceChip icon="ratio" label="Aspect ratio" value={p.aspect} width={170} prefer="auto"
                                           options={ASPECTS.map((a) => ({ value: a, label: a }))} onPick={(v) => set("aspect", v)} />}
                {showQuality && <ChoiceChip icon="gem" label="Quality" value={p.quality} width={220} prefer="auto"
                                            options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub: qualitySub(v, sub) }))} onPick={(v) => set("quality", v)} />}
              </div>
            )}
            {inputs.has("multiplier") && (
              <div><Label>Smoothness</Label>
                <Seg value={Number(p.multiplier || 2)} onPick={(v) => set("multiplier", Number(v))} options={[2, 3, 4].map((x) => ({ value: x, label: `${x}× frames` }))} />
              </div>
            )}
          </div>
        )}
        {local && s.backend === "local" && showLen && <HeavyHint o={o} mode={mode} params={p} onDraft={() => patchSel(tool, (x) => { x.params.quality = "draft"; })} />}
        {inputs.has("seed") && (
          <div className="fgroup"><Label right={<button className="link" onClick={() => set("seed", "")}>Random</button>}>Seed</Label>
            <input className="inp" type="number" placeholder="random" value={p.seed ?? ""} onChange={(e) => set("seed", e.target.value)} />
          </div>
        )}
        {needsConsent(tool, mode.id) && <Consent tool={tool} />}
        <DownloadNote tool={tool} />
      </div>
      <div className="side-foot"><GenerateButton tool={tool} variant="block" /></div>
    </aside>
  );
}

// Long clips in High quality are the slowest thing a PC can be asked for: say so before the wait, not after it.
function HeavyHint({ o, mode, params, onDraft }) {
  const { howLong } = useStore();
  if (!mode.size?.draft || params.quality === "draft") return null;
  const secs = howLong(o, mode, params);
  const draft = howLong(o, mode, { ...params, quality: "draft" });
  const heavy = secs == null && o.tight?.length && params.quality === "high" && Number(params.duration) >= 8;
  if (!heavy && !(secs > 420)) return null;
  return (
    <div className="note heavy"><Icon name="clock" size={14} />
      <span>{secs ? `This takes about ${fmtSecs(secs)} ${SITE ? "on a 12 GB card" : "on your PC"}.` : "Long clips in High are slow on your graphics card."} See it in Draft first{draft ? ` (about ${fmtSecs(draft)})` : ""}, then remake the one you like. <button type="button" className="link" onClick={onDraft}>Switch to Draft</button></span>
    </div>
  );
}

// step 1 and step 2 pictures; step 3 is always Generate
const HOW_FIRST = { image: "image", edit: "upload", video: "film", motion: "image", lipsync: "image", voice: "copy", music: "music", upscale: "upload" };
const HOW_ICON = { image: "ratio", edit: "wand", video: "image", motion: "run", lipsync: "mic", voice: "mic", music: "wave", upscale: "gem" };

function HowItWorks({ tool }) {
  const { resolve } = useStore();
  const { s, o } = resolve(tool);
  const [head, titles] = HOW_HEAD[tool];
  const art = fanArt(tool);
  return (
    <div className="how">
      <span className="how-pill"><Icon name="info" size={14} />How it works</span>
      <h1>{head}</h1>
      <p>{TOOL[tool].desc} {whereLine(s, o)}</p>
      {tool === "motion" && <MotionStrip />}
      <div className="how-steps">
        {HOW[tool].map((t, i) => (
          <div key={i} className={`how-step t-${tool}`}>
            <div className="how-art"><img src={art[i]} alt="" loading="lazy" /><span className="glass-icon"><Icon name={i === 2 ? "sparkle" : i === 1 ? HOW_ICON[tool] : HOW_FIRST[tool]} size={22} /></span></div>
            <span className="how-n">{i + 1}</span><h2>{titles[i]}</h2><p>{t}</p></div>
        ))}
      </div>
      <div className="how-model">
        <ModelArt tool={tool} size={46} />
        <div>
          <b>{o.name}</b>{o.by && <small> by {o.by}</small>}
          <p>{o.blurb}</p>
          <div className="badges"><ModelBadges o={o} backend={s.backend} /></div>
          {o.license_detail && <small className="dim">{o.license_detail}</small>}
        </div>
      </div>
    </div>
  );
}

export function PanelStudio({ tool }) {
  const { jobList, resolve } = useStore();
  const [tab, setTab] = useState("history");
  const [view, setView] = useState(() => localStorage.getItem("hf.view") || "list");
  const [cols, setCols] = useCols("hf.cols.panel", 3);
  useEffect(() => { localStorage.setItem("hf.view", view); }, [view]);
  const r = resolve(tool);
  if (!r) return <div className="page"><EmptyHero tool={tool} /></div>;
  const list = SITE ? [] : jobList.filter((j) => j.tool === tool && j.status !== "cancelled");
  const ids = list.filter((j) => j.status === "done").map((j) => j.id);
  return (
    <div className="studio-panel">
      <SidePanel tool={tool} />
      <section className="feed">
        <div className="feed-head">
          <div className="ul-tabs">
            <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}><Icon name="clock" size={15} />History{list.length > 0 && <span>{list.length}</span>}</button>
            <button className={tab === "how" ? "on" : ""} onClick={() => setTab("how")}><Icon name="info" size={15} />How it works</button>
          </div>
          {tab === "history" && list.length > 0 && (
            <div className="head-right">
              {view === "grid" && <SizeSlider cols={cols} setCols={setCols} />}
              <div className="view-toggle">
                <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} title="List"><Icon name="list" size={15} /></button>
                <button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} title="Grid"><Icon name="grid" size={15} /></button>
              </div>
            </div>
          )}
        </div>
        {tab === "how" ? <HowItWorks tool={tool} />
          : !list.length ? (
            <>
              {EXAMPLES[tool] ? <BigExample tool={tool} o={r.o} s={r.s} /> : <EmptyHero tool={tool} o={r.o} compact />}
              {SAMPLES[tool] && <div className="feed-list"><FeedCard j={SAMPLES[tool]} list={[]} /><p className="sample-note">{SAMPLE_NOTE}</p></div>}
            </>
          )
          : view === "list" ? <div className="feed-list">{list.map((j) => <FeedCard key={j.id} j={j} list={ids} />)}</div>
          : <Masonry jobs={list} cols={cols} />}
      </section>
    </div>
  );
}
