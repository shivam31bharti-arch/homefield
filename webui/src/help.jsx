// Prompt help: ideas, "Improve", and the "Fix it" window for a result that came out generic or wrong.
import { useEffect, useEffectEvent, useState } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";
import { fmtSecs } from "./api";
import { isPaid, TABS } from "./tools";
import { JobMedia, Popover, StateBadge, usePop } from "./components";

const HAS_HELP = new Set(["image", "edit", "video", "motion", "lipsync", "voice", "music"]);

// Who writes the prompts right now, in plain words.
export function writerName(state) {
  if (state.nvidia?.configured) return state.nvidia.name ? `${state.nvidia.name} (your free NVIDIA key)` : "your free NVIDIA key";
  return state.writer?.local ? "the small text model on this PC" : "Homefield's own idea list";
}

function IdeasPop({ tool, pop }) {
  const { aiPrompt, patchSel, resolve, setModal, state } = useStore();
  const { s, mode } = resolve(tool);
  const [res, setRes] = useState(null);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async (words) => {
    setBusy(true);
    try { setRes(await aiPrompt("ideas", tool, { prompt: words, mode: mode.id })); } catch (e) { setRes({ error: e.message, prompts: [] }); }
    setBusy(false);
  };
  const first = useEffectEvent(() => load(""));
  useEffect(() => { const t = setTimeout(() => first(), 0); return () => clearTimeout(t); }, []);
  const use = (p) => { patchSel(tool, (x) => { x.before = s.params.prompt || ""; x.params.prompt = p.prompt; x.preset = null; }); pop.close(); };
  return (
    <Popover pop={pop} width={430} prefer="auto" className="ideas">
      <div className="pop-title">Ideas<span>{busy ? `Asking ${topic.trim() || state.nvidia?.configured ? writerName(state) : "Homefield"}…` : `From ${res?.by || "Homefield"}. Click one to use it.`}</span></div>
      <form className="seed-row" onSubmit={(e) => { e.preventDefault(); load(topic); }}>
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="A topic, e.g. coffee shop, space, my dog" aria-label="Topic for the ideas" />
        <button className="btn sm accent" disabled={busy}>{busy ? <span className="spin sm" /> : <Icon name="bulb" size={14} />}{topic.trim() ? "Get ideas" : "New ideas"}</button>
      </form>
      {res?.error && <div className="note bad">{res.error}</div>}
      {(res?.prompts || []).map((p, i) => (
        <button key={i} className="idea" onClick={() => use(p)}><b>{p.title || "Idea"}</b><small>{p.prompt}</small></button>
      ))}
      {res?.note && <div className="note"><Icon name="info" size={14} />{res.note}</div>}
      {!state.nvidia?.configured && (
        <button className="idea-key" onClick={() => { pop.close(); setModal({ type: "settings", focus: "NVIDIA_API_KEY" }); }}>
          <Icon name="key" size={14} />Add a free NVIDIA key for smarter ideas on any topic</button>)}
    </Popover>
  );
}

// The two buttons under every prompt box: Ideas and Improve (with Undo).
export function PromptTools({ tool }) {
  const { aiPrompt, patchSel, resolve, toast } = useStore();
  const { s, mode } = resolve(tool);
  const [busy, setBusy] = useState(false);
  const pop = usePop();
  if (!HAS_HELP.has(tool)) return null;
  const text = (s.params.prompt || "").trim();
  const improve = async () => {
    setBusy(true);
    try {
      const r = await aiPrompt("improve", tool, { prompt: text, mode: mode.id });
      patchSel(tool, (x) => { x.before = x.params.prompt; x.params.prompt = r.prompts[0].prompt; x.preset = null; });
      toast(`Better prompt by ${r.by}`, "good");
    } catch (e) { toast(e.message, "bad"); }
    setBusy(false);
  };
  const undo = () => patchSel(tool, (x) => { x.params.prompt = x.before; x.before = null; });
  return (
    <span className="ptools">
      <button type="button" className="ptool" onClick={pop.toggle}><Icon name="bulb" size={13} />Ideas</button>
      {pop.open && <IdeasPop tool={tool} pop={pop} />}
      <button type="button" className="ptool acc" onClick={improve} disabled={busy || !text} title={text ? "Rewrites your words into a stronger prompt" : "Type a few words first"}>
        {busy ? <span className="spin sm" /> : <Icon name="sparkle" size={13} />}{busy ? "Writing…" : "Improve"}</button>
      {s.before != null && !busy && <button type="button" className="ptool" onClick={undo}><Icon name="undo" size={13} />Undo</button>}
    </span>
  );
}

// Three words give a stock-photo result: say so before the GPU time is spent.
export function ShortPromptHint({ tool }) {
  const { resolve } = useStore();
  const n = (resolve(tool).s.params.prompt || "").trim().split(/\s+/).filter(Boolean).length;
  if (!["image", "video"].includes(tool) || n === 0 || n > 6) return null;
  return <small className="hint lit"><Icon name="info" size={12} />Short prompts give generic results. Press Improve first.</small>;
}

