// One-click app cards: the grid on the home page, and a row of the edit apps on the Edit page.
import { useLayoutEffect, useRef, useState } from "react";
import { APP_KINDS, APPS } from "./apps";
import { Icon } from "./icons";
import { ArtMedia, artOf } from "./showcase";
import { useStore } from "./store";
import { TABS } from "./tools";

// Every app says whether it works on this computer before you click it.
function useApps(keep) {
  const { castModel, state, tabModels } = useStore();
  return APPS.filter(keep).map((a) => {
    if (a.tool === "film") return { ...a, best: state.helpers?.film, why: state.helpers?.film ? "" : "needs the engine" };
    if (a.cast) return { ...a, best: state.helpers?.character || castModel, why: state.helpers?.character || castModel ? "" : "needs a model that edits photos" };
    const list = tabModels(a.tool, TABS[a.tool].find((t) => t.id === a.tab)).filter((x) => x.o.backend === "local");
    const best = list.find((x) => ["ready", "download", "kaggle"].includes(x.st));
    return { ...a, best, why: best ? "" : list.find((x) => x.st === "locked")?.o.why_not || "needs free disk space" };
  }).sort((a, b) => !a.best - !b.best);
}

function AppCard({ a, span = 1 }) {
  const { chars, openTool, patchSel, setModal } = useStore();
  const open = () => {
    openTool(a.tool, { tab: a.tab, preset: a.preset, prompt: a.prompt, model: a.model, typed: a.typed, params: a.cast && chars[0] ? { character: chars[0].id } : undefined });
    if (a.cast && !chars.length) setModal({ type: "character", pick: (id) => patchSel(a.tool, (x) => { x.params.character = id; }, a.tab) });
  };
  return (
    <button className={`app ${a.best ? "" : "off"} ${span > 1 ? "x2" : ""}`} style={span > 1 ? { gridColumn: `span ${span}` } : undefined} disabled={!a.best} title={a.why || a.sub} onClick={open}>
      <span className="app-art" style={a.at && { "--at": a.at }}><ArtMedia art={artOf(a.art, a.clip)} /></span>
      {a.before && a.best && <span className="app-before"><ArtMedia art={artOf(`${a.art}-before`)} /><i>{a.tag || "Before"}</i></span>}
      {(a.hot || a.isNew) && a.best && <span className={`new ${a.hot ? "hot" : ""}`}>{a.hot ? "Our pick" : "New"}</span>}
      {!a.best && <span className="app-lock"><Icon name="lock" size={12} />{a.why}</span>}
      <span className="app-cap"><b>{a.name}</b><small>{a.sub}</small></span>
    </button>
  );
}

// How many columns the grid has right now
function useColumns() {
  const ref = useRef(null);
  const [n, setN] = useState(0);
  useLayoutEffect(() => {
    const count = () => setN(getComputedStyle(ref.current).gridTemplateColumns.split(" ").length);
    count();
    const ro = new ResizeObserver(count);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, n];
}

export function AppGrid() {
  const [kind, setKind] = useState("all");
  const [grid, cols] = useColumns();
  const cards = useApps((a) => kind === "all" || a.kind === kind);
  // The last row has no holes: as many cards as there are empty places get double width, the ones with a wide picture first.
  // A category with fewer cards than columns shares the row out between them.
  const few = cards.length < cols, room = cols > 1 && !few ? (cols - (cards.length % cols)) % cols : 0;
  const wide = new Set([...cards].sort((a, b) => !!b.wide - !!a.wide || !a.best - !b.best).slice(0, room).map((a) => a.id));
  return (
    <>
      <div className="sec-head"><h2>One-click apps</h2>
        <div className="pill-tabs">{APP_KINDS.map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div></div>
      <div className="apps" ref={grid}>{cards.map((a, i) => <AppCard key={a.id} a={a} span={few ? Math.floor(cols / cards.length) + (i < cols % cards.length) : wide.has(a.id) ? 2 : 1} />)}</div>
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
