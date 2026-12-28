// Shared building blocks: popovers, chips, model picker, upload slots, the Generate button, result tiles and cards.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { useStore } from "./store";
import { fmtSecs, timeAgo } from "./api";
import { ACCEPT, canStop, estimateCost, fileName, isPaid, money, personSlot, providerName, slotLabel, startsNow, TOOL, voiceLabel } from "./tools";
import { modelThumb } from "./showcase";
import { canFix } from "./help";
import { SITE } from "./site";

// ------------------------------------------------------------------ popover
export function usePop() {
  // the button that opened the popover comes from the click event and is kept in state, so no ref is needed
  const [anchor, setAnchor] = useState(null);
  const [open, setOpen] = useState(false);
  const toggle = useCallback((e) => { setAnchor(e.currentTarget); setOpen((o) => !o); }, []);
  const close = useCallback(() => setOpen(false), []);
  return { anchor, open, setOpen, toggle, close };
}

export function Popover({ pop, children, width = 280, align = "start", prefer = "auto", className = "" }) {
  const { open, anchor, close } = pop;
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const up = prefer === "up" || (prefer === "auto" && r.top > innerHeight * 0.55);
      let left = align === "end" ? r.right - width : align === "center" ? r.left + r.width / 2 - width / 2 : r.left;
      left = Math.max(10, Math.min(left, innerWidth - width - 10));
      setPos(up ? { left, bottom: innerHeight - r.top + 8, maxHeight: r.top - 20 }
                : { left, top: r.bottom + 8, maxHeight: innerHeight - r.bottom - 20 });
    };
    place();
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => { removeEventListener("resize", place); removeEventListener("scroll", place, true); };
  }, [open, anchor, prefer, align, width]);
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (!box.current?.contains(e.target) && !anchor?.contains(e.target)) close(); };
    const key = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open, anchor, close]);
  if (!open) return null;
  return createPortal(
    <div ref={box} className={`pop ${className}`} style={{ position: "fixed", width, ...(pos || { left: -9999, top: 0 }) }}>{children}</div>,
    document.body,
  );
}

// A chip that opens a list of choices.
export function ChoiceChip({ icon, label, value, options, onPick, title, prefer = "up", width = 220, lit }) {
  const pop = usePop();
  const cur = options.find((o) => String(o.value) === String(value));
  return (
    <>
      <button className={`pchip ${pop.open ? "on" : ""} ${lit ? "lit" : ""}`} onClick={pop.toggle} title={title || label} aria-haspopup="listbox" aria-expanded={pop.open}>
        {icon && <Icon name={icon} size={15} />}<span>{cur?.short || cur?.label || label}</span>
      </button>
      <Popover pop={pop} width={width} prefer={prefer}>
        {label && <div className="pop-title">{label}</div>}
        {options.map((o) => (
          <button key={o.value} className={`pop-item ${String(o.value) === String(value) ? "sel" : ""}`} disabled={o.disabled}
                  onClick={() => { onPick(o.value); pop.close(); }}>
            {o.icon && <Icon name={o.icon} size={16} />}
            <span className="pi-body"><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</span>
            {String(o.value) === String(value) && <Icon name="check" size={16} className="pi-check" />}
          </button>
        ))}
      </Popover>
    </>
  );
}

