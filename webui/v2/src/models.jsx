// Every model of the catalog: what it is for, what it needs, and whether it runs here.
import { useState } from "react";
import { useStore } from "../../src/store";
import { modelArt } from "./clips";
import { friendly, gb, localModels, NAME, SIZES, TOOL_ORDER, wait } from "./logic";
import { SITE } from "./site";
import { Icon, Pick } from "./ui";

const WHAT = { video: "Video", image: "Pictures", edit: "Photo edits", motion: "Moves", lipsync: "Talking photos", voice: "Voices", music: "Music and sounds", upscale: "Sharper and smoother" };

// card: the memory a visitor of the online preview picked, or null. The preview has no PC of its own, so nothing there is "ready".
function Row({ o, tools, card }) {
  const { state, download, chooseModel, go, setModal } = useStore();
  const d = state.downloads?.[o.id], busy = d?.status === "running", failed = d?.status === "failed" && !o.installed;
  const off = !SITE && !o.fits && !o.kaggle, full = o.fits && !o.installed && o.disk_ok === false, size = o.download_gb ?? o.needs.disk;
  const test = Object.values(o.tested || {}).find((t) => t.ok && t.secs);
  const say = SITE ? (card ? ["check", card >= o.needs.vram_good ? "Fits fully" : "Fits, but slower"] : ["down", "Free download"]) : o.installed && o.fits ? ["check", "Ready"] : busy ? ["down", "Downloading"] : off ? ["lock", o.why_not || "Too big for this PC"] : full ? ["folder", "Disk is full"] : o.fits ? ["down", `${size} GB to download`] : ["cloud", "Free on Kaggle"];
  return <li className={`${off ? "off" : ""} ${(SITE ? card : o.installed && o.fits) ? "ready" : ""}`}>
    {modelArt(o.id) ? <img src={modelArt(o.id)} alt="" loading="lazy" /> : <i><Icon name={NAME[tools[0]].icon} size={30} /></i>}
    <div className="m-what"><h3>{o.name}{o.recommended && <em>{SITE ? "Our pick" : "Picked for this PC"}</em>}</h3><p>{o.blurb}</p>
      {failed && <p className="bad">{friendly(d.error)[0]}</p>}
      {busy && <p className="fact">{((d.log || []).at(-1) || "Starting").slice(0, 90)}</p>}
      {o.gated && !o.installed && !off && <p className="fact">Accept its licence on <a href={`https://huggingface.co/${o.gated}`} target="_blank" rel="noopener noreferrer">Hugging Face</a> first, then add your free token in <button type="button" className="link" onClick={() => setModal({ type: "settings", focus: "HF_TOKEN" })}>Settings</button>.</p>}
      {full && <p className="fact">Free {Math.ceil(size + 2 - (state.disk_free || 0))} GB more on this disk to download it.</p>}</div>
    <dl>
      <div><dt>Graphics memory</dt><dd>{o.needs.vram ? `${o.needs.vram} GB` : "None"}</dd></div><div><dt>Disk</dt><dd>{o.needs.disk} GB</dd></div>
      <div><dt>Licence</dt><dd title={o.license_detail}>{o.license}</dd></div><div><dt>{SITE ? "Time on 12 GB" : "Time on this PC"}</dt><dd>{test ? wait(test.secs) : SITE ? "Not timed" : "Not used yet"}</dd></div>
    </dl>
    <div className="m-go"><span className="state"><Icon name={say[0]} size={18} />{say[1]}</span>
      {(SITE || (o.fits && !o.installed && !busy && !full)) && <button type="button" className="btn line" onClick={() => download(o)}>{failed ? "Try again" : "Download"}</button>}
      {!SITE && !off && (o.installed || !o.fits) && <button type="button" className="btn line" onClick={() => { chooseModel(tools[0], o); go(tools[0]); }}>Use it</button>}</div>
  </li>;
}

export function Models() {
  const { state, toolOptions, startEngine, setModal } = useStore();
  const [show, setShow] = useState("all");
  const m = state.machine, card = m.runtime !== "cpu";
  const all = localModels(toolOptions), have = all.filter((x) => x.o.installed), used = have.reduce((a, x) => a + (x.o.needs.disk || 0), 0);
  const ok = ({ o }) => (show === "all" ? true : SITE ? o.needs.vram <= show : show === "have" ? o.installed || state.downloads?.[o.id]?.status === "running" : o.fits || o.kaggle);
  return <main className="page models">
    <div className="page-top"><h1>Models</h1><p className="lede">Open models that run on your own computer. You download one once, and only the ones you use.</p></div>
    {!SITE && <dl className="pcfacts">
      <div><dt>Graphics card</dt><dd>{card ? `${Math.round(m.vram_gb)} GB` : "None"}</dd></div>
      <div><dt>Memory</dt><dd>{Math.round(m.ram_gb)} GB</dd></div>
      <div><dt>Free disk</dt><dd>{gb(state.disk_free)}</dd></div>
      <div><dt>Models on disk</dt><dd>{have.length}, about {Math.round(used)} GB</dd></div>
      <div><dt>Engine</dt><dd>{state.engine.running ? "Running" : state.engine.installed ? <button type="button" className="link" onClick={startEngine}>Start it</button> : "Not installed"}</dd></div>
    </dl>}
    <div className="tools-row"><Pick label={SITE ? "Your graphics card" : "Show"} value={show} onPick={setShow} options={[["all", `All ${all.length}`], ...(SITE ? SIZES : [["can", "Fits this PC"], ["have", "Downloaded"]])]} />
      <p className="fact">{SITE && "Pick the memory of your graphics card to see what fits. "}We tested on a 12 GB card, so on a smaller card a model may still not fit. <button type="button" className="link" onClick={() => setModal({ type: "memory" })}>See every measurement</button></p></div>
    {TOOL_ORDER.map((t) => { const rows = all.filter((x) => x.tools[0] === t).filter(ok); return rows.length > 0 && <section key={t} aria-label={WHAT[t]}>
      <h2><Icon name={NAME[t].icon} size={26} />{WHAT[t]}</h2><ul className="mrows">{rows.map((x) => <Row key={x.o.id} {...x} card={SITE && show !== "all" ? show : null} />)}</ul></section>; })}
  </main>;
}
