// One-click app cards: the grid on the home page, and a row of the edit apps on the Edit page.
import { useState } from "react";
import { APP_KINDS, APPS } from "./apps";
import { Icon } from "./icons";
import { ArtMedia, artOf } from "./showcase";
import { useStore } from "./store";
import { TABS } from "./tools";

// Every app says whether it works on this computer before you click it.
function useApps(keep) {
  const { tabModels } = useStore();
  return APPS.filter(keep).map((a) => {
    const list = tabModels(a.tool, TABS[a.tool].find((t) => t.id === a.tab)).filter((x) => x.o.backend === "local");
    const best = list.find((x) => ["ready", "download", "kaggle"].includes(x.st));
    return { ...a, best, why: best ? "" : list.find((x) => x.st === "locked")?.o.why_not || "needs free disk space" };
  }).sort((a, b) => !a.best - !b.best);
}

function AppCard({ a }) {
  const { openTool } = useStore();
  return (
    <button className={`app ${a.best ? "" : "off"}`} disabled={!a.best} title={a.why || a.sub}
            onClick={() => openTool(a.tool, { tab: a.tab, preset: a.preset, prompt: a.prompt, model: a.model })}>
      <span className="app-art" style={a.at && { "--at": a.at }}><ArtMedia art={artOf(a.art, a.clip)} /></span>
      {a.before && a.best && <span className="app-before"><ArtMedia art={artOf(`${a.art}-before`)} /><i>Before</i></span>}
      {(a.hot || a.isNew) && a.best && <span className={`new ${a.hot ? "hot" : ""}`}>{a.hot ? "Our pick" : "New"}</span>}
      {!a.best && <span className="app-lock"><Icon name="lock" size={12} />{a.why}</span>}
      <span className="app-cap"><b>{a.name}</b><small>{a.sub}</small></span>
    </button>
  );
}

export function AppGrid() {
  const [kind, setKind] = useState("all");
  const cards = useApps((a) => kind === "all" || a.kind === kind);
  return (
    <>
      <div className="sec-head"><h2>One-click apps</h2>
        <div className="pill-tabs">{APP_KINDS.map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div></div>
      <div className="apps">{cards.map((a) => <AppCard key={a.id} a={a} />)}</div>
    </>
  );
}

export function AppRow({ tool }) {
  const cards = useApps((a) => a.tool === tool);
  return (
    <>
      <div className="sec-head tight"><h2>Try one</h2><span className="dim">Click a card, add your photo, press Generate.</span></div>
      <div className="apps row">{cards.map((a) => <AppCard key={a.id} a={a} />)}</div>
    </>
  );
}
