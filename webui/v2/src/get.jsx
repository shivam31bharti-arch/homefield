// Only on the online preview: which version to take, and how to install it.
import { useState } from "react";
import { useStore } from "../../src/store";
import { pic } from "./clips";
import { COLAB, KAGGLE, REPO } from "./site";
import { Icon, Pick, Sheet } from "./ui";

const PROMPT = import.meta.env.VITE_PROMPT || "";
const VERSIONS = {
  2: { name: "Version 2", sub: "The new design, the one on this site", tag: "v2.0.2", shot: "v2.webp", prompt: PROMPT,
       text: "Opens with the design you see here. The first design is inside it too, so you can switch at any time." },
  1: { name: "Version 1", sub: "The first design", tag: "v1.1.0", shot: "v1.webp", prompt: PROMPT.replace("git clone --depth 1 ", "git clone --depth 1 --branch version-1 "),
       text: "The first design, with the same models. It also makes short films, saves characters and turns typed words into a talking video." },
};

// Any AI helper that can run commands on the computer does the setup: it reads AGENTS.md. We only tested OpenCode, and say so.
const out = (href, text) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
const HELPERS = {
  OpenCode: ["Free, and the one we tested.", <>Install {out("https://opencode.ai", "OpenCode")}. Type <code>/connect</code>, choose Nvidia and paste your free key from {out("https://build.nvidia.com", "build.nvidia.com")}.</>],
  Antigravity: ["Free with a Google account, up to a weekly limit.", <>Install Google&apos;s {out("https://antigravity.google/download", "Antigravity")} and sign in.</>],
  ChatGPT: ["The free plan covers short tasks. A full setup may need a paid plan.", <>Install the {out("https://learn.chatgpt.com/docs/app", "ChatGPT desktop app")}, sign in and open Codex.</>],
  Claude: ["Needs a paid plan, Pro or higher.", <>Install the {out("https://claude.com/download", "Claude desktop app")}, sign in and open the Code tab.</>],
  Other: ["GitHub Copilot, Cursor and other helpers work the same way.", <>Open your own AI helper. It has to be able to run commands on your computer, so a chat in the browser is not enough.</>],
};

function Versions() {
  const { copyText } = useStore();
  const [v, setV] = useState(2), [done, setDone] = useState(0), [ai, setAi] = useState("OpenCode");
  const x = VERSIONS[v];
  const copy = async () => { await copyText(x.prompt); setDone(v); };
  return <div className="vers">
    <div className="vpick" role="group" aria-label="Which version">{[2, 1].map((n) => <button key={n} type="button" aria-pressed={n === v} onClick={() => setV(n)}>
      <img src={`${import.meta.env.BASE_URL}shots/${VERSIONS[n].shot}`} alt="" width="640" height="400" /><span><b>{VERSIONS[n].name}</b><small>{VERSIONS[n].sub}</small></span></button>)}</div>
    <p aria-live="polite">{x.text}</p>
    <div className="vgo">
      <a className="btn lamp" href={`${REPO}/archive/refs/tags/${x.tag}.zip`}><Icon name="down" size={20} />Download {x.name.toLowerCase()} (ZIP)</a>
      {v === 1 && <a className="btn line" href="v1/">See version 1 in your browser</a>}
      <a className="btn line" href={`${REPO}/releases`} target="_blank" rel="noopener noreferrer">All versions on GitHub</a>
    </div>
    <h3>Let an AI helper install it</h3>
    <p>You type no commands. Use the helper you like, they all get the same prompt.</p>
    <Pick label="AI helper" className="helpers" value={ai} onPick={setAi} options={Object.keys(HELPERS).map((k) => [k, k])} />
    <p className="fact" aria-live="polite">{HELPERS[ai][0]}</p>
    <ol>
      <li>{HELPERS[ai][1]}</li>
      <li>Make an empty folder, <code>C:\AI</code> on Windows or <code>~/AI</code> on a Mac, and open it in {ai === "Other" ? "your helper" : ai}.</li>
      <li>Copy this prompt, paste it there and press Enter. <button type="button" className="btn line vcopy" onClick={copy}><Icon name={done === v ? "check" : "copy"} size={18} />{done === v ? "Copied" : `Copy the prompt for ${x.name.toLowerCase()}`}</button></li>
    </ol>
    <p className="fact">Took the ZIP? Unpack it, open its folder in {ai === "Other" ? "your helper" : ai} and type {ai === "OpenCode" ? <code>/setup</code> : <code>Read AGENTS.md and set up Homefield</code>}.</p>
  </div>;
}

export function GetSection() {
  return <section className="get getit-page" id="get">
    <img src={pic("house")} alt="A small concrete house by the sea at dusk with its lights on" loading="lazy" />
    <div className="get-top">
      <div><h2>Take it home.</h2><p className="lede">Homefield is free and open source. It runs on your own computer, so your words and photos stay with you.</p></div>
      <Versions />
    </div>
    <ul className="facts">
      <li><strong>Your computer</strong><span>Windows 10 or 11, a Mac with Apple Silicon, or Linux. The first pack needs about 40 GB of free disk.</span></li>
      <li><strong>Your graphics card</strong><span>Video needs an NVIDIA card with 8 GB or more and 32 GB of normal memory. We tested on one 12 GB card, so a smaller card may not run every model.</span></li>
      <li><strong>No graphics card?</strong><span>Voices run on any computer. Most other tools can run on the free graphics cards of {out(KAGGLE, "Kaggle")} or {out(COLAB, "Google Colab")}.</span></li>
    </ul>
  </section>;
}

export const GetWindow = ({ onClose }) => <Sheet title="Get Homefield" className="getit-window" onClose={onClose} sub="This site is a preview, so it can't make anything itself. The studio on your own computer does, for free."><Versions /></Sheet>;
