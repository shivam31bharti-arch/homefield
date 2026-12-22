// The two creation layouts: the image gallery with a floating prompt bar, and the side-panel studio
// (video, motion, lip sync, voice, music, upscale) with a history feed.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";
import { ASPECTS, HOW, HOW_HEAD, needsConsent, QUALITY, SLOT_KEYS, TOOL, voiceLabel, whereLine } from "./tools";
import { ChoiceChip, Consent, DownloadNote, FeedCard, GenerateButton, Masonry, ModelArt, ModelBadges, ModelPicker,
         Popover, readiness, Seg, Slot, usePop } from "./components";
import { CAST, fanArt, MotionStrip, SAMPLE_NOTE, SAMPLES } from "./showcase";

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
  if (pr.template) return pr.template.replace("{prompt}", base || pr.example || "").replace(/\s+\.\s*$/, ".").trim();
  if (!base) return pr.append;
  return `${base.replace(/[.,;]?$/, ".")} ${pr.append}`.replace(/\.\./g, ".");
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
      options={[{ value: "local", label: "This PC", short: "This PC", sub: o.fits ? "Free · uses your GPU" : "Doesn't fit this PC", disabled: !o.fits, icon: "cpu" },
                { value: "kaggle", label: "Kaggle", short: "Kaggle", sub: "Free cloud GPU · about 30 h a week", icon: "cloud" }]}
      onPick={(v) => patchSel(tool, (x) => { x.backend = v; })} />
  );
}

