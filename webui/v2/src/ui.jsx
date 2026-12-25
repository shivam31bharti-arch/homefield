// Small shared pieces: moving pictures that rest while the graphics card works, menus, sheets, sound.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon as Base } from "../../src/icons";
import { useStore } from "../../src/store";
import { mmss } from "./logic";
import { PEAKS } from "./numbers";

// The icons of the first design, plus the few that only v2 needs.
const MORE = {
  arrowL: <path d="M19 12H5M11 6l-6 6 6 6" />,
  mute: <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5" />,
  sliders: <><path d="M4 8h9M19 8h1M4 16h1M11 16h9" /><circle cx="16" cy="8" r="2.6" /><circle cx="8" cy="16" r="2.6" /></>,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
  wide: <rect x="3" y="6.5" width="18" height="11" rx="2.5" />, cinema: <rect x="2.5" y="8" width="19" height="8" rx="2" />, square: <rect x="5" y="5" width="14" height="14" rx="2.5" />,
};
export function Icon({ name, size = 18, className = "" }) {
  return MORE[name] ? <svg className={`ic ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{MORE[name]}</svg> : <Base name={name} size={size} className={className} />;
}
// The mark: a house with its light on. The window takes the colour of whatever is on screen.
export function House({ size = 27 }) {
  return <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true"><path fill="currentColor" d="M16 2 2 12.6V27a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V12.6z" /><rect className="lit" x="8" y="14.5" width="16" height="10" rx="1.8" /></svg>;
}
export const still = matchMedia("(prefers-reduced-motion: reduce)");

// Moving decoration costs graphics memory and time. While a job runs on this PC (or the user asked their system for
// less movement) every decorative clip stands still.
export function useCalm() {
  const { jobList } = useStore();
  const less = useSyncExternalStore((f) => { still.addEventListener("change", f); return () => still.removeEventListener("change", f); }, () => still.matches);
  return less || jobList.some((j) => j.status === "running" && j.backend === "local");
}

export function Loop({ src, poster, preload = "none", className, style, label, margin = "0px" }) {
  const ref = useRef(null);
  const calm = useCalm();
  useEffect(() => {
    const v = ref.current;
    if (calm) { v.pause(); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { rootMargin: margin });
    io.observe(v);
    return () => io.disconnect();
  }, [calm, src, margin]);
  return <video ref={ref} src={src} poster={poster} preload={preload} className={className} style={style} aria-label={label} aria-hidden={label ? undefined : true} tabIndex={-1} muted loop playsInline />;
}

// A clip without a poster (the user's own): loaded only when it is near the screen, plays while pointed at.
export function LazyClip({ src, className }) {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return <video ref={ref} className={className} src={near ? `${src}#t=0.4` : undefined} preload="metadata" muted loop playsInline tabIndex={-1} aria-hidden="true"
                onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} />;
}

export function Pick({ value, options, onPick, label, className = "" }) {
  return <div className={`pick ${className}`} role="group" aria-label={label}>
    {options.map(([v, l, off]) => <button key={v} type="button" aria-pressed={v === value} disabled={!!off} title={typeof off === "string" ? off : undefined} onClick={() => onPick(v)}>{off && <Icon name="lock" size={15} />}{l}</button>)}</div>;
}

