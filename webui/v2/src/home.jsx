// The home page: every part is a full-width scene of our own pictures, and every button does the real thing.
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { shortGpu } from "../../src/api";
import { useStore } from "../../src/store";
import { ACCEPT } from "../../src/tools";
import { at, CLIPS, film, LOOKS, pic, REELS, sound, TILES } from "./clips";
import { GetSection } from "./get";
import { setLight } from "./light";
import { appsHere, auto, factsOf, kindOf, localModels, readiness, titleOf, wait } from "./logic";
import { TIMES } from "./numbers";
import { QuickSettings } from "./quick";
import { REPO, SITE } from "./site";
import { Clock, Icon, LazyClip, Loop, Pick, player, still, useCalm, usePlayer, Wave } from "./ui";

// ------------------------------------------------------------------ first screen: change the channel, the room follows
const STAY = 9000;
const MODES = [["video", "Video", "film"], ["image", "Picture", "image"], ["sound", "Sound", "volume"]];
const START = { video: ["video", "t2v"], image: ["image", "t2i"] };
const WITH_PHOTO = { video: ["video", "i2v"], image: ["edit", "edit"] };      // what the same words do once a photo is added
const SOUNDS = { song: "vinyl", sfx: "storm", voice: "mic" };
const MORE = [["lipsync", "avatar", "Make a photo talk", "mouth"], ["motion", "motion", "Copy a move", "run"], ["video", "flf2v", "First and last photo", "frames"], ["edit", "cutout", "Cut out a photo", "cut"], ["upscale", "image", "Make it sharper", "sparkle"]];
const PC = "on a 12 GB RTX 5070";
const madeBy = (c) => (/ on |Two takes/.test(c.by) ? c.by : `${c.by}, ${PC}`);

function Screen({ id, first, loud, onScreen }) {
  const c = CLIPS[id], ref = useRef(null), calm = useCalm();
  useEffect(() => {
    if (!c.clip) return;
    if (calm || !onScreen) ref.current.pause(); else ref.current.play().catch(() => {});
  }, [c, calm, onScreen]);
  const p = { className: first ? undefined : "in", style: { "--at": c.at || "50% 50%" } };
  return c.clip ? <video ref={ref} {...p} src={film(id)} poster={pic(id)} muted={!loud} loop playsInline tabIndex={-1} /> : <img {...p} src={pic(id)} alt="" />;
}