// ------------------------------------------------------------------ fix a result
const REASONS = {
  changed: ["It changed my photo", "Keeps the same face, shape and clothes"],
  generic: ["Looks generic", "Makes it specific and memorable"],
  messy: ["Messy details", "Fewer things, one clear subject"],
  flat: ["Flat and dull", "More depth, light and contrast"],
  still: ["Barely moves", "One strong action and a camera move"],
  warped: ["Bends or flickers", "Slower, simpler movement"],
};
const REASONS_FOR = { image: ["generic", "messy", "flat"], edit: ["messy", "flat"], video: ["generic", "still", "warped", "messy", "flat"],
                      motion: ["warped", "messy", "generic"], lipsync: ["warped", "messy"], music: ["generic"] };
const reasonsFor = (j) => [...(j.tool === "video" && j.files?.image ? ["changed"] : []), ...REASONS_FOR[j.tool]];
export const canFix = (j) => !j.sample && j.status === "done" && !!REASONS_FOR[j.tool] && !!j.params?.prompt;

export function FixSheet({ id }) {
  const { aiPrompt, howLong, jobAction, jobs, remake, setModal, state, tabModels, toast } = useStore();
  const j = jobs.get(id);
  const [why, setWhy] = useState(null);
  const [text, setText] = useState(j?.params?.prompt || "");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState("");
  const [model, setModel] = useState(j?.model);
  if (!j) return null;
  const tab = TABS[j.tool].find((t) => t.modes.includes(j.mode)) || TABS[j.tool].find((t) => t.id === (j.files?.image ? "i2v" : "t2v")) || TABS[j.tool][0];
  const list = tabModels(j.tool, tab).filter((x) => ["ready", "kaggle"].includes(x.st) || x.o.id === j.model);
  const cur = list.find((x) => x.o.id === model);
  const many = j.tool === "image" || j.tool === "edit";
  const secs = cur ? howLong(cur.o, cur.mode, j.params) : null;
  const isImage = j.outputs?.[0]?.kind === "image";
  const pick = async (key) => {
    setWhy(key);
    setBusy("write");
    try {
      const r = await aiPrompt("improve", j.tool, { prompt: j.params.prompt, mode: j.mode, issue: key });
      setText(r.prompts[0].prompt);
      setBy(r.by);
    } catch (e) { setBy(""); setText(j.params.prompt); setBusy(""); setWhy(null); toast(e.message, "bad"); return; }
    setBusy("");
  };
  const make = async (count) => {
    setBusy("make");
    if (!await remake(j, { prompt: text.trim(), option: model, count })) setBusy("");
  };
  return (
    <div className="sheet fix" role="dialog" aria-modal="true" aria-label="Fix this result" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head">
        <div><h2>Fix this result</h2><p>Pick what is wrong. The prompt is rewritten for you, then you make a new version. The old one stays.</p></div>
        <button className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
      </div>
      <div className="fix-body">
        <div className="fix-media"><JobMedia j={j} fit="contain" /></div>
        <div className="fix-main">
          <div className="fix-why">
            {reasonsFor(j).map((k) => (
              <button key={k} className={why === k ? "on" : ""} disabled={busy === "write"} onClick={() => pick(k)}><b>{REASONS[k][0]}</b><small>{REASONS[k][1]}</small></button>))}
          </div>
          <div className="flabel"><span>New prompt</span>{busy === "write" ? <span className="dim"><span className="spin sm" /> Writing…</span> : by && <span className="dim">by {by}</span>}</div>
          <textarea className="ta" rows={6} value={text} disabled={busy === "write"} onChange={(e) => setText(e.target.value)} aria-label="New prompt" />
          {list.length > 1 && <>
            <div className="flabel"><span>Model</span><span className="dim">another model often fixes it</span></div>
            <div className="fix-models">{list.slice(0, 6).map((x) => (
              <button key={x.o.id} className={x.o.id === model ? "on" : ""} onClick={() => setModel(x.o.id)}>
                <b>{x.o.name}</b><span><StateBadge st={x.st} o={x.o} />{x.o.id === j.model && <span className="badge">used before</span>}</span></button>))}</div>
          </>}
        </div>
      </div>
      <div className="sheet-foot">
        {isImage && <button className="btn ghost" onClick={() => jobAction(j, "edit")}><Icon name="wand" size={15} />Change only a part</button>}
        <button className="btn ghost" onClick={() => jobAction(j, "upscale")}><Icon name="sparkle" size={15} />Only make it sharper</button>
        <button className="btn accent" disabled={!!busy || !text.trim() || isPaid(cur?.o.backend || j.backend)} onClick={() => make(many ? 3 : 1)}>
          <Icon name="redo" size={15} />{many ? "Make 3 new versions" : "Make a new version"}{secs ? ` · about ${fmtSecs(secs * (many ? 3 : 1))}` : ""}</button>
      </div>
      {isPaid(cur?.o.backend || j.backend) && <p className="hint">This was made with a paid model. Use “Reuse” on the result to run it again, so you see the price first.</p>}
      {!state.nvidia?.configured && !state.writer?.local && <p className="hint">Tip: a free NVIDIA key in Settings writes better fixes than the built-in phrase book.</p>}
    </div>
  );
}
