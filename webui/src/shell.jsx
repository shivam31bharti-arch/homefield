// Top navigation, toasts, and the modal host (settings + result viewer).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, Logo } from "./icons";
import { useStore } from "./store";
import { api, fmtSecs, shortGpu, timeAgo } from "./api";
import { fileName, groupOf, NAV, NEW_BADGE, providerName, TABS, TOOL } from "./tools";
import { JobMedia, Popover, SettingChips, usePop } from "./components";
import { CharacterSheet } from "./characters";
import { ShotPicker } from "./film";
import { canFix, FixSheet } from "./help";
import { GetChip, GetSheet } from "./get";
import { SITE } from "./site";

// ------------------------------------------------------------------ top nav
function NavGroup({ g, active }) {
  const [open, setOpen] = useState(false);
  if (!g.items) return <a href={`#/${g.route}`} className={`nav-link ${active ? "on" : ""}`}>{g.label}</a>;
  return (
    <div className="nav-group" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
         onFocus={() => setOpen(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
         onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <a href={`#/${g.route}`} className={`nav-link ${active ? "on" : ""}`} onClick={() => setOpen(false)}>
        {g.label}{g.items.some((t) => NEW_BADGE.has(t)) && <span className="new">New</span>}
      </a>
      {open && g.items.length > 1 && (
        <div className="mega">
          {g.items.map((t) => (
            <a key={t} href={`#/${t}`} className="mega-item" onClick={() => setOpen(false)}>
              <span className={`m-art t-${t}`}><Icon name={TOOL[t].icon} size={18} /></span>
              <span><b>{TOOL[t].name}{NEW_BADGE.has(t) && <span className="new">New</span>}</b><small>{TABS[t]?.length > 1 ? TABS[t].map((x) => x.label).join(" · ") : TOOL[t].desc}</small></span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function MachineChip() {
  const { state, startEngine, go, setModal } = useStore();
  const pop = usePop();
  const m = state.machine;
  const eng = state.engine;
  const cpu = m.runtime === "cpu";
  const kaggleOn = state.kaggle.configured;
  // No GPU: Kaggle is where most jobs run, so the chip shows whether it's connected.
  const dot = cpu ? (kaggleOn ? "ok" : "warn") : eng.running ? "ok" : eng.installed ? "warn" : "";
  const title = cpu ? (kaggleOn ? "Kaggle connected" : "Kaggle not connected") : eng.running ? "Engine running" : "Engine not running";
  const plan = state.plan || {};
  return (
    <>
      <button className="machine" onClick={pop.toggle} title={title}>
        <span className={`dot ${dot}`} />{cpu ? (kaggleOn ? "No GPU · Kaggle" : "No GPU · Kaggle not connected") : shortGpu(m.name)}
      </button>
      <Popover pop={pop} width={330} align="end" prefer="down">
        <div className="mc-head">
          <Icon name="cpu" size={20} />
          <div><b>{m.name}</b><small>{m.runtime.toUpperCase()} · {m.vram_gb} GB GPU · {m.ram_gb} GB RAM</small></div>
        </div>
        <div className="mc-row"><span>Engine</span><b className={eng.running ? "good" : ""}>{eng.running ? "Running" : eng.installed ? "Starts on your first job" : "Not installed"}</b></div>
        <div className="mc-row"><span>Kaggle</span><b className={state.kaggle.configured ? "good" : ""}>{state.kaggle.configured ? "Connected" : "Not connected"}</b></div>
        {(m.notes || []).map((n, i) => <p key={i} className="mc-note">{n}</p>)}
        {(plan.picks || []).length > 0 && <div className="mc-row"><span>Your plan</span><b>{plan.picks.filter((p) => p.model).length} models</b></div>}
        <div className="mc-actions">
          {!eng.running && eng.installed && <button className="btn sm" onClick={() => { startEngine(); pop.close(); }}><Icon name="bolt" size={14} />Start engine</button>}
          {!kaggleOn && <button className="btn sm" onClick={() => { setModal({ type: "settings" }); pop.close(); }}><Icon name="key" size={14} />Connect Kaggle</button>}
          <button className="btn sm ghost" onClick={() => { go("models"); pop.close(); }}><Icon name="layers" size={14} />Models</button>
        </div>
      </Popover>
    </>
  );
}

export function TopNav() {
  const { route, jobList, setModal } = useStore();
  const active = groupOf(route);
  const running = jobList.filter((j) => j.status === "running" || j.status === "queued").length;
  return (
    <header className="topnav">
      <a className="brand" href="#/explore"><Logo size={30} /><span>Homefield</span></a>
      <nav className="nav">{NAV.map((g) => <NavGroup key={g.id} g={g} active={active === g.id} />)}</nav>
      <div className="nav-right">
        {running > 0 && <a className="queue" href="#/assets" title="Jobs in progress"><span className="spin sm" />{running} running</a>}
        {SITE ? <GetChip /> : <MachineChip />}
        <a className={`navbtn ${route === "models" ? "on" : ""}`} href="#/models" title="Models"><Icon name="layers" size={17} /><span>Models</span></a>
        {!SITE && <button className="navbtn icon" onClick={() => setModal({ type: "settings" })} title="Settings"><Icon name="gear" size={17} /></button>}
        <a className="btn accent nav-cta" href="#/image">Create</a>
      </div>
    </header>
  );
}

// ------------------------------------------------------------------ toasts
export function Toasts() {
  const { toasts } = useStore();
  return <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.kind === "good" && <Icon name="check" size={15} />}{t.msg}</div>)}</div>;
}

// ------------------------------------------------------------------ settings
const KEYS = [
  ["HF_TOKEN", "Hugging Face token", "Free. Needed for gated models (LTX-2.5, FLUX.3 Klein). Create a “Read” token at huggingface.co/settings/tokens and accept the model licence on its page.", "password"],
  ["KAGGLE_API_TOKEN", "Kaggle API token", "Free GPU path. kaggle.com → Settings → API → Create New Token. Verify your phone on Kaggle first.", "password"],
  ["KAGGLE_USERNAME", "Kaggle username", "Your kaggle.com profile name.", "text"],
  ["FAL_KEY", "fal.ai key", "Optional paid models (minimum top-up $10). fal.ai/dashboard/keys", "password"],
  ["GEMINI_API_KEY", "Gemini API key", "Optional. The free tier covers voice; images and video need billing. aistudio.google.com/apikey", "password"],
  ["HOMEFIELD_COUNTRY", "Country (2 letters)", "Only used to hide models whose licence excludes your country (e.g. MiniMax H3 in US/EU/UK/KR).", "text"],
];

// "Connected as ana · 29.9 of 30 free GPU hours left this week (resets 26 Dec)" instead of the raw status JSON.
function KaggleSummary({ d }) {
  if (!d?.configured) return <span className="bad">Not connected yet. Add your Kaggle API token and username above, then Save.</span>;
  const m = /GPU\s+([\d.]+)h\s+([\d.]+)h\s+([\d.]+)h\s+(\S+)/.exec(d.quota || "");
  const resets = m && !isNaN(Date.parse(m[4])) ? ` (resets ${new Date(m[4]).toLocaleDateString(undefined, { day: "numeric", month: "short" })})` : "";
  return (
    <span className="good">
      Connected{d.username ? ` as ${d.username}` : ""}
      {m ? ` · ${(+m[2]).toFixed(1)} of ${+m[3]} free GPU hours left this week${resets}` : ""}
    </span>
  );
}

function Settings({ focus }) {
  const { state, saveSettings, toast, setModal } = useStore();
  const [vals, setVals] = useState({});
  const [kag, setKag] = useState(null);
  const [saving, setSaving] = useState(false);
  const k = state.keys || {};
  const save = async () => {
    const body = {};
    for (const [key] of KEYS) { const v = (vals[key] || "").trim(); if (vals[key] === null) body[key] = ""; else if (v) body[key] = key === "HOMEFIELD_COUNTRY" ? v.toUpperCase() : v; }
    if (!Object.keys(body).length) { setModal(null); return; }
    setSaving(true);
    try {
      await saveSettings(body);
      toast("Saved", "good");
      setModal(null);
    } catch (e) { toast(e.message, "bad"); }
    setSaving(false);
  };
  const check = async () => {
    setKag({ busy: true });
    try { setKag({ data: await api("/api/kaggle/status") }); } catch (e) { setKag({ error: e.message }); }
  };
  return (
    <div className="sheet settings" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head">
        <div><h2>Settings</h2><p>Keys are saved in the <code>.env</code> file on this computer and only sent to their own service.</p></div>
        <button className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
      </div>
      <div className="fields">
        {KEYS.map(([key, label, help, type]) => (
          <label key={key} className="field">
            <span className="f-label">{label}{k[key]?.set && vals[key] !== null && <span className="badge good">saved</span>}
              {k[key]?.set && <button type="button" className="link" aria-label={`${vals[key] === null ? "Keep" : "Remove"}: ${label}`} onClick={(e) => { e.preventDefault(); setVals((v) => ({ ...v, [key]: v[key] === null ? "" : null })); }}>{vals[key] === null ? "Keep it" : "Remove"}</button>}</span>
            <input type={type} aria-label={label} autoComplete="off" spellCheck={false} value={vals[key] || ""} autoFocus={focus === key}
                   placeholder={vals[key] === null ? "removed when you press Save" : k[key]?.set ? `saved (${k[key].preview || "•••"}) · type to replace` : "not set"}
                   onChange={(e) => setVals((v) => ({ ...v, [key]: e.target.value }))} />
            <small>{help}</small>
          </label>
        ))}
      </div>
      {kag && <div className="kag-out">{kag.busy ? "Checking…" : kag.error ? <span className="bad">{kag.error}</span>
        : <KaggleSummary d={kag.data} />}</div>}
      <div className="sheet-foot">
        <button className="btn ghost" onClick={check}><Icon name="cloud" size={15} />Check Kaggle</button>
        <button className="btn accent" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ viewer
function Viewer({ id, list }) {
  const { jobs, jobAction, setModal } = useStore();
  const [cur, setCur] = useState(id);
  const [out, setOut] = useState(0);
  const ids = useMemo(() => (list && list.length ? list : [id]).filter((x) => jobs.has(x)), [list, id, jobs]);
  const j = jobs.get(cur);
  const idx = ids.indexOf(cur);
  const go = useCallback((x) => { setCur(x); setOut(0); }, []);   // a new result starts at its first output
  useEffect(() => {
    const key = (e) => {
      if (e.key === "ArrowRight" && idx < ids.length - 1) go(ids[idx + 1]);
      if (e.key === "ArrowLeft" && idx > 0) go(ids[idx - 1]);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [idx, ids, go]);
  if (!j) return null;
  const o = (j.outputs || [])[out] || j.outputs?.[0];
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Result" onClick={(e) => e.stopPropagation()}>
      <div className="v-stage" onClick={() => setModal(null)}>
        <div className="v-media" onClick={(e) => e.stopPropagation()}>
          {!o ? <JobMedia j={j} /> : o.kind === "image" ? <img src={o.url} alt="" /> : o.kind === "video" ? <video src={o.url} controls autoPlay loop playsInline /> : <audio src={o.url} controls autoPlay />}
        </div>
        {idx > 0 && <button className="v-nav l" aria-label="Previous" onClick={(e) => { e.stopPropagation(); go(ids[idx - 1]); }}><Icon name="chevL" size={22} /></button>}
        {idx < ids.length - 1 && <button className="v-nav r" aria-label="Next" onClick={(e) => { e.stopPropagation(); go(ids[idx + 1]); }}><Icon name="chev" size={22} /></button>}
      </div>
      <aside className="v-side">
        <div className="v-top">
          <div><b>{j.model_name}</b><small>{TOOL[j.tool]?.name} · {timeAgo(j.created)}</small></div>
          <button className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
        </div>
        {j.params?.prompt && (
          <div className="v-block">
            <div className="v-label">Prompt<button className="link" onClick={() => jobAction(j, "copy")}><Icon name="copy" size={13} />Copy</button></div>
            <p>{j.params.prompt}</p>
          </div>
        )}
        {j.params?.say && <div className="v-block"><div className="v-label">{j.tool === "film" ? "Voice-over" : "Words"}</div><p>“{j.params.say}”</p></div>}
        {j.params?.lyrics && <div className="v-block"><div className="v-label">Lyrics</div><p className="pre">{j.params.lyrics}</p></div>}
        <div className="v-block"><div className="v-label">Settings</div><SettingChips j={j} />{j.params?.seed != null && <small className="dim">seed {j.params.seed}</small>}</div>
        {(j.outputs || []).length > 1 && (
          <div className="v-block"><div className="v-label">Results</div>
            <div className="v-outs">{j.outputs.map((x, i) => (
              <button key={i} className={i === out ? "on" : ""} onClick={() => setOut(i)}>
                {x.kind === "image" ? <img src={x.url} alt="" /> : <span>{i + 1}</span>}
              </button>))}</div>
          </div>
        )}
        <div className="v-actions">
          {o && <a className="btn accent" href={o.url} download={fileName(j, o, out)}><Icon name="down" size={15} />Download</a>}
          {canFix(j) && <button className="btn fixit" onClick={() => setModal({ type: "fix", id: j.id })}><Icon name="redo" size={15} />Not right? Fix it</button>}
          <button className="btn" onClick={() => jobAction(j, "retry")}><Icon name="redo" size={15} />Rerun</button>
          <button className="btn" onClick={() => jobAction(j, "reuse")}><Icon name="layers" size={15} />Reuse settings</button>
          {o?.kind === "image" && <>
            <button className="btn" onClick={() => jobAction(j, "animate")}><Icon name="film" size={15} />Animate</button>
            <button className="btn" onClick={() => jobAction(j, "upscale")}><Icon name="sparkle" size={15} />Upscale</button>
            <button className="btn" onClick={() => jobAction(j, "edit")}><Icon name="wand" size={15} />Edit</button>
            <button className="btn" onClick={() => jobAction(j, "cutout")}><Icon name="cut" size={15} />Remove background</button>
            <button className="btn" onClick={() => jobAction(j, "talk")}><Icon name="mouth" size={15} />Make it talk</button>
            <button className="btn" onClick={() => jobAction(j, "character")}><Icon name="user" size={15} />Save character</button>
            <button className="btn" onClick={() => jobAction(j, "film")}><Icon name="reel" size={15} />Add to film</button></>}
          {o?.kind === "video" && <>
            {j.tool !== "film" && <button className="btn" onClick={() => jobAction(j, "film")}><Icon name="reel" size={15} />Add to film</button>}
            <button className="btn" onClick={() => jobAction(j, "upscale")}><Icon name="sparkle" size={15} />Upscale</button>
            <button className="btn" onClick={() => jobAction(j, "smooth")}><Icon name="smooth" size={15} />Smoother</button>
            <button className="btn" onClick={() => jobAction(j, "restyle")}><Icon name="wand" size={15} />Restyle</button></>}
          <button className="btn danger-ghost" onClick={() => jobAction(j, "delete")}><Icon name="trash" size={15} />Delete</button>
        </div>
        {j.took && <small className="dim v-took">Made in {fmtSecs(j.took)} on {j.backend === "local" ? "this PC" : providerName(j.backend)}</small>}
      </aside>
    </div>
  );
}

// Homefield was only tested on a 12 GB card: people with a smaller one see that first, until they close it.
export function SmallCardAlert() {
  const { state, setModal } = useStore();
  const key = `hf-small-card-${state.machine.vram_gb}`;
  const [off, setOff] = useState(() => localStorage.getItem(key) === "1");
  if (!state.machine.alert || off) return null;
  return (
    <div className="alertbar" role="alert">
      <Icon name="info" size={16} /><span>{state.machine.alert}</span>
      <button className="btn sm" onClick={() => setModal({ type: "memory" })}>See what we measured</button>
      <button className="ibtn" aria-label="Close this alert" title="Close" onClick={() => { localStorage.setItem(key, "1"); setOff(true); }}><Icon name="x" size={14} /></button>
    </div>
  );
}

// One cell of the record: how much GPU memory a run really used, or why it failed.
function MemCell({ r }) {
  if (!r) return <td className="dim">not measured</td>;
  if (r.result !== "ok") return <td className="bad">{r.result}{r.off && <small>never asked for</small>}</td>;
  return <td title={`${r.took_s} seconds, computer memory in use up to ${r.ram_peak_gb} GB`}><Icon name="check" size={12} />{r.gpu_peak_gb < 0.1 ? "no GPU" : `${r.gpu_peak_gb.toFixed(1)} GB`}<small>{fmtSecs(r.took_s)}</small></td>;
}

function MemoryRecord() {
  const { cat, setModal } = useStore();
  const mem = cat.memory || { runs: [] };
  const jobs = [...new Map(mem.runs.map((r) => [r.job, r])).values()];
  const at = (job, gb) => mem.runs.find((r) => r.job === job && r.limit_gb === gb);
  return (
    <div className="sheet memory" role="dialog" aria-modal="true" aria-label="GPU memory record" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head">
        <div><h2>GPU memory record</h2>
          <p>Measured on one computer: {mem.card} with {mem.ram_gb} GB of RAM. For the 8 GB and 6 GB columns that same card was held to a smaller size. No real 8 GB or 6 GB card was tested, so a model can still fail there.</p></div>
        <button className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
      </div>
      <div className="mem-scroll"><table>
        <thead><tr><th>Model and job</th><th>12 GB card</th><th>held to 8 GB</th><th>held to 6 GB</th></tr></thead>
        <tbody>{jobs.map((r) => (
          <tr key={r.job}><td><b>{r.name}</b><small>{r.label}</small></td>{[12, 8, 6].map((gb) => <MemCell key={gb} r={at(r.job, gb)} />)}</tr>))}</tbody>
      </table></div>
      <p className="hint">Numbers are the most GPU memory the job used. Every run, and what other people report with links, is in <code>docs/GPU-MEMORY.md</code>.</p>
    </div>
  );
}

export function ModalHost() {
  const { modal, setModal } = useStore();
  useEffect(() => {
    if (!modal) return;
    const key = (e) => { if (e.key === "Escape") setModal(null); };
    addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [modal, setModal]);
  if (!modal) return null;
  return (
    <div className={`overlay ov-${modal.type}`} onClick={() => setModal(null)}>
      {SITE ? ["get", "settings"].includes(modal.type) && <GetSheet /> : modal.type === "settings" && <Settings focus={modal.focus} />}
      {modal.type === "memory" && <MemoryRecord />}
      {modal.type === "fix" && <FixSheet key={modal.id} id={modal.id} />}
      {modal.type === "shots" && <ShotPicker />}
      {modal.type === "character" && <CharacterSheet from={modal.from} pick={modal.pick} />}
      {modal.type === "viewer" && <Viewer id={modal.id} list={modal.list} />}
    </div>
  );
}
