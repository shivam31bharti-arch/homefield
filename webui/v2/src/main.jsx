// Homefield v2: the new design. It shares the engine, the jobs and all the logic (../../src/store.jsx) with the first design.
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./base.css";
import "./home.css";
import "./lower.css";
import "./create.css";
import "./pages.css";
import { StoreProvider, useStore } from "../../src/store";
import { Create } from "./create";
import { Home } from "./home";
import { Library } from "./library";
import { NAME, TOOL_ORDER, wait, working } from "./logic";
import { Models } from "./models";
import { Windows } from "./sheets";
import { PREVIEW, SITE } from "./site";
import { House, Icon, useLeft } from "./ui";

const PAGE = { explore: "home", assets: "library", models: "models" };

// What is being made right now, on every page.
function Running() {
  const { jobList } = useStore();
  const list = jobList.filter(working), j = list.find((x) => x.status === "running") || list.at(-1), left = useLeft(j);
  if (!j) return null;
  const pct = Math.round((j.progress || 0) * 100);
  return <a className="running" href={`#/${j.tool}`} style={{ "--p": `${pct}%` }} title={`${j.model_name}: ${j.message || "working"}`}>
    <span>{j.status === "queued" ? "Waiting" : `${pct}%`}{left != null && left > 3 && <em>, {wait(left)} left</em>}{list.length > 1 && ` +${list.length - 1}`}</span></a>;
}

function Top({ page }) {
  const { route, setModal } = useStore();
  const [solid, setSolid] = useState(false);
  const tabs = useRef(null);
  useEffect(() => { const f = () => setSolid(scrollY > 40); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, [page]);
  useEffect(() => { const a = tabs.current.querySelector("[aria-current]"); if (a) tabs.current.scrollTo({ left: a.offsetLeft - tabs.current.clientWidth / 2 + a.offsetWidth / 2 }); }, [route]);
  return <header className={`top ${solid ? "solid" : ""}`}>
    <a className="brand" href="#/explore" aria-label="Homefield, home page" onClick={() => { if (route === "explore") scrollTo({ top: 0 }); }}><House /><span>Homefield</span></a>
    <nav ref={tabs} className="tabs" aria-label="What to make">{TOOL_ORDER.map((t) => <a key={t} href={`#/${t}`} aria-current={t === route ? "page" : undefined}><Icon name={NAME[t].icon} size={20} />{NAME[t].tab}</a>)}</nav>
    <div className="top-end">
      <Running />
      <a href="#/assets" aria-label="Library" aria-current={route === "assets" ? "page" : undefined}><Icon name="grid" size={20} /><span>Library</span></a>
      <a href="#/models" aria-label="Models" aria-current={route === "models" ? "page" : undefined}><Icon name="layers" size={20} /><span>Models</span></a>
      {SITE ? <button type="button" className="getit" title="Get Homefield" onClick={() => setModal({ type: "get" })}><Icon name="down" size={20} /><span>Get it</span></button>
        : <button type="button" aria-label="Settings" title="Settings" onClick={() => setModal({ type: "settings" })}><Icon name="gear" size={20} /></button>}
    </div>
  </header>;
}

// Homefield was only tested on a 12 GB card: people with a smaller one see that first, until they close it.
function SmallCard() {
  const { state, setModal } = useStore();
  const key = `hf-small-card-${state.machine.vram_gb}`;
  const [off, setOff] = useState(() => localStorage.getItem(key) === "1");
  if (!state.machine.alert || off) return null;
  return <div className="alert" role="alert"><Icon name="info" size={20} /><p>{state.machine.alert} <button type="button" className="link" onClick={() => setModal({ type: "memory" })}>See what we measured</button></p>
    <button type="button" className="round" aria-label="Close this alert" onClick={() => { localStorage.setItem(key, "1"); setOff(true); }}><Icon name="x" size={18} /></button></div>;
}

// The online preview says what it is, until people close it.
function PreviewBar() {
  const { setModal } = useStore();
  const [off, setOff] = useState(() => sessionStorage.getItem("hf-preview-bar") === "1");
  if (off) return null;
  return <div className="alert" role="note"><Icon name="info" size={20} /><p>This is a preview of version 2, set up like our test PC. To make things for real, run it on your own computer. <button type="button" className="link" onClick={() => setModal({ type: "get" })}>Get Homefield</button></p>
    <button type="button" className="round" aria-label="Close this note" onClick={() => { sessionStorage.setItem("hf-preview-bar", "1"); setOff(true); }}><Icon name="x" size={18} /></button></div>;
}

// The shared code names the first design's button. Here it is called "Make it".
const say = (m) => (SITE && m.startsWith("Uploading ") ? "This file stays in your browser. Nothing is uploaded." : m.replace("then Generate.", "then press Make it.").replace("Type a prompt first.", "Type a few words first."));
const Notices = () => { const { toasts } = useStore(); return <div className="notices" role="status">{toasts.filter((t) => t.msg !== PREVIEW).map((t) => <p key={t.id} className={t.kind}>{t.kind && <Icon name={t.kind === "good" ? "check" : "info"} size={20} />}<span>{say(t.msg)}</span></p>)}</div>; };

function App() {
  const { state, cat, bootError, route } = useStore();
  const page = PAGE[route] || "create";
  useEffect(() => { document.title = page === "create" ? `${NAME[route].h} | Homefield` : { home: "Homefield: type a scene, your PC films it", library: "Your library | Homefield", models: "Models | Homefield" }[page]; }, [page, route]);
  if (bootError) return <main className="boot"><House size={54} /><h1>The studio is not answering</h1><p>Start it again with the Start Homefield file, then press the button.</p><p className="fact">{bootError}</p><button type="button" className="btn lamp" onClick={() => location.reload()}>Try again</button></main>;
  if (!state || !cat) return <main className="boot" aria-busy="true"><House size={54} /><p>Opening your studio</p></main>;
  return <div className={`app on-${page}`}>
    {SITE ? <PreviewBar /> : <SmallCard />}
    <Top page={page} />
    {page === "home" ? <main><Home /></main> : page === "library" ? <Library /> : page === "models" ? <Models /> : <Create key={route} tool={route} />}
    <Windows />
    <Notices />
  </div>;
}

createRoot(document.getElementById("root")).render(<StrictMode><StoreProvider><App /></StoreProvider></StrictMode>);
