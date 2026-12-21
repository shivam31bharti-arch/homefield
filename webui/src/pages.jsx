// Explore (home), Assets (everything you made) and Models (what runs on this PC).
import { useEffect, useMemo, useState } from "react";
import { Icon, Logo } from "./icons";
import { useStore } from "./store";
import { fmtSecs, shortGpu } from "./api";
import { NEW_BADGE, TOOL, TOOLS } from "./tools";
import { Masonry, ModelArt } from "./components";

// ------------------------------------------------------------------ explore
function Hero() {
  const { state, jobList, go, setModal } = useStore();
  const m = state.machine;
  const picks = (state.plan?.picks || []).filter((p) => p.model);
  const shots = jobList.filter((j) => j.status === "done" && j.outputs?.[0]?.kind === "image").slice(0, 4).map((j) => j.outputs[0].url);
  const slides = [
    { k: "Free & open source", t: "Your own AI studio", a: "Free, on your PC",
      p: `Images, video, voice, music, motion and upscaling with the best open models that fit ${shortGpu(m.name) || "your computer"}. No credits. No watermark.`,
      cta: ["Start creating", () => go(picks[0]?.tool || "image")], cta2: ["See my models", () => go("models")], art: "a1" },
    { k: "Motion control", t: "Copy any move", a: "With your character",
      p: "Add a photo and a video. Your character copies the dance, the walk or the gesture, frame by frame.",
      cta: ["Try Motion Control", () => go("motion")], art: "a2" },
    { k: "Video", t: "Text or image", a: "To video with sound",
      p: "Wan 2.2 with FastWan in 4 steps, LTX and more. Start and end frames, 16:9 or 9:16.",
      cta: ["Create a video", () => go("video")], art: "a3" },
    { k: "Weak PC?", t: "Free cloud GPUs", a: "Through Kaggle",
      p: "About 30 free GPU hours a week. Homefield sends the job to your own Kaggle account and brings the result back.",
      cta: [state.kaggle.configured ? "Kaggle is connected" : "Connect Kaggle", () => setModal({ type: "settings" })], art: "a4" },
  ];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setI((x) => (x + 1) % slides.length), 7000);
    return () => clearTimeout(t);
  }, [i, paused, slides.length]);
  return (
    <section className="hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {slides.map((s, n) => (
        <div key={n} className={`slide ${s.art} ${n === i ? "on" : ""}`}>
          <div className="slide-bg">
            {shots[n] ? <img src={shots[n]} alt="" /> : <><span className="orb o1" /><span className="orb o2" /><span className="orb o3" /></>}
            <div className="glass-float"><span /><span /><span /></div>
          </div>
          <div className="slide-body">
            <span className="kicker-pill">{s.k}</span>
            <h1>{s.t}<em>{s.a}</em></h1>
            <p>{s.p}</p>
            <div className="slide-ctas">
              <button className="btn accent lg" onClick={s.cta[1]}>{s.cta[0]}<Icon name="arrowR" size={16} /></button>
              {s.cta2 && <button className="btn glass lg" onClick={s.cta2[1]}>{s.cta2[0]}</button>}
            </div>
          </div>
        </div>
      ))}
      <div className="dots">{slides.map((_, n) => <button key={n} className={n === i ? "on" : ""} onClick={() => setI(n)} aria-label={`Slide ${n + 1}`}><i /></button>)}</div>
    </section>
  );
}

function PickCards() {
  const { state, toolOptions, chooseModel, go } = useStore();
  const seen = new Set();
  const picks = (state.plan?.picks || []).filter((p) => p.model && !seen.has(p.model + p.tool) && seen.add(p.model + p.tool));
  if (!picks.length) {
    return (
      <div className="callout">
        <Icon name="info" size={18} />
        <span>No plan yet. Run <b>/setup</b> in OpenCode (or <code>uv run homefield recommend</code>) to get model picks for this PC.</span>
      </div>
    );
  }
  const open = (p) => {
    const o = toolOptions(p.tool).find((x) => x.id === p.model);
    if (o) chooseModel(p.tool, o);
    go(p.tool);
  };
  return (
    <div className="pick-cards">
      {picks.slice(0, 9).map((p) => (
        <button key={p.model + p.tool} className="pcard" onClick={() => open(p)}>
          <div className="pcard-top">
            <ModelArt tool={p.tool} size={40} />
            <span className={`badge ${p.where === "local" ? "good" : p.where === "kaggle" ? "kaggle" : "paid"}`}>{p.where === "local" ? "This PC" : p.where}</span>
          </div>
          <b>{p.name}</b>
          <small>{p.why || p.label}</small>
        </button>
      ))}
    </div>
  );
}