// ------------------------------------------------------------------ a button that opens a menu right beside it
const Inside = ({ make, close }) => (typeof make === "function" ? make(close) : make);
// `end`: the window lines up with the right side of its button.
export function Menu({ icon, label, name, wide, children, className = "", chevron = true, lit, end }) {
  const [box, setBox] = useState(null);      // where the menu is drawn while it is open: the page, or the window the button is in
  const pop = useRef(null), btn = useRef(null), id = useId();
  const close = useCallback((back = true) => { setBox(null); if (back) btn.current?.focus(); }, []);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!box) return undefined;
    const place = () => {
      const r = btn.current.getBoundingClientRect(), w = pop.current.offsetWidth, h = pop.current.scrollHeight + 2;
      // On the home page the box is in the middle: its menus open above it, but never over the bar at the top.
      const bar = btn.current.closest(".hero") ? Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom || 0) : 0;
      const above = r.top - bar - 22, below = innerHeight - r.bottom - 22, up = above > below;
      const max = Math.min(h, up ? above : below);
      setPos({ left: Math.max(12, Math.min(end ? r.right - w : r.left, document.documentElement.clientWidth - w - 12)), top: up ? r.top - max - 10 : r.bottom + 10, maxHeight: up ? above : below });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(pop.current);
    for (const el of pop.current.children) ro.observe(el);
    addEventListener("resize", place);
    return () => { ro.disconnect(); removeEventListener("resize", place); };
  }, [box, end]);
  useEffect(() => {
    if (!box) return undefined;
    (pop.current.querySelector('[aria-checked="true"]') || pop.current.querySelector("input,button:not(:disabled)"))?.focus({ preventScroll: true });
    const down = (e) => { if (!pop.current?.contains(e.target) && !btn.current?.contains(e.target)) close(false); };
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!d || !pop.current?.contains(document.activeElement) || document.activeElement.matches("textarea,input[type=number]")) return;
      e.preventDefault();
      const all = [...pop.current.querySelectorAll("button:not(:disabled),input")];
      all[(all.indexOf(document.activeElement) + d + all.length) % all.length]?.focus();
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key, true); };
  }, [box, close]);
  return <>
    <button ref={btn} type="button" className={`chip ${lit ? "lit" : ""} ${className}`} aria-haspopup="true" aria-expanded={!!box} aria-controls={box ? id : undefined} aria-label={name ? `${name}: ${label}` : undefined} title={name}
            onClick={() => (box ? close() : setBox(btn.current.closest("dialog") || document.body))}>
      {icon && <Icon name={icon} size={18} />}<span>{label}</span>{chevron && <Icon name="chevD" size={15} />}
    </button>
    {box && createPortal(<div ref={pop} id={id} className={`pop ${wide ? `wide ${wide}` : ""}`} style={pos || { left: -9999, top: 0 }}><Inside make={children} close={close} /></div>, box)}
  </>;
}

// A menu with one choice: options = [{value, label, sub, icon, disabled}]
export function Choice({ icon, name, value, options, onPick, lit, none }) {
  const cur = options.find((o) => String(o.value) === String(value));
  return <Menu icon={cur?.icon || icon} name={name} label={cur && cur.value !== "" ? cur.short || cur.label : none || name} lit={lit}>
    {(close) => <div role="menu" aria-label={name}>{options.map((o) => { const on = String(o.value) === String(value); return (
      <button key={o.value} type="button" role="menuitemradio" aria-checked={on} disabled={o.disabled} onClick={() => { onPick(o.value); close(); }}>
        <Icon name={on ? "check" : o.icon || icon} size={18} /><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</button>); })}</div>}
  </Menu>;
}

// ------------------------------------------------------------------ sheets (native dialog: focus stays inside, Escape closes)
export function Dialog({ label, onClose, className = "", children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d.open) d.showModal();
    const first = d.querySelector("[data-focus]");      // opening the window puts the focus on its first button: the field that was asked for wins
    if (first) { first.focus(); first.scrollIntoView({ block: "center" }); }
    return () => d.close();      // closed before it leaves the page, so focus goes back
  }, []);
  return <dialog ref={ref} className={className} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>{children}</dialog>;
}
export function Sheet({ title, sub, onClose, className = "", children, foot }) {
  return <Dialog label={title} onClose={onClose} className={`sheet ${className}`}>
    <div className="sheet-in">
      <header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><button type="button" className="round" aria-label="Close" onClick={onClose}><Icon name="x" size={20} /></button></header>
      <div className="sheet-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </div>
  </Dialog>;
}

