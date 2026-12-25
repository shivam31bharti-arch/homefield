// Everything you made on this computer, as one wall, and the viewer that opens a result.
import { useEffect, useEffectEvent, useState } from "react";
import { useStore } from "../../src/store";
import { CLIPS, EXAMPLES, pic } from "./clips";
import { JobMenu } from "./create";
import { canFix, factsOf, friendly, kindOf, NAME, nextSteps, TOOL_ORDER, titleOf, wait, where, working } from "./logic";
import { canStop, fileName, startsNow } from "../../src/tools";
import { SITE } from "./site";
import { Clock, Dialog, Icon, LazyClip, Pick, player, usePlayer, Wave } from "./ui";

const day = (t) => {
  const d = new Date(t * 1000), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};
const shapeOf = (j) => { const k = kindOf(j); if (k === "audio") return 1.6; const [w, h] = (j.params?.aspect || (k === "video" ? "16:9" : "1:1")).split(":").map(Number); return w / h || 1; };

// ------------------------------------------------------------------ one tile
function Tile({ j, ids }) {
  const { setModal, jobAction, jobList } = useStore();
  const p = usePlayer();
  const [real, setReal] = useState(0);            // its real shape, known once it is loaded
  const out = j.outputs?.[0], kind = kindOf(j), done = j.status === "done" && out, on = done && p.owner === out.url && p.on;
  const r = Math.min(2.4, Math.max(0.5, real || shapeOf(j)));
  const load = (e) => { const el = e.target, a = (el.videoWidth || el.naturalWidth) / (el.videoHeight || el.naturalHeight); if (a && kind !== "audio") setReal(a); };
  const first = startsNow(j, jobList);
  const name = titleOf(j), art = pic(EXAMPLES[j.tool]?.[0] || "tiger");
  return <li className={`k-${kind}`} style={{ "--r": r }}>
    {done ? <>
      <button type="button" className="open" aria-label={`Open: ${name}`} onClick={() => setModal({ type: "viewer", id: j.id, list: ids })}>
        {kind === "image" ? <img src={out.url} alt="" loading="lazy" onLoad={load} className={j.mode === "cutout" ? "clear" : undefined} /> : kind === "video" ? <span onLoadedMetadataCapture={load}><LazyClip src={out.url} /></span> : <img src={art} alt="" loading="lazy" className="dimmed" />}
        <span className="cap"><b>{name}</b><small>{j.model_name}</small></span>
      </button>
      {kind === "audio" && <button type="button" className="round playit" aria-label={`${on ? "Pause" : "Play"}: ${name}`} onClick={() => player.toggle(out.url)}><Icon name={on ? "pause" : "play"} size={22} /></button>}
      {kind === "video" && <Icon name="play" size={16} className="t-ic" />}
      <a className="round saveit" href={out.url} download={fileName(j, out)} aria-label={`Save: ${name}`} title="Save"><Icon name="down" size={18} /></a>
    </> : working(j) ? <div className="plain"><strong>{j.status === "queued" && !first ? "Next" : `${Math.round((j.progress || 0) * 100)}%`}</strong><b>{name}</b><small>{first ? "Starting" : j.message || j.model_name}</small>{canStop(j) && <button type="button" className="link" onClick={() => jobAction(j, "cancel")}>{j.status === "queued" ? "Cancel" : "Stop"}</button>}</div>
      : <div className="plain"><b>{name}</b><small>{j.model_name}. {friendly(j.error)[0]}</small><span><button type="button" className="link" onClick={() => jobAction(j, "retry")}>Try again</button><button type="button" className="link" onClick={() => setModal({ type: "delete", id: j.id })}>Delete</button></span></div>}
  </li>;
}

export function Library() {
  const { jobList } = useStore();
  const [kind, setKind] = useState("all"), [q, setQ] = useState(""), [n, setN] = useState(80);
  const mine = jobList.filter((j) => j.status !== "cancelled"), good = mine.filter((j) => j.status !== "failed"), bad = mine.length - good.length;
  const find = q.trim().toLowerCase();
  const list = (kind === "bad" ? mine.filter((j) => j.status === "failed") : good).filter((j) => ["all", "bad"].includes(kind) || kindOf(j) === kind)
    .filter((j) => !find || `${j.params?.prompt || ""} ${j.params?.lyrics || ""} ${j.model_name} ${NAME[j.tool]?.tab}`.toLowerCase().includes(find));
  const ids = list.filter((j) => j.status === "done").map((j) => j.id), days = [];
  for (const j of list.slice(0, n)) { const d = SITE ? "Made with Homefield" : day(j.created); if (days.at(-1)?.d !== d) days.push({ d, jobs: [] }); days.at(-1).jobs.push(j); }
  return <main className="page library">
    <div className="page-top"><h1>Your library</h1><p className="lede">{SITE ? "What you make lands here, on your own computer. These are our examples." : mine.length ? <>{good.length} {good.length === 1 ? "result" : "results"}, all stored on this computer in the folder <code>data/jobs</code>.</> : "Everything you make is kept here, on this computer."}</p></div>
    {mine.length > 0 && <div className="tools-row">
      <Pick label="Show" value={kind} onPick={(k) => { setKind(k); setN(80); }} options={[["all", "Everything"], ["video", "Video"], ["image", "Pictures"], ["audio", "Sound"], ...(bad ? [["bad", `Didn't work (${bad})`]] : [])]} />
      <label className="find"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your words" aria-label="Search your words" /></label>
    </div>}
    {days.map(({ d, jobs }) => <section key={d}><h2>{d}</h2><ul className="wall">{jobs.map((j) => <Tile key={j.id} j={j} ids={ids} />)}<li className="fill" aria-hidden="true" /></ul></section>)}
    {list.length > n && <button type="button" className="btn line moreof" onClick={() => setN(n + 80)}>Show {Math.min(80, list.length - n)} more</button>}
    {!list.length && (mine.length ? <div className="nothing"><h2>Nothing here</h2><p>{find ? `No result has “${q.trim()}” in its words.` : "You have not made one of these yet."}</p><button type="button" className="btn line" onClick={() => { setQ(""); setKind("all"); }}>Show everything</button></div>
      : <div className="nothing first"><h2>Make your first one</h2><ul>{TOOL_ORDER.slice(0, 7).map((t) => <li key={t}><a href={`#/${t}`}><img src={pic(EXAMPLES[t][0])} alt="" /><b>{NAME[t].h}</b></a></li>)}</ul></div>)}
  </main>;
}