export function Seg({ value, options, onPick, small }) {
  return (
    <div className={`seg ${small ? "small" : ""}`}>
      {options.map((o) => (
        <button key={o.value} className={String(o.value) === String(value) ? "on" : ""} disabled={o.disabled} title={o.title}
                onClick={() => onPick(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ model badges + picker
export function ModelBadges({ o, backend, compact }) {
  const out = [];
  const beta = o.beta && <span key="b" className="badge warn" title="Not yet tested with a real key">beta</span>;
  if (o.backend !== "local") {
    out.push(<span key="p" className="badge paid">{providerName(o.backend)} · {o.price}</span>, beta);
  } else {
    if (backend === "kaggle") out.push(<span key="k" className="badge kaggle">Kaggle · free</span>);
    if (backend === "kaggle" && o.kaggle_beta) out.push(<span key="kb" className="badge warn" title="Expected to work on Kaggle, not measured yet">beta</span>);
    const ok = o.tested && Object.values(o.tested).find((t) => t.ok);
    if (ok) out.push(<span key="t" className="badge good"><Icon name="check" size={11} />tested{ok.secs ? ` · ${fmtSecs(ok.secs)}` : ""}</span>);
    else if (o.installed) out.push(<span key="i" className="badge good">installed</span>);
    else if (backend !== "kaggle" && !o.fits && !o.kaggle) out.push(<span key="d" className="badge bad" title={o.why_not || ""}>needs a GPU</span>);
    else if (backend !== "kaggle") out.push(<span key="d" className="badge">{o.needs.disk} GB download</span>);
    if (!compact) out.push(<span key="l" className="badge">{o.license}</span>);
    if (o.audio) out.push(<span key="a" className="badge"><Icon name="volume" size={11} />sound</span>);
  }
  if (o.recommended && !compact) out.push(<span key="r" className="badge acc">{SITE ? "our pick" : "picked for you"}</span>);
  return <>{out}</>;
}

export function ModelArt({ tool, size = 40 }) {
  return <span className={`m-art t-${tool}`} style={{ width: size, height: size }}><Icon name={TOOL[tool]?.icon} size={size * 0.48} /></span>;
}

// One small label that says whether a model can be used right now, and what is missing if not.
export function StateBadge({ st, o }) {
  const gb = o.download_gb ?? o.needs?.disk;
  if (SITE && st === "ready") return <span className="badge"><Icon name="down" size={11} />{o.needs.disk} GB</span>;      // a visitor has nothing downloaded
  if (st === "ready") return <span className="badge good"><Icon name="check" size={11} />Ready</span>;
  if (st === "download") return <span className="badge"><Icon name="down" size={11} />{gb} GB</span>;
  if (st === "nodisk") return <span className="badge bad" title={`The download is ${gb} GB and this disk doesn't have that much free space.`}>needs {Math.ceil(gb + 2)} GB of free disk</span>;
  if (st === "kaggle") return <span className="badge kaggle"><Icon name="cloud" size={11} />Kaggle · free</span>;
  if (st === "locked") return <span className="badge bad" title={o.why_not || ""}><Icon name="lock" size={11} />{o.why_not || "too big"}</span>;
  return <span className="badge paid">{o.price}</span>;
}

// "Best quality" and "Fastest" among the free models that can really be used here.
function tagsOf(list) {
  const own = list.filter((x) => x.o.backend === "local" && !x.o.not_default && ["ready", "download", "kaggle"].includes(x.st));
  if (own.length < 2) return {};
  const best = own.reduce((a, b) => (b.o.quality > a.o.quality ? b : a));
  const fast = own.reduce((a, b) => (b.o.speed > a.o.speed ? b : a));
  return { [fast.o.id]: "Fastest", [best.o.id]: "Best quality" };
}

function ModelRow({ x, tool, on, tag, params, onPick }) {
  const { howLong } = useStore();
  const { o, mode, st } = x;
  const off = st === "locked" || st === "nodisk";
  const secs = st === "ready" ? howLong(o, mode, params) : null;
  return (
    <button type="button" className={`mrow ${on ? "on" : ""} ${off ? "off" : ""}`} disabled={off} aria-pressed={on} title={o.blurb} onClick={() => onPick(o)}>
      <img src={modelThumb(o.id, tool)} alt="" loading="lazy" />
      <span className="mrow-body">
        <span className="mrow-name"><b>{o.name}</b></span>
        <span className="mrow-meta"><StateBadge st={st} o={o} />
          {tag && <span className="badge tag-best">{tag}</span>}
          {secs != null && <span className="badge">about {fmtSecs(secs)}</span>}
          {o.audio && <span className="badge"><Icon name="volume" size={11} />sound</span>}</span>
      </span>
      {on && <Icon name="check" size={16} className="pi-check" />}
    </button>
  );
}

// Every model for the open tab, in the page itself. Models that can't run on this computer are listed last, switched
// off, with the reason: nobody downloads 60 GB for something that will never start.
export function ModelList({ tool, limit = 4 }) {
  const { tabModels, resolve, chooseModel } = useStore();
  const [more, setMore] = useState(false);
  const { s, o, tab } = resolve(tool);
  const all = tabModels(tool, tab);
  const tags = tagsOf(all);
  const paid = all.filter((x) => isPaid(x.o.backend));
  const locked = all.filter((x) => x.st === "locked" || x.st === "nodisk");
  const open = all.filter((x) => !paid.includes(x) && !locked.includes(x));
  let first = open.slice(0, limit);
  const cur = all.find((x) => x.o.id === o.id);
  if (cur && !first.includes(cur)) first = [...first.slice(0, limit - 1), cur];
  const rest = open.filter((x) => !first.includes(x));
  const row = (x) => <ModelRow key={x.o.id} x={x} tool={tool} on={x.o.id === o.id} tag={tags[x.o.id]} params={s.params} onPick={(m) => chooseModel(tool, m, tab.id)} />;
  const hidden = rest.length + paid.filter((x) => !first.includes(x)).length + locked.filter((x) => !first.includes(x)).length;
  return (
    <div className="fgroup">
      <div className="flabel"><span>Model</span><span className="dim">{open.length === 1 ? (SITE ? "1 model" : "1 runs here") : `${open.length} to choose from`}</span></div>
      <div className="mlist">
        {first.map(row)}
        {more && rest.map(row)}
        {more && paid.some((x) => !first.includes(x)) && <><div className="pick-group">Paid, with your own key</div>{paid.filter((x) => !first.includes(x)).map(row)}</>}
        {more && locked.some((x) => !first.includes(x)) && <><div className="pick-group">{SITE ? "For bigger graphics cards" : "Can't run on this computer"}</div>{locked.filter((x) => !first.includes(x)).map(row)}</>}
      </div>
      {hidden > 0 && <button type="button" className="mlist-more" onClick={() => setMore((v) => !v)}>{more ? "Show fewer" : `Show ${hidden} more`}<Icon name="chevD" size={14} className={more ? "up" : ""} /></button>}
    </div>
  );
}

// The same list as a row of cards, above the picture prompt bar.
export function ModelRail({ tool }) {
  const { tabModels, resolve, chooseModel } = useStore();
  const { s, o, tab } = resolve(tool);
  const all = tabModels(tool, tab);
  const tags = tagsOf(all);
  return (
    <div className="mrail" role="group" aria-label="Models">
      {all.map((x) => <ModelRow key={x.o.id} x={x} tool={tool} on={x.o.id === o.id} tag={tags[x.o.id]} params={s.params} onPick={(m) => chooseModel(tool, m, tab.id)} />)}
    </div>
  );
}

// The big "how do I start" tabs: text to video, image to video, first + last frame…
export function ModeTabs({ tool, wide }) {
  const { tabModels, resolve, chooseTab, tabsOf } = useStore();
  const { tab } = resolve(tool);
  const tabs = tabsOf(tool);
  if (tabs.length < 2) return null;
  return (
    <div className={`mtabs n${tabs.length} ${wide ? "row" : ""}`} role="tablist" aria-label="How to start">
      {tabs.map((t) => {
        const list = tabModels(tool, t);
        const runs = list.some((x) => !["locked", "nodisk", "paidkey"].includes(x.st));
        const why = runs ? t.hint : list.find((x) => x.st === "locked")?.o.why_not || "needs free disk space";
        return (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab.id} disabled={!runs && t.id !== tab.id} className={t.id === tab.id ? "on" : ""}
                  title={runs ? t.hint : why} onClick={() => chooseTab(tool, t.id)}>
            <Icon name={runs ? t.icon : "lock"} size={16} /><b>{t.label}</b><small>{why}</small>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ upload slots
function Media({ p, className = "" }) {
  if (!p) return null;
  if (p.kind === "image") return <img className={className} src={p.url} alt="" />;
  if (p.kind === "video") return <video className={className} src={p.url} muted loop autoPlay playsInline />;
  return <div className={`audio-thumb ${className}`}><Icon name="wave" size={22} /><audio src={p.url} controls /></div>;
}

export function Slot({ tool, k, modeId, variant = "card" }) {
  const { chars, resolve, upload, fillSlot, clearSlot } = useStore();
  const [drag, setDrag] = useState(false);
  const input = useRef(null);
  const { s } = resolve(tool);
  const label = slotLabel(k, modeId);
  const prev = s.previews?.[k];
  const has = !!s.files?.[k];
  const onFile = (f) => f && upload(tool, k, f);
  return (
    <div className={`slot ${variant} ${drag ? "drag" : ""} ${has ? "has" : ""}`} title={label}
         onClick={() => !has && input.current?.click()}
         onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
         onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}>
      {has ? (
        <>
          {prev ? <Media p={prev} /> : <div className="slot-file"><Icon name="check" size={18} />File added</div>}
          <button className="slot-x" title="Remove" onClick={(e) => { e.stopPropagation(); clearSlot(tool, k); }}><Icon name="x" size={13} /></button>
          {variant === "card" && <span className="slot-label">{label}</span>}
        </>
      ) : (
        <div className="slot-empty">
          <span className="slot-plus"><Icon name={k.startsWith("audio") ? "mic" : k === "video" ? "film" : "upload"} size={variant === "thumb" ? 16 : 20} /></span>
          {variant === "card" && <><b>{label}</b><small>Click or drop a file</small></>}
        </div>
      )}
      {!has && variant === "card" && chars.length > 0 && personSlot(tool, k, modeId) && (
        <div className="slot-cast"><span>Saved</span>{chars.slice(0, 5).map((c) => (
          <button key={c.id} type="button" title={`Use ${c.name}`} aria-label={`Use ${c.name}`}
                  onClick={(e) => { e.stopPropagation(); fillSlot(tool, k, `char:${c.id}`, { url: c.url, kind: "image", name: c.name }); }}><img src={c.url} alt="" /></button>))}</div>
      )}
      <input ref={input} type="file" accept={ACCEPT[k]} hidden onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />
    </div>
  );
}

// ------------------------------------------------------------------ generate button
// What the big button should do right now: download the model, connect a key, or generate.
export function readiness(state, { s, o, st }, castModel) {
  if (st === "nocast") return !castModel ? "unavailable" : (state.downloads || {})[castModel.id]?.status === "running" ? "downloading" : "download";
  if (s.backend === "kaggle") return state.kaggle.configured ? "ready" : "key";
  if (st === "locked") return "unavailable";       // never offer the download of a model that can't run here
  if (st === "nodisk" || st === "paidkey") return st === "nodisk" ? "nodisk" : "key";
  if (st === "download") return (state.downloads || {})[o.id]?.status === "running" ? "downloading" : "download";
  return "ready";
}

// `tab`: for that tab of the page. `job`: settings for this one job only. `onDone` gets the jobs that were started.
export function GenerateButton({ tool, tab, variant = "block", label = "Generate", job, onDone }) {
  const { state, resolve, generate, download, howLong, setModal, castModel } = useStore();
  const [busy, setBusy] = useState(false);
  const r = resolve(tool, tab);
  const { s, mode, who, typed } = r;
  const o = r.st === "nocast" && castModel ? castModel : r.o;      // the model that is still missing
  const cls = `gen ${variant}`;
  const ready = readiness(state, r, castModel);
  if (ready === "unavailable" || ready === "nodisk") {
    return (
      <button className={`${cls} off`} disabled title={o.why_not || "Not enough free disk space"}>
        <span className="gen-main"><Icon name={ready === "nodisk" ? "folder" : "cpu"} size={16} />{ready === "nodisk" ? "Disk is full" : "Can't run here"}</span>
        <span className="gen-sub">{ready === "nodisk" ? `needs ${Math.ceil(o.download_gb + 2)} GB free` : "pick another model"}</span>
      </button>
    );
  }
  if (ready === "download" || ready === "downloading") {
    const d = (state.downloads || {})[o.id];
    if (ready === "downloading") {
      const last = (d.log || []).slice(-1)[0] || "Starting…";
      return (
        <button className={`${cls} busy`} disabled>
          <span className="gen-main"><span className="spin" />Downloading</span>
          <span className="gen-sub" title={last}>{last.slice(0, 46)}</span>
        </button>
      );
    }
    return (
      <button className={`${cls} dl`} onClick={() => download(o)} title={d?.status === "failed" ? d.error : `Download ${o.name}`}>
        <span className="gen-main"><Icon name="down" size={17} />{d?.status === "failed" ? "Retry download" : "Download"}</span>
        <span className="gen-sub">{o.download_gb ?? o.needs.disk} GB · one time</span>
      </button>
    );
  }
  if (ready === "key") {
    const [name, focus] = s.backend === "kaggle" ? ["Kaggle token", "KAGGLE_API_TOKEN"]
      : o.backend === "fal" ? ["fal.ai key", "FAL_KEY"] : ["Gemini key", "GEMINI_API_KEY"];
    return (
      <button className={`${cls} key`} onClick={() => setModal({ type: "settings", focus })}>
        <span className="gen-main"><Icon name="key" size={16} />Connect</span>
        <span className="gen-sub">add your {name}</span>
      </button>
    );
  }
  const est = estimateCost(o, s.params, s.params.count);
  const secs = s.backend === "local" && !who && !typed ? howLong(o, mode, { ...s.params, ...job }) : null;
  const n = Number(job?.count || s.params.count || 1);
  const cost = isPaid(o.backend) ? (est != null ? `≈ ${money(est)} · beta` : `${o.price} · beta`)
    : s.backend === "kaggle" ? "Free · Kaggle GPU" : secs ? `Free · about ${fmtSecs(secs * n)}${SITE && variant !== "bar" ? " on 12 GB" : ""}` : SITE ? "Free · your PC" : "Free · this PC";
  return (
    <button className={cls} disabled={busy} onClick={async () => {
      setBusy(true);
      const jobs = await generate(tool, { tab, with: job });
      setTimeout(() => setBusy(false), 700);
      if (jobs) onDone?.(jobs);
    }}>
      <span className="gen-main">{label}<Icon name="sparkle" size={16} /></span>
      <span className="gen-sub">{cost}</span>
    </button>
  );
}

// `brief`: only what stops you from starting, not how fast it will be.
export function DownloadNote({ tool, tab, brief }) {
  const { state, resolve, castModel } = useStore();
  const { s, o, mode, st, who } = resolve(tool, tab);
  const d = (state.downloads || {})[o.id];
  if (st === "nocast") return (
    <div className="notes"><div className="note"><Icon name="user" size={14} />{castModel ? `A saved character needs ${castModel.name}, the model that edits photos. It is a one-time download of ${castModel.download_gb ?? castModel.needs.disk} GB.`
      : "Saved characters need a model that edits photos, and none of them fits this computer."}</div></div>);
  if (who && tool === "image") return null;       // the notes are about a model that isn't used now
  const notes = [];
  const slow = o.backend === "local" && s.backend === "local" && !brief;
  if (slow && o.tight?.length) notes.push(<div key="t" className="note warn"><Icon name="info" size={14} />{o.tight.join(" · ")}</div>);
  if (slow && o.fits && o.memory_note) notes.push(<div key="m" className={`note ${o.memory_note.ok ? "" : "warn"}`} title={o.memory_note.text}><Icon name="cpu" size={14} />{o.memory_note.ok ? o.memory_note.short : o.memory_note.text}</div>);
  if (mode.clip_secs && s.backend === "local") notes.push(<div key="c" className="note"><Icon name="clock" size={14} />It copies about the first {mode.clip_secs} seconds of your clip.{mode.took && ` ${mode.took}`}</div>);
  if (d?.status === "failed" && !o.installed) notes.push(<div key="f" className="note bad"><Icon name="info" size={14} />{d.error || "Download failed"}</div>);
  if (o.gated && !o.installed && s.backend === "local")
    notes.push(<div key="g" className="note"><Icon name="key" size={14} />Needs a free Hugging Face token (Settings) and the licence accepted on huggingface.co/{o.gated}.</div>);
  return notes.length ? <div className="notes">{notes}</div> : null;
}

// ------------------------------------------------------------------ results
// "Plain advice. Details: <engine text>": show the advice, without raw links or exception names
export function friendlyError(raw) {
  const [advice, details = ""] = (raw || "Something went wrong.").split(" Details: ");
  if (/^Kaggle push failed: 4\d\d/.test(advice)) return ["Kaggle didn't accept the job. Check your Kaggle token in Settings, then rerun.", advice];
  if (/^Kaggle setup failed/.test(advice)) return ["The Kaggle worker didn't start. Rerun it; Kaggle gives a fresh machine each time.", advice];
  if (/reports 0 installed options|not in list/.test(advice)) return ["A model file is missing. Ask your AI helper to fix Homefield (in OpenCode, type /fix), then rerun.", advice];
  if (/^\s*[{[]/.test(advice)) return ["The engine refused this job. Rerun it, or ask your AI helper to fix Homefield (in OpenCode, type /fix).", advice];
  const clean = advice.replace(/\s*(for url:)?\s*https?:\/\/\S+/g, "").replace(/\b\w*(Error|Exception): /g, "").trim();
  return [clean.slice(0, 220), details || (clean === advice ? "" : advice)];
}

export const aspectCss = (a) => (a && /^\d+:\d+$/.test(a) ? a.replace(":", " / ") : "1 / 1");
const isActive = (j) => j.status === "queued" || j.status === "running";

function Queued({ j }) {
  const { jobList } = useStore();
  return startsNow(j, jobList) ? "Starting…" : "Waiting for the job before it…";
}

export function JobMedia({ j, interactive = true, fit = "cover" }) {
  const out = j.outputs?.[0];
  if (j.status === "done" && out) {
    if (out.kind === "image") return <img src={out.url} alt={j.params?.prompt || ""} loading="lazy" style={{ objectFit: fit }} />;
    if (out.kind === "video")
      return <video src={out.url} muted loop playsInline preload="metadata" style={{ objectFit: fit }}
                    onMouseEnter={interactive ? (e) => e.currentTarget.play().catch(() => {}) : undefined}
                    onMouseLeave={interactive ? (e) => e.currentTarget.pause() : undefined} />;
    return <AudioArt j={j} />;
  }
  if (j.status === "failed") {
    const [advice, details] = friendlyError(j.error);   // the details stay in the tooltip and job.json
    return <div className="state failed" title={details}><Icon name="info" size={18} /><span><b>Didn't work</b><small>{advice}</small></span></div>;
  }
  if (j.status === "cancelled") return <div className="state"><b>{j.message === "Stopped" ? "Stopped" : "Cancelled"}</b></div>;
  const pct = Math.round((j.progress || 0) * 100);
  return (
    <div className="state working">
      <div className="shimmer" />
      <div className="ring" style={{ "--p": `${Math.max(2, pct)}%` }}><span>{pct}%</span></div>
      <small>{j.status === "queued" ? <Queued j={j} /> : oneNumber(j.message) || "Working…"}</small>
    </div>
  );
}

// The ring shows how far the whole job is. The message also counts its own step: leave that number out, two different ones confuse.
const oneNumber = (text) => (text || "").replace(/… \d+%(?: · )?/, "… ").trim();

// The clip's own waveform: peaks decoded once in the browser (cached per file), drawn as bars that fill with
// the accent colour as it plays. Click the waveform to jump; only one clip plays at a time.
const WAVE_BARS = 64;
const peakCache = new Map();
function wavePeaks(url) {
  if (!peakCache.has(url)) {
    peakCache.set(url, (async () => {
      const buf = await (await fetch(url)).arrayBuffer();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      try {
        const data = (await ctx.decodeAudioData(buf)).getChannelData(0);
        const step = Math.max(1, Math.floor(data.length / WAVE_BARS));
        const peaks = Array.from({ length: WAVE_BARS }, (_, i) => {
          let sum = 0;
          for (let k = i * step; k < Math.min(data.length, (i + 1) * step); k++) sum += data[k] * data[k];
          return Math.sqrt(sum / step);
        });
        const max = Math.max(...peaks) || 1;
        return peaks.map((p) => p / max);
      } finally { ctx.close?.(); }
    })().catch(() => null));
  }
  return peakCache.get(url);
}
const mmss = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

function AudioArt({ j }) {
  const out = j.outputs[0];
  const ref = useRef(null);
  const [peaks, setPeaks] = useState(null);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    let live = true;
    wavePeaks(out.url).then((p) => live && setPeaks(p));
    return () => { live = false; };
  }, [out.url]);
  useEffect(() => {   // smooth fill while playing; and stop when another clip starts
    if (!playing) return undefined;
    let raf = 0;
    const tick = () => { setPos(ref.current?.currentTime || 0); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const other = (e) => { if (e.detail !== ref.current) ref.current?.pause(); };
    window.addEventListener("hf-audio-play", other);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("hf-audio-play", other); };
  }, [playing]);
  const toggle = (e) => {
    e.stopPropagation();
    const a = ref.current;
    if (!a) return;
    if (a.paused) { window.dispatchEvent(new CustomEvent("hf-audio-play", { detail: a })); a.play().catch(() => {}); } else a.pause();
  };
  const seek = (e) => {
    e.stopPropagation();
    const a = ref.current;
    if (!a || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.min(dur, Math.max(0, ((e.clientX - r.left) / r.width) * dur));
    setPos(a.currentTime);
  };
  const bars = peaks || Array.from({ length: WAVE_BARS }, () => 0.12);
  const done = dur ? pos / dur : 0;
  return (
    <div className={`audio-art t-${j.tool}`} onClick={(e) => e.stopPropagation()}>
      <div className="wave" onClick={seek} role="presentation">
        {bars.map((h, i) => <i key={i} className={(i + 0.5) / bars.length <= done ? "on" : ""} style={{ height: `${Math.max(8, Math.round(h * 100))}%` }} />)}
      </div>
      <div className="aplayer">
        <button type="button" className="aplay" onClick={toggle} aria-label={playing ? "Pause" : "Play"}><Icon name={playing ? "pause" : "play"} size={16} /></button>
        <div className="ameta"><b>{voiceLabel(j.params?.voice) || j.model_name}</b><small>{mmss(pos)} / {mmss(dur)}</small></div>
      </div>
      <audio ref={ref} src={out.url} preload="metadata"
             onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
             onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setPos(0); }} />
    </div>
  );
}

function QuickActions({ j }) {
  const { jobAction, setModal } = useStore();
  const out = j.outputs?.[0];
  if (j.status !== "done" || !out) return null;
  const acts = out.kind === "image" ? [["animate", "Animate", "film"], ["edit", "Edit", "wand"], ["upscale", "Upscale", "sparkle"], ["cutout", "Cut out", "cut"]]
    : out.kind === "video" ? [...(j.tool === "film" ? [] : [["film", "Add to film", "reel"]]), ["upscale", "Upscale", "sparkle"], ["smooth", "Smoother", "smooth"], ["restyle", "Restyle", "wand"]] : [["lipsync", "Lip-sync", "mouth"]];
  return (
    <>
      {canFix(j) && <button className="qa fixit" onClick={(e) => { e.stopPropagation(); setModal({ type: "fix", id: j.id }); }}><Icon name="redo" size={13} />Not right? Fix it</button>}
      {acts.map(([a, l, ic]) => (
        <button key={a} className="qa" onClick={(e) => { e.stopPropagation(); jobAction(j, a); }}><Icon name={ic} size={13} />{l}</button>
      ))}
    </>
  );
}

// Masonry tile: media first, actions on hover.
export function ResultTile({ j, list }) {
  const { setModal, jobAction } = useStore();
  const out = j.outputs?.[0];
  const done = j.status === "done" && out;
  const ratio = out?.kind === "audio" ? "16 / 10" : j.status === "done" ? undefined : aspectCss(j.params?.aspect || (["video", "motion", "lipsync", "film"].includes(j.tool) ? "16:9" : "1:1"));
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  return (
    <div className={`tile ${done ? "done" : j.status} ${out?.kind === "audio" ? "audio" : ""}`} style={{ aspectRatio: ratio }}
         onClick={() => done && !j.sample && out.kind !== "audio" && setModal({ type: "viewer", id: j.id, list })}>
      <JobMedia j={j} />
      {/* keyboard access: Enter bubbles up to the tile's own click */}
      {done && !j.sample && out.kind !== "audio" && <button className="tile-open" aria-label={`Open ${j.params?.prompt?.slice(0, 60) || j.model_name}`} />}
      {j.sample ? <span className="tile-kind sample">Sample</span>
        : out?.kind === "video" && done && <span className="tile-kind"><Icon name="play" size={11} /></span>}
      {(j.outputs || []).length > 1 && <span className="tile-count">{j.outputs.length}</span>}
      <div className="tile-over">
        <div className="tile-top">
          {done && <a className="ibtn" href={out.url} download={fileName(j, out)} onClick={(e) => e.stopPropagation()} title="Download"><Icon name="down" size={15} /></a>}
          {j.params?.prompt && <button className="ibtn" title="Copy prompt" onClick={stop(() => jobAction(j, "copy"))}><Icon name="copy" size={15} /></button>}
          {!j.sample && !isActive(j) && <button className="ibtn" title="Rerun" onClick={stop(() => jobAction(j, "retry"))}><Icon name="redo" size={15} /></button>}
          {canStop(j) && <button className="ibtn" title={j.status === "queued" ? "Cancel" : "Stop"} onClick={stop(() => jobAction(j, "cancel"))}><Icon name="x" size={15} /></button>}
          {!j.sample && !isActive(j) && <button className="ibtn" title="Delete" onClick={stop(() => jobAction(j, "delete"))}><Icon name="trash" size={15} /></button>}
        </div>
        <div className="tile-bottom">
          {j.params?.prompt && <p>{j.params.prompt}</p>}
          {!j.sample && <div className="qas"><QuickActions j={j} /></div>}
        </div>
      </div>
    </div>
  );
}

const voiceName = (v) => (v === "voxcpm2" ? "VoxCPM2 voice" : voiceLabel(v || "af_heart"));

export function SettingChips({ j }) {
  const { chars } = useStore();
  const p = j.params || {}, who = p.character && chars.find((c) => c.id === p.character);
  const visual = !["voice", "music", "upscale"].includes(j.tool);   // aspect and quality mean nothing for audio or an upscale; a copied move has the shape of its model or clip
  const items = [visual && j.tool !== "motion" && p.aspect, visual && p.quality && p.quality[0].toUpperCase() + p.quality.slice(1), p.duration && (p.duration >= 60 ? `${p.duration / 60} min` : `${p.duration}s`),
                 voiceLabel(p.voice), p.say && voiceName(p.say_voice), who && `with ${who.name}`, p.multiplier && `${p.multiplier}× frames`, !j.sample && (j.backend === "local" ? (SITE ? "Home PC" : "This PC") : j.backend === "kaggle" ? "Kaggle" : providerName(j.backend)),
                 j.took && fmtSecs(j.took)].filter(Boolean);
  return <div className="schips">{items.map((x, i) => <span key={i}>{x}</span>)}</div>;
}

// Feed card for the video / audio / upscale pages: player + side panel.
export function FeedCard({ j, list }) {
  const { setModal, jobAction, refs } = useStore();
  const out = j.outputs?.[0];
  const done = j.status === "done" && out;
  const ref = refs[j.id] || {};
  const thumbs = Object.values(ref).filter((p) => p.kind === "image" || p.kind === "video");
  const isAudio = out?.kind === "audio" || (!out && ["voice", "music"].includes(j.tool));
  const failed = j.status === "failed";
  const ratio = isAudio || failed || (done && ["upscale", "motion"].includes(j.tool)) ? undefined   // these have the shape of their file
     : aspectCss(j.params?.aspect || "16:9");
  return (
    <article className={`fcard ${failed ? "failed" : ""} ${isAudio ? "audio" : ""}`}>
      <div className={`fmedia ${isAudio ? "audio" : ""}`} style={{ aspectRatio: ratio }}
           onClick={() => done && !j.sample && out.kind !== "audio" && setModal({ type: "viewer", id: j.id, list })}>
        {done && out.kind === "video" ? <video src={out.url} controls loop playsInline preload="metadata" onClick={(e) => e.stopPropagation()} />
          : <JobMedia j={j} fit="contain" />}
      </div>
      <aside className="fside">
        <div className="fhead"><span className="fmodel">{j.model_name}</span>{j.sample ? <span className="badge acc">Sample</span> : <span className="fwhen">{timeAgo(j.created)}</span>}</div>
        {j.params?.say ? <p className="fprompt">“{j.params.say}”</p>
          : j.params?.prompt ? <p className="fprompt">{j.params.prompt}</p> : <p className="fprompt dim">{j.tool === "film" ? `${Object.keys(j.files || {}).filter((k) => k !== "music").length} shots` : "No prompt"}</p>}
        {thumbs.length > 0 && <div className="frefs">{thumbs.map((p, i) => <Media key={i} p={p} />)}</div>}
        <SettingChips j={j} />
        <div className="factions">
          {done && <a className="btn sm" href={out.url} download={fileName(j, out)}><Icon name="down" size={14} />Save</a>}
          {!j.sample && !isActive(j) && <button className="btn sm" onClick={() => jobAction(j, "retry")}><Icon name="redo" size={14} />Rerun</button>}
          {!j.sample && <button className="btn sm ghost" onClick={() => jobAction(j, "reuse")} title="Load these settings into the panel"><Icon name="layers" size={14} />Reuse</button>}
          {j.params?.prompt && <button className="ibtn" title="Copy prompt" onClick={() => jobAction(j, "copy")}><Icon name="copy" size={15} /></button>}
          {canStop(j) && <button className="btn sm ghost" onClick={() => jobAction(j, "cancel")}>{j.status === "queued" ? "Cancel" : "Stop"}</button>}
          {!j.sample && !isActive(j) && <button className="ibtn danger" title="Delete" onClick={() => jobAction(j, "delete")}><Icon name="trash" size={15} /></button>}
        </div>
        {done && !j.sample && <div className="qas"><QuickActions j={j} /></div>}
      </aside>
    </article>
  );
}

// wall = even square grid (Explore); otherwise a masonry that keeps each result's own shape.
export function Masonry({ jobs, cols, wall }) {
  const ids = jobs.filter((j) => j.status === "done").map((j) => j.id);
  return (
    <div className={wall ? "wall" : "masonry"} style={{ "--cols": cols }}>
      {jobs.map((j) => <ResultTile key={j.id} j={j} list={ids} />)}
    </div>
  );
}

export function Consent({ tool }) {
  const { resolve, patchSel } = useStore();
  const { s } = resolve(tool);
  return (
    <label className="consent">
      <input type="checkbox" checked={!!s.consent} onChange={(e) => patchSel(tool, (x) => { x.consent = e.target.checked; })} />
      <span className="box"><Icon name="check" size={13} /></span>
      <span>The people in these photos and videos agreed to this (or it's me). I'll label the result as AI-generated.</span>
    </label>
  );
}