function ToolCards() {
  const { jobList } = useStore();
  const latest = useMemo(() => {
    const m = {};
    for (const j of jobList) {
      const o = j.outputs?.[0];
      if (j.status === "done" && o && !m[j.tool] && (o.kind === "image" || o.kind === "video")) m[j.tool] = o;
    }
    return m;
  }, [jobList]);
  return (
    <div className="tool-cards">
      {TOOLS.map((t) => (
        <a key={t} href={`#/${t}`} className={`tcard t-${t}`}>
          <div className="tcard-art">
            {latest[t]?.kind === "image" ? <img src={latest[t].url} alt="" loading="lazy" />
              : latest[t]?.kind === "video" ? <video src={latest[t].url} muted loop autoPlay playsInline preload="metadata" />
              : <span className="tcard-icon"><Icon name={TOOL[t].icon} size={44} /></span>}
            {NEW_BADGE.has(t) && <span className="new">New</span>}
          </div>
          <div className="tcard-body"><b>{TOOL[t].name}</b><small>{TOOL[t].desc}</small></div>
        </a>
      ))}
    </div>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="foot-brand">
        <div className="brand"><Logo size={28} /><span>Homefield</span></div>
        <p>A free, open-source AI studio that runs on your own computer. Nothing leaves this PC unless you pick Kaggle or a paid key.</p>
      </div>
      <div className="foot-col"><b>Create</b>{TOOLS.map((t) => <a key={t} href={`#/${t}`}>{TOOL[t].name}</a>)}</div>
      <div className="foot-col"><b>Library</b><a href="#/assets">Assets</a><a href="#/models">Models</a><a href="#/explore">Explore</a></div>
      <div className="foot-col"><b>About</b><span>Homefield code: MIT licence</span><span>Each model keeps its own licence (see Models)</span><span>Runs at 127.0.0.1, this PC only</span></div>
      <div className="foot-small">Homefield is an independent open-source project. It is not affiliated with any commercial AI studio.</div>
    </footer>
  );
}

