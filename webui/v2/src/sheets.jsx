// The windows that open over a page: settings, fix a result, the memory record, delete.
import { useEffect, useState } from "react";
import { api } from "../../src/api";
import { useStore } from "../../src/store";
import { isPaid, TABS } from "../../src/tools";
import { modelArt } from "./clips";
import { GetWindow } from "./get";
import { Viewer } from "./library";
import { NAME, REASONS, reasonsFor, titleOf, wait } from "./logic";
import { ASK, SITE } from "./site";
import { Icon, Sheet } from "./ui";

const link = (href, text) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
const KEYS = [
  ["HF_TOKEN", "Hugging Face token", <>Free. Some models (LTX-2.5, FLUX.3 Klein) need it. Make a “Read” token on {link("https://huggingface.co/settings/tokens", "huggingface.co")} and accept the licence on the model&apos;s page.</>, "password"],
  ["KAGGLE_API_TOKEN", "Kaggle token", <>Free graphics cards in the cloud. On {link("https://www.kaggle.com/settings", "kaggle.com")}, verify your phone first, then press Create New Token.</>, "password"],
  ["KAGGLE_USERNAME", "Kaggle username", "Your profile name on kaggle.com.", "text"],
  ["FAL_KEY", "fal.ai key", <>Optional. Paid models, you top up at least $10 on {link("https://fal.ai/dashboard/keys", "fal.ai")}.</>, "password"],
  ["GEMINI_API_KEY", "Gemini key", <>Optional. Voices are free, pictures and video need billing. Get it at {link("https://aistudio.google.com/apikey", "aistudio.google.com")}.</>, "password"],
  ["HOMEFIELD_COUNTRY", "Country, two letters", "Only used to hide models that are not licensed in your country, like MiniMax H3 in the US, EU, UK and South Korea.", "text"],
];

function KaggleSays({ d }) {
  if (!d.configured) return "Kaggle is not connected yet. Add your token and username, press Save, then check again.";
  const m = /GPU\s+([\d.]+)h\s+([\d.]+)h\s+([\d.]+)h\s+(\S+)/.exec(d.quota || "");
  const day = m && !Number.isNaN(Date.parse(m[4])) ? ` They reset on ${new Date(m[4]).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.` : "";
  return `Connected${d.username ? ` as ${d.username}` : ""}.${m ? ` ${(+m[2]).toFixed(1)} of ${+m[3]} free hours left this week.${day}` : ""}`;
}

function Settings({ focus, onClose }) {
  const { state, saveSettings, toast } = useStore();
  const [vals, setVals] = useState({}), [say, setSay] = useState(null), [busy, setBusy] = useState("");
  const k = state.keys || {};
  const save = async (e) => {
    e.preventDefault();
    const body = {};
    for (const [key] of KEYS) { const v = (vals[key] || "").trim(); if (vals[key] === null) body[key] = ""; else if (v) body[key] = key === "HOMEFIELD_COUNTRY" ? v.toUpperCase() : v; }
    if (!Object.keys(body).length) { onClose(); return; }
    setBusy("save");
    try { await saveSettings(body); toast("Saved", "good"); onClose(); } catch (x) { setSay({ bad: true, text: x.message }); setBusy(""); }
  };
  const check = async () => {
    setBusy("check"); setSay({ text: "Asking Kaggle" });
    try { setSay({ text: <KaggleSays d={await api("/api/kaggle/status")} /> }); } catch (x) { setSay({ bad: true, text: x.message }); }
    setBusy("");
  };
  return <Sheet title="Settings" sub={<>Keys are saved in the <code>.env</code> file on this computer. Each one is only sent to its own service.</>} onClose={onClose}
                foot={<><button type="button" className="btn line" onClick={check} disabled={!!busy}><Icon name="cloud" size={20} />Check Kaggle</button><button type="submit" form="keys" className="btn lamp" disabled={!!busy}>{busy === "save" ? "Saving" : "Save"}</button></>}>
    <form id="keys" className="keys" onSubmit={save}>{KEYS.map(([key, name, help, type]) => { const gone = vals[key] === null; return <div key={key} className="key">
      <div className="key-top"><label htmlFor={key}>{name}{k[key]?.set && !gone && <span><Icon name="check" size={16} />Saved</span>}</label>
        {k[key]?.set && <button type="button" className="link" aria-label={gone ? `Keep: ${name}` : `Remove: ${name}`} onClick={() => setVals((v) => ({ ...v, [key]: gone ? "" : null }))}>{gone ? "Keep it" : "Remove"}</button>}</div>
      <input id={key} type={type} autoComplete="off" spellCheck={false} data-focus={focus === key || undefined} maxLength={key === "HOMEFIELD_COUNTRY" ? 2 : undefined} value={vals[key] || ""} placeholder={gone ? "Removed when you press Save" : k[key]?.set ? "Type to replace it" : "Not set"} onChange={(e) => setVals((v) => ({ ...v, [key]: e.target.value }))} aria-describedby={`${key}-h`} />
      <p id={`${key}-h`}>{help}</p></div>; })}</form>
    <p className={`answer ${say?.bad ? "bad" : ""}`} role="status">{say?.text}</p>
  </Sheet>;
}