// ------------------------------------------------------------------ the viewer
export function Viewer({ id, list }) {
  const { jobs, jobAction, refs, setModal } = useStore();
  const [cur, setCur] = useState(id), [n, setN] = useState(0);
  const ids = (list?.length ? list : [id]).filter((x) => jobs.has(x)), at = ids.indexOf(cur), j = jobs.get(cur);
  const close = () => { player.stop(); setModal(null); };
  const step = (d) => { const next = ids[at + d]; if (next) { player.stop(); setCur(next); setN(0); } };
  const keys = useEffectEvent((e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || e.target.matches?.("input,textarea")) return; e.preventDefault(); step(d); });      // also with the focus on a video, which would jump 5 seconds instead
  useEffect(() => { const f = (e) => keys(e); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  const p = usePlayer();
  if (!j) return null;
  const outs = j.outputs || [], o = outs[n] || outs[0], used = Object.entries(refs[j.id] || {}).filter(([, x]) => ["image", "video"].includes(x.kind)), on = o && p.owner === o.url && p.on;
  return <Dialog label={titleOf(j)} onClose={close} className="viewer">
    <div className="v-stage">
      {o?.kind === "image" && <img src={o.url} alt={titleOf(j)} className={j.mode === "cutout" ? "clear" : undefined} />}
      {o?.kind === "video" && <video key={o.url} src={o.url} controls autoPlay loop playsInline />}
      {o?.kind === "audio" && <div className="v-audio" style={{ "--lamp": CLIPS[EXAMPLES[j.tool][0]].lamp }}><img src={pic(EXAMPLES[j.tool][0])} alt="" /><button type="button" className="bigplay" aria-label={on ? "Pause" : "Play"} onClick={() => player.toggle(o.url)}><Icon name={on ? "pause" : "play"} size={34} /></button><Wave url={o.url} /></div>}
      {!o && <p className="v-none">{j.status === "failed" ? friendly(j.error)[0] : "Not ready yet."}</p>}
      {at > 0 && <button type="button" className="round v-prev" aria-label="Newer result" onClick={() => step(-1)}><Icon name="arrowL" size={22} /></button>}
      {at < ids.length - 1 && <button type="button" className="round v-next" aria-label="Older result" onClick={() => step(1)}><Icon name="arrowR" size={22} /></button>}
    </div>
    <aside>
      <header><div><h2>{titleOf(j)}</h2><p>{j.model_name}, {where(j)}</p></div><button type="button" className="round" aria-label="Close" onClick={close}><Icon name="x" size={20} /></button></header>
      <div className="v-go">
        {o && <a className="btn lamp" href={o.url} download={fileName(j, o, n)}><Icon name="down" size={20} />Save</a>}
        {canFix(j) && <button type="button" className="btn line" onClick={() => setModal({ type: "fix", id: j.id })}><Icon name="redo" size={18} />Fix it</button>}
        <JobMenu j={j} skip={9} back={{ type: "viewer", id: cur, list: ids }} />
      </div>
      {j.status === "done" && nextSteps(j).length > 0 && <div className="v-next-steps"><h3>What next?</h3><div>{nextSteps(j).map(([a, l, ic]) => <button key={a} type="button" className="chip" onClick={() => jobAction(j, a)}><Icon name={ic} size={18} /><span>{l}</span></button>)}</div></div>}
      {j.params?.prompt && <div><h3>Words</h3><p className="v-words">{j.params.prompt}</p></div>}
      {j.params?.lyrics && <div><h3>Lyrics</h3><p className="v-words pre">{j.params.lyrics}</p></div>}
      {used.length > 0 && <div><h3>Made from</h3><div className="v-used">{used.map(([k, x]) => (x.kind === "image" ? <img key={k} src={x.url} alt="" /> : <LazyClip key={k} src={x.url} />))}</div></div>}
      {outs.length > 1 && <div><h3>Results</h3><div className="v-used">{outs.map((x, i) => <button key={x.url} type="button" aria-label={`Result ${i + 1}`} aria-current={i === n || undefined} onClick={() => setN(i)}>{x.kind === "image" ? <img src={x.url} alt="" /> : i + 1}</button>)}</div></div>}
      <div><h3>Settings</h3><p>{factsOf(j).join(", ") || "None"}{o?.kind === "audio" && <>. <Clock url={o.url} /></>}</p>{!SITE && <p className="fact">{new Date(j.created * 1000).toLocaleString(undefined, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}{j.took ? `. It took ${wait(j.took)}.` : ""}</p>}</div>
    </aside>
  </Dialog>;
}