export function Explore() {
  const { jobList } = useStore();
  const recent = jobList.filter((j) => j.status !== "cancelled" && j.status !== "failed").slice(0, 24);
  return (
    <div className="page explore">
      <Hero />
      <div className="sec-head"><h2>Picked for this computer</h2><a href="#/models">All models<Icon name="chev" size={14} /></a></div>
      <PickCards />
      <div className="sec-head"><h2>Create anything</h2></div>
      <ToolCards />
      <div className="sec-head"><h2>Your creations</h2>{recent.length > 0 && <a href="#/assets">Open Assets<Icon name="chev" size={14} /></a>}</div>
      {recent.length ? <Masonry jobs={recent} wall /> : <div className="callout"><Icon name="sparkle" size={18} /><span>Nothing here yet. Pick a tool above and make your first image, video or voice.</span></div>}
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
  const list = jobList.filter((j) => j.status !== "cancelled")
    .filter((j) => kind === "all" || (j.outputs?.[0]?.kind || (["video", "motion", "lipsync"].includes(j.tool) ? "video" : ["voice", "music"].includes(j.tool) ? "audio" : "image")) === kind)
    .filter((j) => !q || `${j.params?.prompt || ""} ${j.model_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page assets">
      <div className="page-head">
        <div><h1>Assets</h1><p>Everything you made on this computer. Files live in <code>data/jobs</code>.</p></div>
      </div>
      <div className="toolbar">
        <div className="pill-tabs">{KIND_FILTERS.map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <div className="head-right">
          <label className="search"><Icon name="search" size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prompts" /></label>
          <label className="size-slider"><Icon name="grid" size={15} /><input type="range" min={2} max={7} value={9 - cols} onChange={(e) => setCols(9 - Number(e.target.value))} /></label>
        </div>
      </div>
      {list.length ? <Masonry jobs={list} cols={cols} /> : <div className="callout"><Icon name="folder" size={18} /><span>{q || kind !== "all" ? "Nothing matches." : "No creations yet."}</span></div>}
    </div>
  );
}

// ------------------------------------------------------------------ models
export function Models() {
  const { state, toolOptions, download, chooseModel, go, startEngine } = useStore();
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
    if (o.fits) return "available";
    return o.kaggle ? "kaggle" : "too big";
  };
  const shown = rows.filter((r) => filter === "all" || (filter === "mine" ? ["tested", "installed", "downloading"].includes(status(r.o)) : r.tools.includes(filter)));
  const totalGb = rows.filter((r) => r.o.installed).reduce((a, r) => a + (r.o.needs.disk || 0), 0);
  return (
    <div className="page models">
      <div className="page-head">
        <div><h1>Models</h1><p>Open models that run on this computer, each with an official ComfyUI workflow. Download only what you use.</p></div>
        <div className="machine-card">
          <Icon name="cpu" size={22} />
          <div><b>{m.name}</b><small>{m.vram_gb} GB GPU · {m.ram_gb} GB RAM · {totalGb.toFixed(0)} GB of models</small></div>
          <span className={`dot ${state.engine.running ? "ok" : state.engine.installed ? "warn" : ""}`} />
          {!state.engine.running && state.engine.installed && <button className="btn sm" onClick={startEngine}>Start engine</button>}
        </div>
      </div>
      <div className="toolbar">
        <div className="pill-tabs scroll">
          {[["all", "All"], ["mine", "Downloaded"], ...TOOLS.map((t) => [t, TOOL[t].short])].map(([k, l]) => (
            <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>))}
        </div>
      </div>
      <div className="model-grid">
        {shown.map(({ o, tools }) => {
          const st = status(o);
          const d = state.downloads?.[o.id];
          const ok = o.tested && Object.values(o.tested).find((t) => t.ok);
          return (
            <div key={o.id} className={`mcard ${st.replace(" ", "-")}`}>
              <div className="mcard-top">
                <ModelArt tool={tools[0]} size={44} />
                <div className="mcard-title"><b>{o.name}</b>{o.by && <small>by {o.by}</small>}</div>
                <span className={`badge ${st === "tested" || st === "installed" ? "good" : st === "kaggle" ? "kaggle" : st === "too big" ? "bad" : st === "downloading" ? "acc" : ""}`}>
                  {st === "tested" ? `✓ tested${ok?.secs ? ` · ${fmtSecs(ok.secs)}` : ""}` : st}</span>
              </div>
              <p>{o.blurb}</p>
              <div className="mcard-meta">
                <span><Icon name="cpu" size={13} />{o.needs.vram} GB GPU</span>
                <span><Icon name="folder" size={13} />{o.needs.disk} GB</span>
                <span title={o.license_detail}><Icon name="shield" size={13} />{o.license}</span>
              </div>
              <div className="mcard-meta">
                {tools.map((t) => <span key={t} className="tag">{TOOL[t].short}</span>)}
                {o.recommended && <span className="tag acc">picked</span>}
                {o.gated && !o.installed && <span className="tag warn" title={`Accept the licence on huggingface.co/${o.gated} and add a token in Settings`}>needs HF token</span>}
              </div>
              {st === "downloading" && <div className="mcard-log">{(d.log || []).slice(-1)[0] || "Starting…"}</div>}
              {d?.status === "failed" && !o.installed && <div className="mcard-log bad">{d.error}</div>}
              <div className="mcard-actions">
                {o.fits && !o.installed && st !== "downloading" && <button className="btn sm accent" onClick={() => download(o)}><Icon name="down" size={14} />Download</button>}
                {st === "downloading" && <button className="btn sm" disabled><span className="spin sm" />Downloading</button>}
                {(o.fits || o.kaggle) && <button className="btn sm ghost" onClick={() => { chooseModel(tools[0], o); go(tools[0]); }}>Use<Icon name="chev" size={13} /></button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