// ------------------------------------------------------------------ sound
// One player for the whole page, so two things never play at once.
const audio = new Audio();
let owner = null;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
["play", "pause", "ended", "loadedmetadata", "timeupdate"].forEach((e) => audio.addEventListener(e, tell));
export const player = {
  play(url, who) { if (audio.getAttribute("src") !== url) audio.src = url; owner = who || url; tell(); return audio.play().catch(() => {}); },
  pause() { audio.pause(); },
  stop(who) { if (!who || owner === who) audio.pause(); },
  toggle(url, who) { return owner === (who || url) && !audio.paused ? audio.pause() : player.play(url, who); },
  seek(url, k, who, secs) { const go = () => { const d = audio.duration || secs; if (Number.isFinite(d)) audio.currentTime = k * d; }; player.play(url, who).then(go); },
  audio,
};
let snap = {};
const read = () => { const n = { owner, on: !audio.paused, at: audio.currentTime, long: audio.duration }; if (n.owner !== snap.owner || n.on !== snap.on || n.at !== snap.at || !Object.is(n.long, snap.long)) snap = n; return snap; };
export const usePlayer = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, read);

// The shape of a sound: ours are stored, the user's are decoded once in the browser.
const cache = new Map();
function peaksOf(url, name) {
  if (name && PEAKS[name]) return Promise.resolve(PEAKS[name]);
  if (!cache.has(url)) cache.set(url, (async () => {
    const ctx = new AudioContext();
    try {
      const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()), d = buf.getChannelData(0), N = 180, step = Math.max(1, Math.floor(d.length / N));
      const p = Array.from({ length: N }, (_, i) => { let s = 0; const end = Math.min(d.length, (i + 1) * step); for (let k = i * step; k < end; k += 4) s += d[k] * d[k]; return Math.sqrt(s / (step / 4)); });
      const top = Math.max(...p) || 1;
      return { peaks: p.map((x) => x / top), s: buf.duration };
    } finally { ctx.close(); }
  })().catch(() => null));
  return cache.get(url);
}

export function Wave({ url, name, className = "" }) {
  const [w, setW] = useState(null);
  const p = usePlayer();
  const mine = p.owner === url;
  useEffect(() => { let live = true; peaksOf(url, name).then((x) => live && setW(x)); return () => { live = false; }; }, [url, name]);
  const peaks = w?.peaks || Array(120).fill(0.03);
  const d = peaks.map((v, i) => { const h = Math.max(2, v * 96); return `M${i * 4 + 1.5} ${50 - h / 2}v${h}`; }).join("");
  const svg = (c) => <svg className={c} viewBox={`0 0 ${peaks.length * 4} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>;
  const long = w?.s || (mine ? p.long : 0) || 0;
  return <div className={`wave ${className}`} style={{ "--p": `${mine && long ? Math.min(100, 100 * p.at / long) : 0}%` }}
              onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); player.seek(url, (e.clientX - r.left) / r.width, url, long); }}>{svg("w-base")}{svg("w-done")}</div>;
}

export function Clock({ url, name }) {
  const p = usePlayer(), mine = p.owner === url, long = PEAKS[name]?.s || (mine ? p.long : NaN);
  return <span className="clock">{mmss(mine ? p.at : 0)}{Number.isFinite(long) ? ` / ${mmss(long)}` : ""}</span>;
}

// A number that ticks each second, for "about 2 min left".
export function useNow(on) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => setNow(Date.now() / 1000), 1000); return () => clearInterval(t); }, [on]);
  return now;
}
// Seconds left for a running job, from what this PC measured before. null = never measured.
export function useLeft(j) {
  const { toolOptions, howLong } = useStore();
  const now = useNow(!!j && j.status === "running");
  if (!j || j.status !== "running" || j.backend !== "local" || !j.started) return null;
  const o = toolOptions(j.tool).find((x) => x.id === j.model), secs = howLong(o, o?.modes.find((m) => m.id === j.mode), j.params);
  return secs ? Math.max(0, secs - (now - j.started)) : null;
}