function Hero() {
  const { state, openTool, resolve, howLong, upload, clearSlot } = useStore();
  const calm = useCalm();
  const [mode, setMode] = useState("video");
  const [photo, setPhoto] = useState(null);          // the kind a photo was added for: "video" or "image"
  const file = useRef(null);
  const [layers, setLayers] = useState([{ id: "tiger", n: 0 }]);
  const [text, setText] = useState(CLIPS.tiger.words);
  const [edited, setEdited] = useState(false);
  const [held, setHeld] = useState(still.matches);
  const [loud, setLoud] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const p = usePlayer();
  const id = layers.at(-1).id, c = CLIPS[id];
  const hero = useRef(null), words = useRef(null), strip = useRef(null), typing = useRef(0), start = useRef(0), swipe = useRef(null);
  const hearing = c.audio ? p.owner === "hero" && p.on : loud && !(p.on && p.owner !== "hero");

  useEffect(() => { setLight(c); }, [c]);
  useEffect(() => () => { clearInterval(typing.current); player.stop("hero"); }, []);

  const type = (t) => {
    clearInterval(typing.current);
    if (still.matches) { setText(t); return; }
    let i = 0;
    const step = Math.max(3, Math.ceil(t.length / 34));
    typing.current = setInterval(() => { i += step; setText(t.slice(0, i)); if (i >= t.length) clearInterval(typing.current); }, 22);
  };
  const show = (next, byHand) => {
    if (next === id) return;
    start.current = 0;
    setLayers((l) => [l.at(-1), { id: next, n: l.at(-1).n + 1 }]);
    if (!edited || byHand) { setEdited(false); type(CLIPS[next].words); }
    if (CLIPS[next].audio && hearing) player.play(sound(CLIPS[next].audio), "hero"); else player.stop("hero");
  };
  const flip = (d, byHand) => { const r = REELS[mode]; show(r[(r.indexOf(id) + d + r.length) % r.length], byHand); };
  const pickMode = (m) => { if (m !== mode) { setMode(m); show(REELS[m][0], !edited || !text.trim()); } };      // your own words stay when you switch
  const hear = () => { if (c.audio) player.toggle(sound(c.audio), "hero"); else { player.pause(); setLoud(!hearing); } };

  // the bar under the small picture fills, then the next clip comes; it waits while the person reads, types or listens
  const tick = useEffectEvent((now, passed) => {
    const rest = held || calm || !onScreen || edited || hearing || document.hidden || document.activeElement === words.current || hero.current.querySelector('[aria-expanded="true"]');
    if (!start.current) start.current = now; else if (rest) start.current += passed;
    const k = Math.min(1, (now - start.current) / STAY);
    strip.current?.querySelector("[aria-current]")?.style.setProperty("--p", held || calm ? 1 : k);
    if (k >= 1 && !rest) flip(1);
  });
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now) => { tick(now, now - last); last = now; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const arrows = useEffectEvent((e) => {
    if (!onScreen || e.target.matches("textarea,input,button[role]") || e.target.closest(".pop") || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") flip(1, true);
    if (e.key === "ArrowLeft") flip(-1, true);
  });
  useEffect(() => {
    const key = (e) => arrows(e);
    addEventListener("keydown", key);
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.15 });
    io.observe(hero.current);
    return () => { removeEventListener("keydown", key); io.disconnect(); };
  }, []);

  const withPhoto = photo === mode, [tool, tab] = withPhoto ? WITH_PHOTO[mode] : c.makes || START[mode];
  const r = resolve(tool, tab), ready = r && readiness(state, r), n = Number(r?.s.params.count || 1);
  const secs = r && ready === "make" && r.s.backend === "local" ? howLong(r.o, r.mode, r.s.params) : null, pic1 = withPhoto && r?.s.previews?.image;
  const own = edited || withPhoto;
  const open = (start) => {
    const w = (own ? text : c.words).trim();
    if (start && !w) { words.current.focus(); return; }
    openTool(tool, { tab, ...(start || own ? { prompt: w } : {}) });      // our example words never replace yours, unless you press Make it
    if (start) auto.tool = tool;
  };
  const make = (e) => { e?.preventDefault(); open(true); };
  const addPhoto = async (f) => {
    if (!f || !WITH_PHOTO[mode] || !await upload(WITH_PHOTO[mode][0], "image", f)) return;
    clearInterval(typing.current);
    setPhoto(mode);
    if (!edited) { setText(""); setEdited(true); }
    requestAnimationFrame(() => words.current?.focus());      // after the new text is in place: focus on an untouched box brings our example back
  };
  const dropPhoto = () => { clearSlot(tool, "image"); setPhoto(null); if (!text.trim()) { setEdited(false); setText(c.words); } };
  const thing = tool === "voice" ? "voice" : tab === "sfx" ? "sound" : tool === "music" ? "song" : mode === "video" ? "clip" : "picture";
  const size = r?.o.download_gb ?? r?.o.needs?.disk;
  const says = { download: `${r?.o.name} is not on your PC yet: ${size} GB, one time.`, downloading: "This model is still downloading.", key: "This one needs your key first.", nodisk: "Not enough free disk space for this model.", off: "This model is too big for your PC. Pick another one." }[ready]
    || `${own ? `Makes a ${thing}` : thing === "voice" ? "The words this voice reads" : `The real words behind this ${thing}`}${secs ? `. About ${wait(secs * n)} ${SITE ? PC : "on your PC"}` : ""}.`;
  return (
    <section className="hero" ref={hero} aria-label="Type a scene"
             onPointerDown={(e) => { swipe.current = e.pointerType === "touch" && !e.target.closest("form,ul") ? e.clientX : null; }}
             onPointerUp={(e) => { if (swipe.current !== null && Math.abs(e.clientX - swipe.current) > 50) flip(e.clientX < swipe.current ? 1 : -1, true); swipe.current = null; }}>
      <div className="screen" aria-hidden="true">{layers.map((l, i) => <Screen key={l.n} id={l.id} first={l.n === 0} loud={hearing && i === layers.length - 1 && !!c.sound} onScreen={onScreen} />)}</div>
      <div className="hero-in">
        <h1>Type a scene. <span>Your PC films it.</span></h1>
        <p className="lede">Video, pictures, voices and music, made on your own computer. No credits, no subscription, no watermark.</p>
        <form className="composer" onSubmit={(e) => { if (e.target === e.currentTarget) make(e); else e.preventDefault(); }}
              onDragOver={(e) => { if (WITH_PHOTO[mode]) e.preventDefault(); }} onDrop={(e) => { if (WITH_PHOTO[mode]) { e.preventDefault(); addPhoto(e.dataTransfer.files[0]); } }}>
          <div className="modes" role="group" aria-label="What to make">
            {MODES.map(([k, l, ic]) => <button key={k} type="button" aria-pressed={k === mode} onClick={() => pickMode(k)}><Icon name={ic} size={20} />{l}</button>)}
          </div>
          {r && <QuickSettings tool={tool} r={r} kind={mode === "sound" ? tab === "tts" ? "voice" : tab : null} onKind={(k) => show(SOUNDS[k])} onAll={() => open(false)} />}
          <div className="words">
            {pic1 && <span className="mine"><img src={pic1.url} alt="Your photo" /><button type="button" aria-label="Remove the photo" title="Remove the photo" onClick={dropPhoto}><Icon name="x" size={14} /></button></span>}
            <label className="sr" htmlFor="words">Describe what you want to make</label>
            <textarea id="words" ref={words} rows={3} spellCheck={false} value={text} placeholder={withPhoto ? (mode === "video" ? "Say what moves in your photo and what the camera does." : "Say the one thing to change in your photo. Everything else stays.") : "Describe what you want to make."}
                      onFocus={() => { clearInterval(typing.current); if (!edited) { setText(c.words); requestAnimationFrame(() => words.current?.select()); } }}
                      onChange={(e) => { setEdited(true); setText(e.target.value); }}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) make(e); }} />
          </div>
          <div className="composer-end">
            {WITH_PHOTO[mode] && <button type="button" className="chip" onClick={() => file.current.click()}><Icon name={withPhoto ? "image" : "plus"} size={18} /><span>{withPhoto ? "Change photo" : "Add a photo"}</span></button>}
            <input ref={file} type="file" accept={ACCEPT.image} hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; addPhoto(f); }} />
            <p>{says}</p>
            <button className="btn lamp" type="submit">Make it<Icon name="arrowR" size={20} /></button>
          </div>
        </form>
        <ul className="starts" aria-label="More ways to start">{MORE.map(([t, b, l, ic]) => <li key={l}><button type="button" onClick={() => openTool(t, { tab: b })}><Icon name={ic} size={18} />{l}</button></li>)}</ul>
      </div>
      <div className="now">
        <p aria-live="polite"><strong>{c.name}</strong><span>{madeBy(c)}</span></p>
        <ul className="strip" ref={strip} aria-label="Scenes">
          {REELS[mode].map((k) => <li key={k}><button type="button" aria-label={CLIPS[k].name} aria-current={k === id || undefined} onClick={() => show(k, true)}><img src={pic(k)} alt="" /><i /></button></li>)}
        </ul>
        <div className="now-go">
          {(c.sound || c.audio) && <button className="round" type="button" aria-pressed={hearing} aria-label={hearing ? "Turn the sound off" : "Turn the sound on"} onClick={hear}><Icon name={hearing ? "volume" : "mute"} size={20} /></button>}
          <button className="round" type="button" aria-label={held ? "Change scenes by itself" : "Stop changing scenes"} onClick={() => { start.current = 0; setHeld(!held); }}><Icon name={held ? "play" : "pause"} size={20} /></button>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ 24 tools: one wall, the tile you point at opens up
