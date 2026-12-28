// Only on the online preview: what this page is, and how to get the real studio.
import { useEffect, useState } from "react";
import { Icon } from "./icons";
import { ASK, REPO, VERSION_2 } from "./site";
import { useStore } from "./store";

const PROMPT = import.meta.env.VITE_PROMPT || "";
const out = (href, text) => <a className="link" href={href} target="_blank" rel="noopener noreferrer">{text}</a>;

export function PreviewBar() {
  const { setModal } = useStore();
  const [off, setOff] = useState(() => sessionStorage.getItem("hf-preview-bar-v1") === "1");
  useEffect(() => {
    const ask = () => setModal({ type: "get" });
    addEventListener(ASK, ask);
    return () => removeEventListener(ASK, ask);
  }, [setModal]);
  if (off) return null;
  return (
    <div className="alertbar preview" role="note">
      <Icon name="info" size={16} /><span>This is a preview of version 1. To make things for real, run it on your own computer.</span>
      <button className="btn sm" onClick={() => setModal({ type: "get" })}>Get Homefield</button>
      <a className="btn sm ghost" href={VERSION_2}>See version 2</a>
      <button className="ibtn" aria-label="Close this note" title="Close" onClick={() => { sessionStorage.setItem("hf-preview-bar-v1", "1"); setOff(true); }}><Icon name="x" size={14} /></button>
    </div>
  );
}

export function GetChip() {
  const { setModal } = useStore();
  return <button className="machine getit" title="Get Homefield" onClick={() => setModal({ type: "get" })}><Icon name="down" size={15} /><span>Get Homefield</span></button>;
}

export function GetSheet() {
  const { copyText, setModal, state } = useStore();
  const [done, setDone] = useState(false);
  return (
    <div className="sheet get" role="dialog" aria-modal="true" aria-label="Get Homefield" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head">
        <div><h2>Get Homefield</h2><p>This page is a preview, so it can't make anything itself. The studio on your own computer does, for free.</p></div>
        <button className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
      </div>
      <div className="get-go">
        <a className="btn accent lg" href={`${REPO}/archive/refs/tags/v${state.version}.zip`}><Icon name="down" size={16} />Download version 1 (ZIP)</a>
        <a className="btn lg" href={VERSION_2}>See version 2</a>
      </div>
      <h3>Let an AI helper install it</h3>
      <p>You type no commands. {out("https://opencode.ai", "OpenCode")} is free, and the one we tested. Antigravity, Codex, Claude, Copilot and Cursor can do it too.</p>
      <ol>
        <li>Install one of them and open it.</li>
        <li>Make an empty folder, <code>C:\AI</code> on Windows or <code>~/AI</code> on a Mac, and open it in the helper.</li>
        <li>Copy this prompt, paste it there and press Enter.
          <button className="btn" onClick={async () => { await copyText(PROMPT); setDone(true); }}><Icon name={done ? "check" : "copy"} size={15} />{done ? "Copied" : "Copy the prompt"}</button></li>
      </ol>
      <p>Took the ZIP? Unpack it, open its folder in the helper and type <code>Read AGENTS.md and set up Homefield</code>.</p>
      <p className="get-need">It runs on Windows 10 or 11, a Mac with Apple Silicon, or Linux. The first pack needs about 40 GB of free disk. Video needs an NVIDIA card with 8 GB or more; we tested on one 12 GB card. {out(`${REPO}/tree/version-1#readme`, "Read more on GitHub")}</p>
    </div>
  );
}