function PromptBar({ tool }) {
  const { state, resolve, patchSel, upload, go, generate } = useStore();
  const { s, o, mode, inputs, local } = resolve(tool);
  const pick = usePop();
  const file = useRef(null);
  const ta = useRef(null);
  const p = s.params;
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; });
  const refs = ["image", "image2"].filter((k) => inputs.has(k));
  const showAspect = inputs.has("aspect") || inputs.has("width") || !local;
  const showQuality = local && (inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels"));
  useEffect(() => {
    const el = ta.current;
    if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 168)}px`; }
  }, [p.prompt]);
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (readiness(state, s, o) === "ready") generate(tool);
    }
  };
  return (
    <div className="pbar-wrap">
      {needsConsent(tool, mode.id) && <div className="pbar-note"><Consent tool={tool} /></div>}
      <DownloadNote tool={tool} />
      <PresetChips tool={tool} compact />
      <div className="pbar">
        <div className="pbar-left">
          <div className="pbar-main">
            {refs.length > 0 && <div className="pbar-refs">{refs.map((k) => <Slot key={k} tool={tool} k={k} modeId={mode.id} variant="thumb" />)}</div>}
            <textarea ref={ta} rows={1} value={p.prompt || ""} placeholder={TOOL[tool].prompt} onKeyDown={onKey}
                      onChange={(e) => set("prompt", e.target.value)} />
          </div>
          <div className="pbar-chips">
            {tool === "image" && (
              <button className="pchip icon" title="Add a photo to edit it" onClick={() => file.current?.click()}><Icon name="plus" size={16} /></button>
            )}
            <button className={`pchip model ${pick.open ? "on" : ""}`} onClick={pick.toggle} title="Choose a model">
              <ModelArt tool={tool} size={20} /><span>{o.name}</span><Icon name="chev" size={14} className="dim" />
            </button>
            <ModelPicker tool={tool} pop={pick} prefer="up" />
            {o.modes.length > 1 && (
              <ChoiceChip icon="wand" label="Mode" value={mode.id} width={300}
                          options={o.modes.map((m) => ({ value: m.id, label: modeLabel(m) }))}
                          onPick={(v) => patchSel(tool, (x) => { x.mode = v; })} />
            )}
            {showAspect && (
              <ChoiceChip icon="ratio" label="Aspect ratio" value={p.aspect} width={170}
                          options={ASPECTS.map((a) => ({ value: a, label: a }))} onPick={(v) => set("aspect", v)} />
            )}
            {showQuality && (
              <ChoiceChip icon="gem" label="Quality" value={p.quality} width={220}
                          options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub }))} onPick={(v) => set("quality", v)} />
            )}
            {local && o.kaggle && <RunOnChip tool={tool} />}
            {inputs.has("seed") && <SeedChip value={p.seed} onChange={(v) => set("seed", v)} />}
            <Stepper value={Number(p.count || 1)} onChange={(v) => set("count", v)} />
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
  const list = jobList.filter((j) => j.tool === tool && j.status !== "cancelled");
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
      {list.length ? <Masonry jobs={list} cols={cols} /> : <EmptyHero tool={tool} o={r.o} />}
      <PromptBar tool={tool} />
    </div>
  );
}

// ------------------------------------------------------------------ side-panel studio
const GROUP_TABS = { video: ["video", "motion", "lipsync"], motion: ["video", "motion", "lipsync"], lipsync: ["video", "motion", "lipsync"],
                     voice: ["voice", "music"], music: ["voice", "music"], upscale: ["upscale"] };

function PresetCard({ tool }) {
  const { resolve } = useStore();
  const pick = usePop();
  const { s, o } = resolve(tool);
  return (
    <>
      <button className={`preset t-${tool}`} onClick={pick.toggle}>
        <span className="preset-art"><img src={fanArt(tool)[0]} alt="" /></span>
        <span className="preset-top"><span className="kicker">Model</span><span className="change">Change<Icon name="chev" size={13} /></span></span>
        <span className="preset-name">{o.name}</span>
        <span className="badges"><ModelBadges o={o} backend={s.backend} compact /></span>
      </button>
      <ModelPicker tool={tool} pop={pick} prefer="down" />
    </>
  );
}

function Label({ children, right }) {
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
  const { s, o, mode, inputs, durations, local } = resolve(tool);
  const p = s.params;
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; });
  const slots = SLOT_KEYS.filter((k) => inputs.has(k));
  const wantsPrompt = inputs.has("prompt") || (!local && tool !== "upscale");
  const showAspect = inputs.has("aspect") || inputs.has("width") || (!local && tool === "video");
  const showQuality = local && (inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels"));
  const showLen = durations && (inputs.has("duration") || inputs.has("frames") || !local) && tool !== "upscale";
  const tabs = GROUP_TABS[tool];
  return (
    <aside className="side">
      <div className="side-scroll">
        {tabs.length > 1 ? (
          <div className="side-tabs">{tabs.map((t) => <a key={t} href={`#/${t}`} className={t === tool ? "on" : ""}>{TOOL[t].name}</a>)}</div>
        ) : <div className="side-title"><h2>{TOOL[tool].name}</h2><p>{TOOL[tool].desc}</p></div>}

        <PresetCard tool={tool} />
        {local && o.kaggle && (
          <Seg value={s.backend} onPick={(v) => patchSel(tool, (x) => { x.backend = v; })}
               options={[{ value: "local", label: "This PC", disabled: !o.fits, title: o.fits ? "" : "Doesn't fit this PC" }, { value: "kaggle", label: "Kaggle · free GPU" }]} />
        )}

        {o.modes.length > 1 && (
          <div className="fgroup"><Label>Mode</Label>
            <div className="mode-list">{o.modes.map((m) => (
              <button key={m.id} className={m.id === mode.id ? "on" : ""} onClick={() => patchSel(tool, (x) => { x.mode = m.id; })}>{modeLabel(m)}</button>
            ))}</div>
          </div>
        )}

        {slots.length > 0 && (
          <div className={`slots n${slots.length}`}>{slots.map((k) => <Slot key={k} tool={tool} k={k} modeId={mode.id} />)}</div>
        )}

        {wantsPrompt && (
          <div className="fgroup">
            <div className="prompt-box">
              <textarea rows={tool === "voice" ? 6 : 4} value={p.prompt || ""} placeholder={TOOL[tool].example}
                        onChange={(e) => set("prompt", e.target.value)} />
              <div className="prompt-foot">
                <span className="pf-label">{TOOL[tool].prompt}</span>
                {o.audio && <span className="pf-chip on"><Icon name="volume" size={13} />Sound on</span>}
                <span className="pf-count">{(p.prompt || "").length}</span>
              </div>
            </div>
            <PresetChips tool={tool} />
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
            {(showLen || showAspect || showQuality) && (
              <div className="set-row">
                {showLen && <ChoiceChip icon="clock" label="Length" value={p.duration} width={170} prefer="auto"
                                        options={durations.map((d) => ({ value: d, label: d >= 60 ? `${d / 60} min` : `${d}s` }))} onPick={(v) => set("duration", v)} />}
                {showAspect && <ChoiceChip icon="ratio" label="Aspect ratio" value={p.aspect} width={170} prefer="auto"
                                           options={ASPECTS.map((a) => ({ value: a, label: a }))} onPick={(v) => set("aspect", v)} />}
                {showQuality && <ChoiceChip icon="gem" label="Quality" value={p.quality} width={220} prefer="auto"
                                            options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub }))} onPick={(v) => set("quality", v)} />}
              </div>
            )}
            {inputs.has("multiplier") && (
              <div><Label>Smoothness</Label>
                <Seg value={Number(p.multiplier || 2)} onPick={(v) => set("multiplier", Number(v))} options={[2, 3, 4].map((x) => ({ value: x, label: `${x}× frames` }))} />
              </div>
            )}
          </div>
        )}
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
  const list = jobList.filter((j) => j.tool === tool && j.status !== "cancelled");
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
              <EmptyHero tool={tool} o={r.o} compact />
              {SAMPLES[tool] && <div className="feed-list"><FeedCard j={SAMPLES[tool]} list={[]} /><p className="sample-note">{SAMPLE_NOTE}</p></div>}
            </>
          )
          : view === "list" ? <div className="feed-list">{list.map((j) => <FeedCard key={j.id} j={j} list={ids} />)}</div>
          : <Masonry jobs={list} cols={cols} />}
      </section>
    </div>
  );
}