const ORDER = Object.keys(TILES);
const SPLIT = { all: [6, 6, 6, 6], video: [4, 3], photo: [5, 5, 4], sound: [3] };
const TALL = { 4: undefined, 3: "clamp(260px,20.9vw,388px)", 2: "clamp(300px,31.3vw,582px)", 1: "clamp(320px,36vw,640px)" };

function Tile({ a }) {
  const { openTool } = useStore();
  const t = TILES[a.id];
  return (
    <a href={`#/${a.tool}`} className={a.best ? "" : "off"} style={t.at && { "--at": t.at }} aria-disabled={!a.best || undefined}
       onClick={(e) => { e.preventDefault(); if (a.best) openTool(a.tool, { tab: a.tab, preset: a.preset, prompt: a.prompt, model: a.model }); }}>
      {t.clip && a.best ? <Loop src={film(`t-${t.m}`)} poster={pic(t.m)} /> : <img className={t.clear ? "clear" : undefined} src={pic(t.m)} alt="" loading="lazy" />}
      {t.before && <figure><img src={pic(t.before)} alt="" loading="lazy" /><figcaption>Before</figcaption></figure>}
      <span>{a.name}<small>{a.best ? a.sub : <><Icon name="lock" size={14} />{a.why}</>}</small></span>
    </a>
  );
}