// ------------------------------------------------------------------ "Not right? Fix it"
function Fix({ id, onClose }) {
  const { aiPrompt, howLong, jobAction, jobs, remake, tabModels } = useStore();
  const j = jobs.get(id);
  const [why, setWhy] = useState(null), [text, setText] = useState(j.params?.prompt || ""), [by, setBy] = useState(""), [busy, setBusy] = useState(""), [model, setModel] = useState(j.model);
  const tab = TABS[j.tool].find((t) => t.modes.includes(j.mode)) || TABS[j.tool].find((t) => t.id === (j.files?.image ? "i2v" : "t2v")) || TABS[j.tool][0];
  const list = tabModels(j.tool, tab).filter((x) => ["ready", "kaggle"].includes(x.st) || x.o.id === j.model), cur = list.find((x) => x.o.id === model);
  const many = j.tool === "image" || j.tool === "edit" ? 3 : 1, secs = cur ? howLong(cur.o, cur.mode, j.params) : null, paid = isPaid(cur?.o.backend || j.backend), out = j.outputs[0];
  const pick = async (key) => {
    setWhy(key); setBusy("write");
    try { const r = await aiPrompt("improve", j.tool, { prompt: j.params.prompt, mode: j.mode, issue: key }); setText(r.prompts[0].prompt); setBy(`Written by ${r.by}.`); } catch (e) { setText(j.params.prompt); setWhy(null); setBy(e.message); }
    setBusy("");
  };
  const make = async () => { setBusy("make"); if (!await remake(j, { prompt: text.trim(), option: model, count: many })) setBusy(""); };
  return <Sheet title="What is wrong with it?" sub="Pick one and the words are rewritten for you. The old result stays." onClose={onClose} className="fix"
                foot={<>{out.kind === "image" && <button type="button" className="btn line" onClick={() => jobAction(j, "edit")}>Change only a part</button>}
                  {out.kind !== "audio" && <button type="button" className="btn line" onClick={() => jobAction(j, "upscale")}>Only make it sharper</button>}
                  <button type="button" className="btn lamp" disabled={!!busy || !text.trim() || paid} onClick={make}>{busy === "make" ? "Starting" : many > 1 ? `Make ${many} new ones` : "Make a new one"}</button></>}>
    <div className="fix-in">
      {out.kind === "image" ? <img src={out.url} alt="The result to fix" /> : out.kind === "video" ? <video src={out.url} autoPlay muted loop playsInline /> : null}
      <div>
        <div className="reasons" role="group" aria-label="What is wrong">{reasonsFor(j).map((k) => <button key={k} type="button" aria-pressed={why === k} disabled={!!busy} onClick={() => pick(k)}><b>{REASONS[k][0]}</b><small>{REASONS[k][1]}</small></button>)}</div>
        <label htmlFor="fixwords">New words</label>
        <textarea id="fixwords" rows={6} value={text} disabled={busy === "write"} onChange={(e) => setText(e.target.value)} />
        <p className="fact" role="status">{busy === "write" ? "Writing better words" : by || "You can also change the words yourself."}</p>
        {list.length > 1 && <><h3>Another model often fixes it</h3><div className="fixmodels">{list.slice(0, 6).map((x) => <button key={x.o.id} type="button" aria-pressed={x.o.id === model} onClick={() => setModel(x.o.id)}>{modelArt(x.o.id) ? <img src={modelArt(x.o.id)} alt="" /> : <i><Icon name={NAME[j.tool].icon} size={22} /></i>}<span><b>{x.o.name}</b><small>{x.o.id === j.model ? "Used before" : x.st === "ready" ? "On this PC" : "On Kaggle"}</small></span></button>)}</div></>}
        <p className="fact">{paid ? "This was made with a paid model. Use “Use these settings” on the result, so you see the price first." : secs ? `About ${wait(secs * many)}${many > 1 ? ` for all ${many}` : ""}, free.` : "Free."}</p>
      </div>
    </div>
  </Sheet>;
}

