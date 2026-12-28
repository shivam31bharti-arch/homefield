// Explore (home), Assets (everything you made) and Models (what runs on this PC).
import { useState } from "react";
import { Icon, Logo } from "./icons";
import { useStore } from "./store";
import { fmtSecs } from "./api";
import { NEW_BADGE, TOOL, TOOLS } from "./tools";
import { AppGrid } from "./appcards";
import { StartBand } from "./home";
import { Masonry } from "./components";
import { OUTSKILL, REPO, SITE, VERSION_2 } from "./site";
import { ArtMedia, FEATURE_ART, H3Strip, Inspiration, MotionShow, SAMPLE_NOTE, modelThumb, SAMPLES, TILE_SAMPLES, TOOL_ART, toolThumb, WIDE_ART } from "./showcase";

// ------------------------------------------------------------------ explore
function Art({ art, tool, className = "ex-art" }) {
  return (
    <div className={`${className} t-${tool}`}>
      <ArtMedia art={art} />
      {NEW_BADGE.has(tool) && <span className="new">New</span>}
      <span className="go-chip"><Icon name="arrowR" size={15} /></span>
    </div>
  );
}

const FEATURES = [["animate", "video", { tab: "i2v" }, "Image to video", "bring any photo to life"],
                  ["video", "video", { tab: "t2v" }, "Text to video", "type a scene, get a clip with sound"],
                  ["motion", "motion", { tab: "motion" }, "Motion control", "copy any move"]];

function FeatureRow() {
  const { openTool } = useStore();
  return (
    <div className="feat-row">
      {FEATURES.map(([key, tool, opts, a, b]) => (
        <a key={key} href={`#/${tool}`} className="feat" onClick={(e) => { e.preventDefault(); openTool(tool, opts); }}>
          <Art art={FEATURE_ART[key]} tool={tool} className="feat-art" />
          <span className="feat-cap">{a}: <span>{b}</span></span>
        </a>
      ))}
    </div>
  );
}