function Tools() {
  const { tabModels } = useStore();
  const [kind, setKind] = useState("all");
  const all = appsHere(tabModels).filter((a) => TILES[a.id]).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const list = all.filter((a) => kind === "all" || a.kind === kind);
  const split = SPLIT[kind].reduce((x, y) => x + y, 0) === list.length ? SPLIT[kind] : [Math.ceil(list.length / 2), Math.floor(list.length / 2)];
  return (
    <section className="tools" id="tools">
      <div className="band">
        <h2>One app.<br />Twenty-four tools.</h2>
        <Pick label="Show" value={kind} onPick={setKind} options={[["all", "Everything"], ["video", "Video"], ["photo", "Photos"], ["sound", "Sound"]]} />
      </div>
      <div className="tiles" key={kind}>
        {split.map((n, i) => { const from = split.slice(0, i).reduce((x, y) => x + y, 0); return (
          <div key={i} className="row" style={{ "--h": TALL[split.length] }}>{list.slice(from, from + n).map((a) => <Tile key={a.id} a={a} />)}</div>); })}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ photo looks: the same person twice
function Looks() {
  const { openTool, upload } = useStore();
  const [look, setLook] = useState("clay");
  const [shown, setShown] = useState([{ id: "clay", n: 0 }]);
  const list = useRef(null), file = useRef(null);
  const l = LOOKS[look];
  const choose = async (id, el) => {
    setLook(id);
    if (list.current.scrollWidth > list.current.clientWidth) list.current.scrollTo({ left: el.offsetLeft - 60, behavior: still.matches ? "auto" : "smooth" });
    await Promise.all([pic(`look-${id}-0`), pic(`look-${id}`)].map((src) => Object.assign(new Image(), { src }).decode().catch(() => {})));
    setShown((s) => (s.at(-1).id === id ? s : [s.at(-1), { id, n: s.at(-1).n + 1 }]));
  };
  const use = (f) => { if (f) { openTool("edit", { tab: "edit", prompt: l.words }); upload("edit", "image", f); } };
  const pair = (before) => shown.map((s) => <img key={s.n} className={`${before ? "" : "after"} ${s.n ? "come" : ""}`} src={pic(`look-${s.id}${before ? "-0" : ""}`)} alt={before ? "The photo before" : `${LOOKS[s.id].name}: the result`} />);
  return (
    <section className="looks" id="looks">
      <h2>Change one thing.<br />Keep the person.</h2>
      <div className="duo">
        <figure className="was">{pair(true)}<figcaption>Your photo</figcaption></figure>
        <figure className="now-is">{pair(false)}<figcaption>Homefield, about 40 seconds later</figcaption></figure>
        <div className="words">
          <p aria-live="polite">{l.words}</p>
          <button type="button" className="btn lamp" onClick={() => file.current.click()}>Try it on a photo<Icon name="upload" size={20} /></button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { use(e.target.files[0]); e.target.value = ""; }} />
        </div>
      </div>
      <ul className="looklist" ref={list} aria-label="Looks">
        {Object.entries(LOOKS).map(([id, x]) => <li key={id}><button type="button" aria-pressed={id === look} onClick={(e) => choose(id, e.currentTarget.parentElement)}><img src={pic(`s-look-${id}`)} alt="" loading="lazy" />{x.name}</button></li>)}
      </ul>
      <p className="fact">Made by FLUX.3 Image Klein {PC}. The people are AI-made too.</p>
    </section>
  );
}

// ------------------------------------------------------------------ restyle: one file holds both clips, so they never drift apart
function Restyle() {
  const { openTool } = useStore();
  const calm = useCalm(), quiet = useRef(calm);
  const sec = useRef(null), pin = useRef(null), vid = useRef(null), can = useRef(null), range = useRef(null), go = useRef(null);
  useEffect(() => { quiet.current = calm; if (calm) vid.current.pause(); else if (sec.current.dataset.on) vid.current.play().catch(() => {}); }, [calm]);
  useEffect(() => {
    const W = 1440, H = 768, g = can.current.getContext("2d"), rv = vid.current, rr = range.current, box = pin.current, el = sec.current, button = go.current;
    const [oldT, newT] = [...box.querySelectorAll(".side > div")], knob = box.querySelector(".bar"), ramp = (v) => Math.min(1, Math.max(0, v)).toFixed(2);
    const poster = Object.assign(new Image(), { src: pic("two-tigers") });
    let x = still.matches ? 47 : 90, goal = x, asked = x, on = false, raf = 0;
    const draw = () => {
      const b = box.getBoundingClientRect(), k = Math.max(b.width / W, b.height / H), vis = b.width / k, cut = Math.round((W - vis) * 0.457 + vis * x / 100), src = rv.readyState >= 2 ? rv : poster;
      if (src === poster && !(poster.complete && poster.naturalWidth)) return;
      g.drawImage(src, 0, 0, W, H, 0, 0, W, H);
      if (cut < W) g.drawImage(src, Math.max(0, cut), H, W - Math.max(0, cut), H, Math.max(0, cut), 0, W - Math.max(0, cut), H);
    };
    const put = () => {
      box.style.setProperty("--x", `${x.toFixed(2)}%`);
      newT.style.opacity = ramp((64 - x) / 16); oldT.style.opacity = ramp((x - 22) / 14); knob.style.opacity = ramp(x / 3);
      button.style.opacity = ramp((20 - x) / 12); button.inert = x > 14;
      if (document.activeElement !== rr) rr.value = x;
    };
    // a drag or a key press stays until the page really scrolls on
    const scrolled = () => {
      if (still.matches) return;
      const r = el.getBoundingClientRect(), p = -r.top / (r.height - innerHeight), next = 90 * (1 - Math.min(1, Math.max(0, (p - 0.06) / 0.8)));
      if (next !== asked) goal = asked = next;
    };
    const frame = () => {
      raf = 0;
      if (!on) return;
      const moving = Math.abs(goal - x) > 0.05;
      x = moving && !still.matches ? x + (goal - x) * 0.2 : goal;
      put(); draw();
      raf = requestAnimationFrame(frame);
    };
    const drag = () => { goal = +rr.value; };
    poster.onload = draw;
    rr.addEventListener("input", drag);
    addEventListener("scroll", scrolled, { passive: true });
    put(); rr.value = x;
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting; el.dataset.on = on ? "1" : ""; scrolled();
      if (on && !quiet.current) rv.play().catch(() => {}); else rv.pause();
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); on = false; rr.removeEventListener("input", drag); removeEventListener("scroll", scrolled); };
  }, []);
  return (
    <section className="restyle" id="restyle" ref={sec}>
      <div className="pin" ref={pin}>
        <video ref={vid} src={film("two-tigers")} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />
        <canvas ref={can} width={1440} height={768} role="img" aria-label="One clip of a walking tiger: real snow on the left, folded paper on the right" />
        <div className="side was-side"><div><h2>Same walk.</h2><p className="lede">Give it a clip and a few words. The movement stays.</p><p className="by">Snow, by MiniMax H3</p></div></div>
        <div className="side new-side"><div><h2>New world.</h2><p className="lede">Everything else changes, frame by frame.</p><p className="by">Paper, by Wan 2.2</p></div></div>
        <span className="bar" aria-hidden="true"><b><Icon name="swap" size={24} /></b></span>
        <input ref={range} type="range" min="0" max="100" defaultValue={90} aria-label="Slide between the snow tiger and the paper tiger" />
        <button ref={go} type="button" className="btn lamp pin-go" onClick={() => openTool("motion", { tab: "restyle", preset: "re-paper" })}>Restyle a clip of yours<Icon name="arrowR" size={20} /></button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ sound: the headline is the player
const TRACKS = [["voice", "It talks.", "mic", "mic", "70% 40%"], ["lofi", "It plays.", "vinyl", "vinyl", "50% 45%"], ["thunder", "It thunders.", "storm", "lighthouse", "50% 45%"]];

function Sound() {
  const { openTool } = useStore();
  const [sel, setSel] = useState(0);
  const p = usePlayer();
  const [file, , clip, back, pos] = TRACKS[sel], c = CLIPS[clip], url = sound(file);
  return (
    <section className="sound" id="sound" style={{ "--lamp": c.lamp }}>
      <div className="sbg" aria-hidden="true"><img key={back} src={pic(back)} alt="" loading="lazy" style={{ objectPosition: pos }} /></div>
      <h2 className="sr">Voices, music and sound effects</h2>
      <ul className="says">
        {TRACKS.map(([f, name], i) => { const u = sound(f), on = p.owner === u && p.on; return (
          <li key={f} className={`track ${i === sel ? "sel" : ""}`}><button type="button" aria-label={`${on ? "Pause" : "Play"}: ${name}`} onClick={() => { setSel(i); player.toggle(u); }}><b><Icon name={on ? "pause" : "play"} size={30} /></b><span>{name}</span></button></li>); })}
      </ul>
      <Wave url={url} name={file} />
      <div className="sinfo">
        <p><strong>{c.by}</strong><span>{file === "voice" ? "It reads" : "Made from the words"} “{c.words}”</span></p>
        <div className="sgo"><Clock url={url} name={file} /><button type="button" className="btn line" onClick={() => openTool(c.makes[0], { tab: c.makes[1], prompt: c.words })}>Make one like this<Icon name="arrowR" size={20} /></button></div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ the reel: our pictures with their words, or everything you made
const OURS = [["astronaut", 1.6], ["gold", 0.75], ["bicycle", 1], ["rain", 0.75], ["boat", 1.6], ["fox", 1], ["nook", 1], ["greenhouse", 1]];

function Reel() {
  const { jobList, jobAction, openTool, setModal } = useStore();
  const mine = SITE ? [] : jobList.filter((j) => j.status === "done" && kindOf(j) !== "audio").slice(0, 16);
  const [who, setWho] = useState("ours");
  const box = useRef(null);
  const [ends, setEnds] = useState([true, false]);
  const check = useCallback(() => { const f = box.current; setEnds((e) => { const n = [f.scrollLeft < 8, f.scrollLeft > f.scrollWidth - f.clientWidth - 8]; return n[0] === e[0] && n[1] === e[1] ? e : n; }); }, []);
  useLayoutEffect(() => { box.current.scrollLeft = 0; }, [who]);
  useEffect(() => { const ro = new ResizeObserver(check); ro.observe(box.current); return () => ro.disconnect(); }, [check]);
  const nudge = (d) => box.current.scrollBy({ left: d * box.current.clientWidth * 0.7, behavior: still.matches ? "auto" : "smooth" });
  const use = (id) => openTool(CLIPS[id].clip ? "video" : "image", { tab: CLIPS[id].clip ? "t2v" : "t2i", prompt: CLIPS[id].words });
  const ids = mine.map((j) => j.id);
  return (
    <section className="reel" id="gallery">
      <div className="band">
        <h2>{who === "ours" ? <>Like one?<br />Take its words.</> : <>Made by you,<br />on this PC.</>}</h2>
        <div className="arrows">
          {mine.length > 0 && <Pick label="Whose pictures" value={who} onPick={setWho} options={[["ours", "Examples"], ["mine", "Yours"]]} />}
          <button className="round" type="button" aria-label="Earlier pictures" disabled={ends[0]} onClick={() => nudge(-1)}><Icon name="arrowL" size={20} /></button><button className="round" type="button" aria-label="More pictures" disabled={ends[1]} onClick={() => nudge(1)}><Icon name="arrowR" size={20} /></button>
        </div>
      </div>
      <ul className="film" ref={box} tabIndex={0} onScroll={check} aria-label={who === "ours" ? "Pictures and clips made with Homefield" : "Your newest results"}>
        {who === "ours" ? OURS.map(([id, r]) => { const c = CLIPS[id]; return (
          <li key={id} style={{ "--r": r }}>
            <button type="button" className="shot" tabIndex={-1} aria-hidden="true" onClick={() => use(id)}>{c.clip ? <Loop src={film(id)} poster={pic(id)} /> : <img src={pic(id)} alt="" loading="lazy" />}</button>
            <h3>{c.name}</h3><p>{c.words}</p><p className="fact">{c.by}</p><button type="button" className="use" onClick={() => use(id)}>Use these words<Icon name="arrowR" size={20} /></button>
          </li>); })
          : mine.map((j) => { const out = j.outputs[0], [w, h] = (j.params?.aspect || (kindOf(j) === "video" ? "16:9" : "1:1")).split(":").map(Number); return (
          <li key={j.id} style={{ "--r": Math.min(1.78, Math.max(0.6, w / h)) }}>
            <button type="button" className="shot" aria-label={`Open ${titleOf(j)}`} onClick={() => setModal({ type: "viewer", id: j.id, list: ids })}>{out.kind === "video" ? <LazyClip src={out.url} /> : <img src={out.url} alt="" loading="lazy" />}</button>
            <h3>{titleOf(j)}</h3><p className="fact">{[j.model_name, ...factsOf(j).slice(0, 2)].join(", ")}</p><button type="button" className="use" onClick={() => jobAction(j, "reuse")}>Use these settings<Icon name="arrowR" size={20} /></button>
          </li>); })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ your PC, as a video editor's timeline
const BLOCK = ["mic", "cut", "food", "fashion", "look-outfit", "tiger", "astronaut", "vinyl", "anchor", "dance", "whale"];

function WillItRun() {
  const { state, setModal } = useStore();
  const m = state.machine, card = m.runtime !== "cpu";
  const own = !card || m.vram_gb < 5.5 ? 0 : m.vram_gb < 7.5 ? 6 : m.vram_gb < 11 ? 8 : 12;
  const [gb, setGb] = useState(own);
  const note = !gb ? "You need a free Kaggle account with a verified phone number."
    : gb === 12 ? "Each block is as long as the job took on our PC: an RTX 5070 with 12 GB and 32 GB of normal memory. MiniMax H3 makes a picture more than twice as big here as on a smaller card, so it takes longer."
      : `Measured on our 12 GB card held to ${gb} GB. A real ${gb} GB card can be slower, and a model may still not fit. MiniMax H3 makes a smaller picture here than on 12 GB, so it is done sooner.`;
  return (
    <section className="pc" id="pc">
      <div className="pc-top">
        <h2>{SITE ? <>What can<br />your PC do?</> : card ? <>Your {shortGpu(m.name)}<br />and the clock.</> : "What runs without a graphics card?"}</h2>
        <Pick label="Graphics card memory" value={gb} onPick={setGb} options={[[6, "6 GB"], [8, "8 GB"], [12, "12 GB"], [0, "No card"]]} />
        <p className="fact">{gb === own && card && !SITE ? `Your card has ${Math.round(m.vram_gb)} GB. ` : ""}{note} <button type="button" className="link" onClick={() => setModal({ type: "memory" })}>See every measurement</button></p>
      </div>
      <div className="line" aria-live="polite">
        {!gb ? <div className="kaggle"><p>Voices still run on your own computer. A short line takes a few seconds.</p><p>Pictures, photo edits, video, moves, music and sound effects can run on Kaggle&apos;s free graphics cards. You get about 30 hours a week.</p><p>The first run takes 10 to 20 minutes. Kaggle can also have a queue, and then you wait longer.</p></div>
          : <>
            <div className="ruler" style={{ "--full": `${34 + 58 * TIMES.length}px` }} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((t) => <span key={t} style={{ "--t": t }}>{t ? `${t} min` : "Start"}</span>)}</div>
            {TIMES.map((t, n) => { const s = t.s[gb]; return (
              <div key={t.job} className={`time ${s ? "" : "no"}`}><b>{t.job}<small>{t.by}{t.size?.[gb] && `, ${t.size[gb]}`}</small></b><div className="lane"><i style={{ "--pic": `url(${new URL(at(`s-${BLOCK[n]}.webp`), document.baseURI)})`, "--w": s ? (s / 360).toFixed(4) : 0 }} /><output>{s ? wait(s) : `Needs more than ${gb} GB`}</output></div></div>); })}
          </>}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ this computer
function Here() {
  const { state, go, setModal, toolOptions } = useStore();
  const m = state.machine, models = localModels(toolOptions).filter((x) => x.o.installed).length, card = m.runtime !== "cpu";
  return (
    <section className="get" id="here">
      <img src={pic("house")} alt="A small concrete house by the sea at dusk with its lights on" loading="lazy" />
      <div className="get-top">
        <h2>It lives here.</h2>
        <p className="lede">Nothing leaves this computer unless you choose Kaggle or a paid key.</p>
        <div className="get-go"><button className="btn lamp" type="button" onClick={() => go("video")}>Make something<Icon name="arrowR" size={20} /></button><button className="btn line" type="button" onClick={() => go("models")}>See all models</button></div>
      </div>
      <ul className="facts">
        <li><strong>{card ? shortGpu(m.name) : "No graphics card"}</strong><span>{card ? `${Math.round(m.vram_gb)} GB of graphics memory and ${Math.round(m.ram_gb)} GB of normal memory. ` : `${Math.round(m.ram_gb)} GB of memory. `}{state.engine.running ? "The engine is running." : state.engine.installed ? "The engine starts with your first job." : "The engine is not installed yet."}</span></li>
        <li><strong>{models} {models === 1 ? "model" : "models"} ready</strong><span>{Math.round(state.disk_free)} GB free on this disk. You download a model once, then it works offline.</span></li>
        <li><strong>{state.kaggle.configured ? "Kaggle is connected" : "Kaggle is not connected"}</strong><span>{state.kaggle.configured ? "About 30 free hours a week on a graphics card in the cloud." : <>Free graphics cards in the cloud, about 30 hours a week. <button type="button" className="link" onClick={() => setModal({ type: "settings", focus: "KAGGLE_API_TOKEN" })}>Connect it</button></>}</span></li>
      </ul>
    </section>
  );
}

export function Home() {
  const { state } = useStore();
  return <>
    <Hero /><Tools /><Looks /><Restyle /><Sound /><Reel /><WillItRun />{SITE ? <GetSection /> : <Here />}
    <footer className="foot">
      <p>Homefield is free and open source, and not affiliated with any AI video company or model maker. <a href={REPO} target="_blank" rel="noopener noreferrer">See it on GitHub</a></p>
      <p>Clips by MiniMax H3 are powered by MiniMax H3. It is not licensed in the US, EU, UK or South Korea, so Homefield hides the model there.</p>
      {SITE ? <p>Homefield {state.version}. On this preview, the words you type and the files you add stay in your browser. <a href={`${REPO}/releases`} target="_blank" rel="noopener noreferrer">All versions</a></p>
        : <p>Homefield {state.version}. The first design is still here, with the same results and keys. <a href="/v1">Open the first design</a></p>}
    </footer>
  </>;
}