// ------------------------------------------------------------------ how much graphics memory each job really used
function Cell({ r }) {
  if (!r) return <td className="none">Not measured</td>;
  if (r.result !== "ok") return <td className="no">{r.result}{r.off && <small>Never offered</small>}</td>;
  return <td title={`${r.took_s} seconds, computer memory in use up to ${r.ram_peak_gb} GB`}>{r.gpu_peak_gb < 0.1 ? "No card needed" : `${r.gpu_peak_gb.toFixed(1)} GB`}<small>{wait(r.took_s)}</small></td>;
}
function Memory({ onClose }) {
  const { cat } = useStore();
  const mem = cat.memory || { runs: [] }, jobs = [...new Map(mem.runs.map((r) => [r.job, r])).values()];
  return <Sheet title="What we measured" className="memory" onClose={onClose} sub={`All on one computer: ${mem.card} with ${mem.ram_gb} GB of normal memory. For 8 GB and 6 GB the same card was held to less. No real 8 GB or 6 GB card was tested, so a model can still fail there.`}>
    <table><thead><tr><th scope="col">Model and job</th><th scope="col">12 GB card</th><th scope="col">Held to 8 GB</th><th scope="col">Held to 6 GB</th></tr></thead>
      <tbody>{jobs.map((r) => <tr key={r.job}><th scope="row">{r.name}<small>{r.label}</small></th>{[12, 8, 6].map((g) => <Cell key={g} r={mem.runs.find((x) => x.job === r.job && x.limit_gb === g)} />)}</tr>)}</tbody></table>
    <p className="fact">The number is the most graphics memory the job used. Every run, and what other people report, is in <code>docs/GPU-MEMORY.md</code>.</p>
  </Sheet>;
}

function Delete({ id, back, onClose }) {
  const { jobs, setModal, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const j = jobs.get(id), leave = () => (back ? setModal(back) : onClose());
  if (!j) return null;
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/api/jobs/${id}`, { method: "DELETE" });
      const list = (back?.list || []).filter((x) => x !== id), next = back && list[Math.min(back.list.indexOf(id), list.length - 1)];
      setModal(next ? { type: "viewer", id: next, list } : null);
      toast("Deleted", "good");
    } catch (e) { toast(e.message, "bad"); setBusy(false); }
  };
  return <Sheet title="Delete this for good?" className="small" onClose={leave} sub={`“${titleOf(j)}” is removed from this computer. You can't get it back.`}
                foot={<><button type="button" className="btn line" autoFocus onClick={leave}>Keep it</button><button type="button" className="btn red" disabled={busy} onClick={remove}><Icon name="trash" size={20} />Delete</button></>} />;
}

export function Windows() {
  const { modal, setModal, jobs } = useStore();
  const close = () => setModal(null), gone = modal && ["viewer", "fix", "delete"].includes(modal.type) && !jobs.has(modal.id);
  useEffect(() => { if (gone) setModal(null); }, [gone, setModal]);
  useEffect(() => { const f = () => setModal(null); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, [setModal]);      // Back closes the window too
  useEffect(() => { if (!SITE) return; const f = () => setModal({ type: "get" }); addEventListener(ASK, f); return () => removeEventListener(ASK, f); }, [setModal]);
  if (!modal || gone) return null;
  return <>
    {SITE ? ["get", "settings"].includes(modal.type) && <GetWindow onClose={close} /> : modal.type === "settings" && <Settings focus={modal.focus} onClose={close} />}
    {modal.type === "memory" && <Memory onClose={close} />}
    {modal.type === "fix" && <Fix key={modal.id} id={modal.id} onClose={close} />}
    {modal.type === "viewer" && <Viewer key={modal.id} id={modal.id} list={modal.list} />}
    {modal.type === "delete" && <Delete key={modal.id} id={modal.id} back={modal.back} onClose={close} />}
  </>;
}