function PromoRow() {
  const { state, toolOptions, chooseModel, go } = useStore();
  const m = state.machine;
  const seen = new Set();
  const picks = (state.plan?.picks || []).filter((p) => p.model && !seen.has(p.model + p.tool) && seen.add(p.model + p.tool));
  const open = (p) => {
    const o = toolOptions(p.tool).find((x) => x.id === p.model);
    if (o) chooseModel(p.tool, o);
    go(p.tool);
  };
  const tiles = picks.length
    ? picks.slice(0, 6).map((p) => ({ key: p.model + p.tool, model: p.model, tool: p.tool, name: p.name, sub: p.why || p.label,
        badge: p.where === "local" ? ["good", "This PC"] : p.where === "kaggle" ? ["kaggle", "Kaggle"] : ["paid", p.where], onClick: () => open(p) }))
    : TOOLS.slice(0, 6).map((t) => ({ key: t, tool: t, name: TOOL[t].name, sub: TOOL[t].desc, badge: NEW_BADGE.has(t) ? ["acc", "New"] : null, onClick: () => go(t) }));
  return (
    <div className="promo-row">
      <div className="promo">
        <span className="promo-pill">Free &amp; open source</span>
        <h2>Your own AI studio <em>on your own PC</em></h2>
        <p>Images, video, voice, music, motion and upscaling with the best open models that fit your computer{m.runtime === "cpu" ? ", plus free Kaggle GPUs" : ""}. No credits. No watermark.</p>
        <button className="btn accent" onClick={() => go(picks[0]?.tool || "image")}>Start creating<Icon name="arrowR" size={15} /></button>
      </div>
      <div className="tiles">
        {tiles.map((t) => (
          <button key={t.key} className="mtile" onClick={t.onClick}>
            <img src={t.model ? modelThumb(t.model, t.tool) : toolThumb(t.tool)} alt="" />
            {t.badge && <span className={`badge ${t.badge[0]}`}>{t.badge[1]}</span>}
            <b>{t.name}</b>
            <small>{t.sub}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function ToolGrid() {
  return (
    <div className="ex-grid">
      {TOOLS.map((t) => (
        <a key={t} href={`#/${t}`} className="ex-card">
          <Art art={TOOL_ART[t]} tool={t} />
          <b>{TOOL[t].name}</b>
          <small>{TOOL[t].desc}</small>
        </a>
      ))}
    </div>
  );
}

function WideRow() {
  const { state, go, setModal } = useStore();
  return (
    <div className="wide-row">
      <div className="wide">
        <div className="wide-art"><ArtMedia art={WIDE_ART.cloud} /></div>
        <div className="wide-k">Weak PC? <span>About 30 h a week</span><span>Free</span></div>
        <h2>Free GPUs in the cloud</h2>
        <p>Kaggle runs images, video, voice and music on a free GPU in your own account.</p>
        <div className="wide-btns">
          <button className="btn white lg" onClick={() => setModal({ type: "settings", focus: "KAGGLE_API_TOKEN" })}>
            <Icon name={state.kaggle.configured ? "check" : "cloud"} size={16} />{state.kaggle.configured ? "Kaggle is connected" : "Connect Kaggle"}</button>
        </div>
      </div>
      <div className="wide alt">
        <div className="wide-art"><ArtMedia art={WIDE_ART.upscale} /></div>
        <div className="wide-k">The clarity layer</div>
        <h2>Upscale anything</h2>
        <p>Sharper, bigger and smoother images and videos.</p>
        <button className="btn white lg" onClick={() => go("upscale")}><Icon name="play" size={15} />Open Upscale</button>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="foot-brand">
        <div className="brand"><Logo size={28} /><span>Homefield</span></div>
        <p>A free, open-source AI studio that runs on your own computer. {SITE ? "On this preview, the words you type and the files you add stay in your browser." : "Nothing leaves this PC unless you pick Kaggle or a paid key."}</p>
      </div>
      <div className="foot-col"><b>Create</b>{[...TOOLS, "film"].map((t) => <a key={t} href={`#/${t}`}>{TOOL[t].name}</a>)}</div>
      <div className="foot-col"><b>Library</b><a href="#/assets">Assets</a><a href="#/models">Models</a><a href="#/explore">Explore</a></div>
      <div className="foot-col"><b>About</b><span>Homefield code: MIT licence</span><span>Each model keeps its own licence (see Models)</span>{SITE ? <><a href={VERSION_2}>See version 2</a><a href={REPO} target="_blank" rel="noopener noreferrer">Homefield on GitHub</a><a href={OUTSKILL} target="_blank" rel="noopener noreferrer">Made by Outskill</a></> : <span>Runs at 127.0.0.1, this PC only</span>}</div>
      <div className="foot-small">Homefield is an independent open-source project. It is not affiliated with any commercial AI studio.</div>
    </footer>
  );
}

export function Explore() {
  const { jobList, toolOptions } = useStore();
  const h3 = toolOptions("video").some((o) => o.id === "h3-flex" && o.fits);      // hidden where the licence or the PC doesn't allow it
  const recent = SITE ? [] : jobList.filter((j) => j.status !== "cancelled" && j.status !== "failed").slice(0, 24);
  return (
    <div className="page explore">
      <StartBand />
      <FeatureRow />
      <AppGrid />
      <PromoRow />
      {h3 && <><div className="sec-head"><h2>Made with MiniMax H3</h2><span className="dim">Video with sound, made on a home PC. Runs on 8 GB cards in small size, 12 GB in full. Powered by MiniMax H3.</span></div>
        <H3Strip /></>}
      <div className="sec-head"><h2>Create anything</h2><a href="#/models">All models<Icon name="chev" size={14} /></a></div>
      <ToolGrid />
      <MotionShow />
      <div className="sec-head"><h2>Get inspired</h2><span className="dim">Made with Homefield's own models. Click one to use its prompt.</span></div>
      <Inspiration />
      <div className="sec-head"><h2>Your creations</h2>{recent.length > 0 && <a href="#/assets">Open Assets<Icon name="chev" size={14} /></a>}</div>
      {recent.length ? <Masonry jobs={recent} wall /> : <><Masonry jobs={[SAMPLES.voice]} wall /><p className="sample-note">{SAMPLE_NOTE}</p></>}
      <WideRow />
      <Footer />
    </div>
  );
}

// ------------------------------------------------------------------ assets
const KIND_FILTERS = [["all", "All"], ["image", "Images"], ["video", "Videos"], ["audio", "Audio"]];

export function Assets() {
  const { jobList } = useStore();
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [cols, setCols] = useState(5);
  const mine = jobList.filter((j) => j.status !== "cancelled");
  const showSamples = mine.length === 0;
  const list = (showSamples ? TILE_SAMPLES : mine)
    .filter((j) => kind === "all" || (j.outputs?.[0]?.kind || (["video", "motion", "lipsync", "film"].includes(j.tool) ? "video" : ["voice", "music"].includes(j.tool) ? "audio" : "image")) === kind)
    .filter((j) => !q || `${j.params?.prompt || ""} ${j.model_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page assets">
      <div className="page-head">
        <div><h1>Assets</h1><p>{SITE ? "What you make lands here, on your own computer. These are our examples." : <>Everything you made on this computer. Files live in <code>data/jobs</code>.</>}</p></div>
      </div>
      <div className="toolbar">
        <div className="pill-tabs">{KIND_FILTERS.map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <div className="head-right">
          <label className="search"><Icon name="search" size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prompts" /></label>
          <label className="size-slider"><Icon name="grid" size={15} /><input type="range" aria-label="Thumbnail size" min={2} max={7} value={9 - cols} onChange={(e) => setCols(9 - Number(e.target.value))} /></label>
        </div>
      </div>
      {list.length ? <Masonry jobs={list} cols={cols} /> : <div className="callout"><Icon name="folder" size={18} /><span>{q || kind !== "all" ? "Nothing matches." : "No creations yet."}</span></div>}
      {showSamples && list.length > 0 && <p className="sample-note">{SAMPLE_NOTE.replace("Sample", "Samples")}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ models
export function Models() {
  const { state, toolOptions, download, chooseModel, go, startEngine, setModal } = useStore();
  const [filter, setFilter] = useState("all");
  const m = state.machine;
  const rows = [];
  for (const t of TOOLS) {
    for (const o of toolOptions(t).filter((x) => x.backend === "local")) {
      const ex = rows.find((r) => r.o.id === o.id);
      if (ex) ex.tools.push(t); else rows.push({ o, tools: [t] });
    }
  }
  const status = (o) => {
    const d = state.downloads?.[o.id];
    if (o.tested && Object.values(o.tested).some((t) => t.ok)) return "tested";
    if (o.installed) return "installed";
    if (d?.status === "running") return "downloading";
    if (o.fits) return o.disk_ok === false ? "disk full" : "available";
    return o.kaggle ? "kaggle" : o.why_not || (state.machine.runtime === "cpu" ? "needs a GPU" : "too big");
  };
  const shown = rows.filter((r) => filter === "all" || (filter === "mine" ? ["tested", "installed", "downloading"].includes(status(r.o)) : r.tools.includes(filter)));
  const totalGb = rows.filter((r) => r.o.installed).reduce((a, r) => a + (r.o.needs.disk || 0), 0);
  return (
    <div className="page models">
      <div className="page-head">
        <div><h1>Models</h1><p>Open models that run on {SITE ? "your own" : "this"} computer, each with an official ComfyUI workflow. Download only what you use.</p>
          <p className="mem-line"><Icon name="info" size={14} />Tested on one 12 GB card only. On 8 GB or 6 GB cards a model may not fit. <button className="link" onClick={() => setModal({ type: "memory" })}>See what we measured</button></p></div>
        {!SITE && <div className="machine-card">
          <Icon name="cpu" size={22} />
          <div><b>{m.name}</b><small>{m.vram_gb} GB GPU · {m.ram_gb} GB RAM · {totalGb.toFixed(0)} GB of models</small></div>
          <span className={`dot ${state.engine.running ? "ok" : state.engine.installed ? "warn" : ""}`} />
          {!state.engine.running && state.engine.installed && <button className="btn sm" onClick={startEngine}>Start engine</button>}
        </div>}
      </div>
      <div className="toolbar">
        <div className="pill-tabs scroll">
          {[["all", "All"], ...(SITE ? [] : [["mine", "Downloaded"]]), ...TOOLS.map((t) => [t, TOOL[t].short])].map(([k, l]) => (
            <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>))}
        </div>
      </div>
      <div className="model-grid">
        {shown.map(({ o, tools }) => {
          const st = status(o);
          const d = state.downloads?.[o.id];
          const ok = o.tested && Object.values(o.tested).find((t) => t.ok);
          const off = !SITE && !o.fits && !o.kaggle;
          return (
            <div key={o.id} className={`mcard ${off ? "too-big" : ""}`}>
              <div className="mcard-top">
                <img className="mcard-art" src={modelThumb(o.id, tools[0])} alt="" loading="lazy" />
                <div className="mcard-title"><b>{o.name}</b>{o.by && <small>by {o.by}</small>}</div>
                <span className={`badge ${st === "tested" || st === "installed" ? "good" : st === "kaggle" ? "kaggle" : off || st === "disk full" ? "bad" : st === "downloading" ? "acc" : ""}`}>
                  {st === "tested" ? `✓ tested${ok?.secs ? ` · ${fmtSecs(ok.secs)}` : ""}` : st}</span>
              </div>
              <p>{o.blurb}</p>
              <div className="mcard-meta">
                <span><Icon name="cpu" size={13} />{o.needs.vram} GB GPU</span>
                <span><Icon name="folder" size={13} />{o.needs.disk} GB{!o.installed && o.download_gb < o.needs.disk - 1 ? ` (${o.download_gb} GB left to download)` : ""}</span>
                <span title={o.license_detail}><Icon name="shield" size={13} />{o.license}</span>
              </div>
              <div className="mcard-meta">
                {tools.map((t) => <span key={t} className="tag">{TOOL[t].short}</span>)}
                {o.recommended && <span className="tag acc">{SITE ? "our pick" : "picked"}</span>}
                {o.gated && !o.installed && <span className="tag warn" title={`Accept the licence on huggingface.co/${o.gated} and add a token in Settings`}>needs HF token</span>}
              </div>
              {o.fits && o.memory_note && <div className={`mcard-mem ${o.memory_note.ok ? "" : "warn"}`} title={o.memory_note.text}><Icon name={o.memory_note.ok ? "check" : "info"} size={13} />{o.memory_note.short}</div>}
              {st === "downloading" && <div className="mcard-log">{(d.log || []).slice(-1)[0] || "Starting…"}</div>}
              {d?.status === "failed" && !o.installed && <div className="mcard-log bad">{d.error}</div>}
              <div className="mcard-actions">
                {st === "disk full" && <span className="dim">Free {Math.ceil(o.download_gb + 2 - (state.disk_free || 0))} GB more on this disk to download it.</span>}
                {(SITE || (o.fits && !o.installed)) && st !== "downloading" && st !== "disk full" && <button className="btn sm accent" onClick={() => download(o)}><Icon name="down" size={14} />Download</button>}
                {st === "downloading" && <button className="btn sm" disabled><span className="spin sm" />Downloading</button>}
                {!off && (o.fits || !SITE) && st !== "disk full" && <button className="btn sm ghost" onClick={() => { chooseModel(tools[0], o); go(tools[0]); }}>Use<Icon name="chev" size={13} /></button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
