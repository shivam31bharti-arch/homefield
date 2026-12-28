// Short film: put shots in a row, add a voice and music, get one video. New shots can be made right here.
import { useEffect, useRef, useState } from "react";
import { fmtSecs } from "./api";
import { CharacterChip } from "./characters";
import { LengthChip, ModelChip, QualityChip } from "./chips";
import { DownloadNote, FeedCard, GenerateButton, JobMedia, Seg } from "./components";
import { PromptTools } from "./help";
import { Icon } from "./icons";
import { SayBox } from "./say";
import { FILM_EXAMPLE, LoopVideo } from "./showcase";
import { FILM_SHAPES, MOST_SHOTS, useStore } from "./store";
import { SITE } from "./site";
import { Label, SideTabs } from "./studio";
import { sayTime } from "./tools";

const LONGEST = 300;       // seconds

// Plans to start from: the words of every shot, a voice-over and a music style. Nothing is made until you press the button.
const PLANS = [
  { ...FILM_EXAMPLE.plan },
  { name: "One quiet coffee", title: "One quiet coffee",
    say: "It starts with a sound. Then the smell. And then one quiet minute that belongs only to you.",
    style: "warm jazz trio, soft brushes, upright bass, slow, cosy",
    shots: ["Macro shot, dark coffee beans fall in slow motion into a steel grinder, warm side light, dust in the air. The camera moves in slowly. Sound: beans rattling, a grinder starts.",
            "Close-up, a thin golden-brown stream of espresso runs into a small glass cup on a dark wooden counter, steam rises, warm morning light from the left. The camera is still. Sound: a coffee machine humming.",
            "Macro shot from above, cold milk is poured into a glass of black coffee and blooms into slow white clouds, backlit by the sun. The camera moves in slowly. Sound: a soft pour.",
            "A steaming cup of coffee stands on a windowsill, rain runs down the window, a blurred green garden outside, soft grey daylight. The camera glides slowly to the right. Sound: quiet rain."] },
  { name: "The road to the sea", title: "The road to the sea",
    say: "We left before the sun was up. No plan, one full tank, and a road that goes all the way to the sea.",
    style: "indie folk, bright acoustic guitar, light drums, hopeful, open road",
    shots: ["Aerial shot, a small old white camper van drives along a winding mountain road at dawn, low clouds fill the valley below, long shadows. The camera follows from behind and above. Sound: wind, a distant engine.",
            "Close-up from the passenger seat, a hand rests on the open window of a moving camper van, fingers ride the wind, golden fields rush past in the morning sun. The camera shakes a little. Sound: wind, tyres on the road.",
            "Low shot from the roadside, a small white camper van passes fast and drives away along a straight road between tall pine trees, dust and leaves whirl up in the low sun. Sound: a van passing.",
            "Wide shot, a small white camper van parked on a grassy cliff above a bright blue sea at sunrise, waves break far below, two folding chairs beside it. The camera rises slowly. Sound: waves, seagulls."] },
];

const partsOf = (shot, jobs) => {
  const [kind, id, n] = shot.ref.split(":");
  const job = kind === "job" ? jobs.get(id) : null, out = job?.outputs?.[Number(n) || 0];
  return { job, gone: kind === "job" && !job, url: out?.url || (kind === "job" ? null : shot.url), kind: out?.kind || shot.kind || "video" };
};

// ------------------------------------------------------------------ one shot
function Shot({ shot, i, last, onSecs, drag }) {
  const { film, jobs, jobAction, patchFilm } = useStore();
  const { job, gone, url, kind } = partsOf(shot, jobs);
  const waiting = job && (job.status === "queued" || job.status === "running");
  const move = (to) => patchFilm((f) => { const l = [...f.shots]; l.splice(to, 0, l.splice(i, 1)[0]); return { shots: l }; });
  const remove = () => patchFilm((f) => ({ shots: f.shots.filter((x) => x.id !== shot.id) }));
  return (
    <li className={`shot ${drag.over === i ? "over" : ""}`} draggable onDragStart={(e) => { drag.start(i); e.dataTransfer.effectAllowed = "move"; }}
        onDragOver={(e) => { if (drag.from != null) { e.preventDefault(); drag.enter(i); } }} onDragEnd={drag.end}
        onDrop={(e) => { if (drag.from != null) { e.preventDefault(); drag.drop(i); } }}>
      <div className="shot-media" style={{ aspectRatio: film.aspect.replace(":", " / ") }}>
        {url ? (kind === "image" ? <img src={url} alt={shot.name || ""} draggable={false} />
          : <video src={url} muted loop playsInline preload="metadata" onLoadedMetadata={(e) => onSecs(shot.id, e.currentTarget.duration)}
                   onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} />)
          : job ? <JobMedia j={job} interactive={false} /> : <div className="state failed"><small>{gone ? "This result was deleted. Take the shot out." : "This file can't be shown."}</small></div>}
        <span className="shot-n">{i + 1}</span>
        <span className="shot-kind"><Icon name={kind === "image" ? "image" : "film"} size={12} /></span>
      </div>
      {shot.name && <small className="shot-name" title={shot.name}>{shot.name}</small>}
      <div className="shot-bar">
        <button type="button" className="ibtn" disabled={i === 0} aria-label={`Move shot ${i + 1} earlier`} title="Earlier" onClick={() => move(i - 1)}><Icon name="chevL" size={15} /></button>
        <button type="button" className="ibtn" disabled={last} aria-label={`Move shot ${i + 1} later`} title="Later" onClick={() => move(i + 1)}><Icon name="chev" size={15} /></button>
        {waiting && <button type="button" className="ibtn" aria-label={`Stop making shot ${i + 1}`} title={job.status === "queued" ? "Cancel" : "Stop"} onClick={() => { jobAction(job, "cancel"); remove(); }}><Icon name="x" size={15} /></button>}
        {!waiting && <button type="button" className="ibtn danger" aria-label={`Take shot ${i + 1} out`} title="Take it out of the film" onClick={remove}><Icon name="trash" size={14} /></button>}
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ make the next shot here
function NextShot() {
  const { addShots, film, patchFilm } = useStore();
  const [as, setAs] = useState("video");
  const tab = as === "video" ? "t2v" : "t2i";
  const text = film.next || "", plan = film.plan || [], at = plan.indexOf(text);
  const set = (v) => patchFilm({ next: v });
  if (film.shots.length >= MOST_SHOTS) return <div className="callout"><Icon name="reel" size={18} /><span>{MOST_SHOTS} shots is the most a film can have.</span></div>;
  const done = (jobs) => {
    addShots(jobs.map((j) => ({ ref: `job:${j.id}:0`, kind: as, name: text.slice(0, 80) })));
    patchFilm({ next: at >= 0 ? plan[at + 1] || "" : "" });
  };
  return (
    <div className="next-shot">
      <div className="next-head"><b>{film.shots.length ? `Describe shot ${film.shots.length + 1}` : "Describe the first shot"}</b>
        <Seg small value={as} onPick={setAs} options={[{ value: "video", label: "As a clip" }, { value: "image", label: "As a picture", title: "Much faster. It gets a slow zoom in the film." }]} /></div>
      {plan.length > 0 && <div className="plan-row"><span>Plan</span>{plan.map((p, i) => (
        <button key={i} type="button" className={p === text ? "on" : ""} title={p} aria-label={`Use the words of shot ${i + 1} of the plan`} onClick={() => set(p)}>{i + 1}</button>))}
        <button type="button" className="link" onClick={() => patchFilm({ plan: [] })}>Close the plan</button></div>}
      <div className="pbar">
        <div className="pbar-left">
          <div className="pbar-main"><textarea rows={3} value={text} placeholder="Who or what is in the shot, where, what moves, how the camera moves" aria-label="Words for the next shot" onChange={(e) => set(e.target.value)} /></div>
          <div className="pbar-chips"><ModelChip tool={as} tab={tab} />{as === "video" && <LengthChip tool={as} tab={tab} />}<QualityChip tool={as} tab={tab} />
            <CharacterChip tool={as} tab={tab} /><PromptTools tool={as} tab={tab} box={{ value: text, onChange: set }} /></div>
        </div>
        <GenerateButton tool={as} tab={tab} variant="bar" label="Make shot" job={{ prompt: text, aspect: film.aspect, count: 1 }} onDone={done} />
      </div>
      <DownloadNote tool={as} tab={tab} brief />
    </div>
  );
}

// ------------------------------------------------------------------ the left panel
function MusicFile() {
  const { film, jobList, patchFilm, sendFile } = useStore();
  const input = useRef(null);
  const mine = jobList.filter((j) => j.tool === "music" && j.status === "done" && j.outputs?.[0]).slice(0, 30);
  const add = async (f) => { const r = f && await sendFile(f, ["audio"]); if (r) patchFilm({ song: { ref: r.id, url: r.url, name: r.name } }); };
  const pick = (id) => { const j = mine.find((x) => x.id === id); if (j) patchFilm({ song: { ref: `job:${j.id}:0`, url: j.outputs[0].url, name: (j.params?.prompt || "My music").slice(0, 60) } }); };
  return (
    <div className="song">
      {film.song && <div className="song-on"><Icon name="music" size={15} /><span title={film.song.name}>{film.song.name}</span>
        <button type="button" className="ibtn" aria-label="Remove the music" title="Remove" onClick={() => patchFilm({ song: null })}><Icon name="x" size={14} /></button></div>}
      {film.song?.url && <audio controls src={film.song.url} preload="none" />}
      <button type="button" className="btn sm" onClick={() => input.current?.click()}><Icon name="upload" size={14} />{film.song ? "Another file" : "Choose a sound file"}</button>
      {mine.length > 0 && <div className="select"><select value="" aria-label="Music you made here" onChange={(e) => pick(e.target.value)}>
        <option value="">…or music you made here</option>{mine.map((j) => <option key={j.id} value={j.id}>{(j.params?.prompt || j.model_name).slice(0, 60)}</option>)}</select><Icon name="chevD" size={15} /></div>}
      <input ref={input} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; add(f); }} />
    </div>
  );
}

function MusicMissing() {
  const { download, state, toolOptions } = useStore();
  const o = toolOptions("music").find((x) => x.id === "ace-music-flash" && x.fits);
  if (state.helpers?.music) return null;
  if (!o) return <div className="note"><Icon name="music" size={14} />Music from words needs a graphics card. Your own music file works on every computer.</div>;
  const busy = state.downloads?.[o.id]?.status === "running";
  return (
    <div className="note"><Icon name="music" size={14} /><span>Music from words needs {o.name} ({o.download_gb ?? o.needs.disk} GB).{" "}
      <button type="button" className="link" disabled={busy} onClick={() => download(o)}>{busy ? "Downloading…" : "Download it"}</button></span></div>
  );
}

function FilmPanel({ secs, stills, onMade }) {
  const { film, makeFilm, newFilm, patchFilm, state } = useStore();
  const [busy, setBusy] = useState(false);
  const n = film.shots.length, here = state.helpers?.film;
  const say = film.say.trim() ? sayTime(film.say) + 1 : 0;
  const total = Math.max(secs, say);
  const make = async () => {
    setBusy(true);
    const jobs = await makeFilm();
    setBusy(false);
    if (jobs) onMade();
  };
  return (
    <aside className="side">
      <div className="side-scroll">
        <SideTabs tool="film" />
        <div className="fgroup"><Label right={n > 0 && <button type="button" className="link" onClick={() => { if (confirm("Start a new film? The shots stay in your results.")) newFilm(); }}>New film</button>}>Name</Label>
          <input className="inp" value={film.title} maxLength={120} placeholder="The night the sky turned green" aria-label="Name of the film" onChange={(e) => patchFilm({ title: e.target.value })} /></div>
        <div className="fgroup"><Label>Shape</Label><Seg value={film.aspect} onPick={(v) => patchFilm({ aspect: v })} options={FILM_SHAPES.map((v) => ({ value: v, label: v }))} /></div>
        <div className="fgroup"><Label>From shot to shot</Label><Seg value={film.join} onPick={(v) => patchFilm({ join: v })} options={[{ value: "cut", label: "Cut" }, { value: "fade", label: "Soft fade" }]} /></div>
        <div className="fgroup"><Label>Sound of the clips</Label><Seg value={film.sound ? "on" : "off"} onPick={(v) => patchFilm({ sound: v === "on" })} options={[{ value: "on", label: "Keep it" }, { value: "off", label: "Silent" }]} /></div>
        {stills > 0 && <div className="fgroup"><Label right={<span className="dim">{film.still}s</span>}>Each picture stays</Label>
          <input type="range" className="slide" min={2} max={12} value={film.still} aria-label="Seconds each picture stays" onChange={(e) => patchFilm({ still: Number(e.target.value) })} /></div>}
        <div className="fgroup"><Label>Voice-over</Label>
          <SayBox value={film.say} onChange={(v) => patchFilm({ say: v })} voice={film.say_voice} onVoice={(v) => patchFilm({ say_voice: v })} rows={4} optional
                  placeholder="What a voice tells over the film. Leave it empty for no voice." />
          {n > 0 && say > secs + 1 && <small className="hint">{stills ? "The voice is longer than your shots, so the pictures stay a little longer." : "The voice is longer than your shots: the last one stays on screen until it ends."}</small>}</div>
        <div className="fgroup"><Label>Music</Label>
          <Seg value={film.music} onPick={(v) => patchFilm({ music: v })} options={[{ value: "none", label: "None" }, { value: "words", label: "From words" }, { value: "file", label: "My file" }]} />
          {film.music === "words" && <div className="music-words"><input className="inp" value={film.style} maxLength={300} placeholder="soft piano and warm strings, slow, hopeful" aria-label="Describe the music" onChange={(e) => patchFilm({ style: e.target.value })} /><MusicMissing /></div>}
          {film.music === "file" && <MusicFile />}</div>
      </div>
      <div className="side-foot">
        <button type="button" className={`gen block ${here && n ? "" : "off"}`} disabled={!here || !n || busy} onClick={make}>
          <span className="gen-main">Make the film<Icon name="reel" size={17} /></span>
          <span className="gen-sub">{!here ? "needs the engine" : !n ? "add a shot first" : total > LONGEST ? "too long: 5 min is the most" : `${n} ${n === 1 ? "shot" : "shots"} · ${fmtSecs(Math.max(1, Math.round(total)))}`}</span></button>
      </div>
    </aside>
  );
}

// ------------------------------------------------------------------ choose results
export function ShotPicker() {
  const { addShots, film, jobList, setModal } = useStore();
  const [on, setOn] = useState([]);
  const list = jobList.filter((j) => j.status === "done" && j.tool !== "film")
    .flatMap((j) => (j.outputs || []).map((out, n) => ({ ref: `job:${j.id}:${n}`, url: out.url, kind: out.kind, name: (j.params?.prompt || j.params?.say || j.model_name || "").slice(0, 80) })))
    .filter((x) => x.kind === "video" || x.kind === "image");
  const room = MOST_SHOTS - film.shots.length;
  const toggle = (x) => setOn((l) => (l.some((y) => y.ref === x.ref) ? l.filter((y) => y.ref !== x.ref) : l.length < room ? [...l, x] : l));
  return (
    <div className="sheet shots" role="dialog" aria-modal="true" aria-label="Add from your results" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head"><div><h2>Add from your results</h2><p>Click them in the order you want. {room === 1 ? "One more shot fits." : `Up to ${room} more shots fit.`}</p></div>
        <button type="button" className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button></div>
      {list.length ? <div className="pick-grid">{list.slice(0, 120).map((x) => {
        const at = on.findIndex((y) => y.ref === x.ref);
        return <button key={x.ref} type="button" className={at >= 0 ? "on" : ""} aria-pressed={at >= 0} title={x.name} aria-label={x.name || "A result"} onClick={() => toggle(x)}>
          {x.kind === "image" ? <img src={x.url} alt="" loading="lazy" /> : <video src={x.url} muted playsInline preload="metadata" />}
          <span className="shot-kind"><Icon name={x.kind === "image" ? "image" : "film"} size={12} /></span>{at >= 0 && <span className="shot-n">{at + 1}</span>}</button>;
      })}</div> : <div className="callout"><Icon name="folder" size={18} /><span>No pictures or clips yet. Make one, or upload a file.</span></div>}
      <div className="sheet-foot"><button type="button" className="btn ghost" onClick={() => setModal(null)}>Cancel</button>
        <button type="button" className="btn accent" disabled={!on.length} onClick={() => { if (addShots(on)) setModal(null); }}>{on.length ? `Add ${on.length} ${on.length === 1 ? "shot" : "shots"}` : "Add"}</button></div>
    </div>
  );
}

// ------------------------------------------------------------------ the page
function Demo({ onPlan }) {
  return (
    <div className="film-demo">
      <div className="demo-media"><video src={FILM_EXAMPLE.film.url} poster={FILM_EXAMPLE.film.poster} controls playsInline preload="none" aria-label={FILM_EXAMPLE.plan.title} /></div>
      <div className="demo-text">
        <h1>Several shots. <em>One film.</em></h1>
        <p>Make clips and pictures, put them in a row, add a voice and music. This one was made here: one saved character, four shots, one typed text.</p>
        <ol className="demo-strip">{FILM_EXAMPLE.shots.map((a, i) => <li key={a.url}><LoopVideo src={a.url} poster={a.poster} label={`Shot ${i + 1}`} /><span className="shot-n">{i + 1}</span></li>)}</ol>
        <button type="button" className="btn accent" onClick={() => onPlan(PLANS[0])}><Icon name="wand" size={15} />Use this plan</button>
      </div>
    </div>
  );
}

export function FilmPage() {
  const { addShots, film, jobList, jobs, patchFilm, sendFile, setModal } = useStore();
  const [tab, setTab] = useState("board");
  const [known, setKnown] = useState({});      // seconds of the clips that were read
  const [from, setFrom] = useState(null);
  const [over, setOver] = useState(null);
  const input = useRef(null);
  const files = useRef(null);
  const made = SITE ? [] : jobList.filter((j) => j.tool === "film" && j.status !== "cancelled");
  const ids = made.filter((j) => j.status === "done").map((j) => j.id);
  const n = film.shots.length;
  const kinds = film.shots.map((x) => partsOf(x, jobs));
  const stills = kinds.filter((x) => x.kind === "image").length;
  const secs = film.shots.reduce((a, x, i) => a + (kinds[i].kind === "image" ? film.still : known[x.id] || Number(kinds[i].job?.params?.duration) || 5), 0) - (film.join === "fade" ? 0.5 * Math.max(0, n - 1) : 0);
  const onSecs = (id, s) => { if (Number.isFinite(s)) setKnown((k) => (k[id] === s ? k : { ...k, [id]: s })); };
  const onPlan = (p) => { patchFilm({ title: p.title, say: p.say, music: "words", style: p.style, plan: p.shots, next: p.shots[0] }); setTimeout(() => files.current?.querySelector("textarea")?.focus(), 60); };
  const add = async (list) => {
    const got = [];
    for (const f of list) { const r = await sendFile(f, ["video", "image"]); if (r) got.push({ ref: r.id, url: r.url, kind: r.kind, name: r.name }); }
    if (got.length) addShots(got);
  };
  const drag = { from, over, start: setFrom, enter: setOver, end: () => { setFrom(null); setOver(null); },
                 drop: (to) => { patchFilm((f) => { const l = [...f.shots]; l.splice(to, 0, l.splice(from, 1)[0]); return { shots: l }; }); setFrom(null); setOver(null); } };
  const shown = made.length ? tab : "board";
  useEffect(() => { document.querySelector(".feed")?.scrollTo(0, 0); }, [shown]);
  return (
    <div className="studio-panel filming">
      <FilmPanel secs={secs} stills={stills} onMade={() => setTab("films")} />
      <section className="feed" onDragOver={(e) => { if (from == null) e.preventDefault(); }} onDrop={(e) => { if (from == null && e.dataTransfer.files.length) { e.preventDefault(); add([...e.dataTransfer.files]); } }}>
        <div className="phone-tabs"><SideTabs tool="film" /></div>
        <div className="feed-head">
          <div className="ul-tabs">
            <button type="button" className={shown === "board" ? "on" : ""} onClick={() => setTab("board")}><Icon name="reel" size={15} />Your shots{n > 0 && <span>{n}</span>}</button>
            {made.length > 0 && <button type="button" className={shown === "films" ? "on" : ""} onClick={() => setTab("films")}><Icon name="play" size={15} />Finished films<span>{made.length}</span></button>}
          </div>
        </div>
        {shown === "films" ? <div className="feed-list">{made.map((j) => <FeedCard key={j.id} j={j} list={ids} />)}</div> : (
          <div className="board" ref={files}>
            {!n && !film.plan?.length && <Demo onPlan={onPlan} />}
            {n > 0 && <ol className={`shots-row s${film.aspect.replace(":", "x")}`}>{film.shots.map((x, i) => <Shot key={x.id} shot={x} i={i} last={i === n - 1} onSecs={onSecs} drag={drag} />)}</ol>}
            <NextShot />
            <div className="board-more">
              <button type="button" className="add-way" onClick={() => setModal({ type: "shots" })}><Icon name="grid" size={18} /><span><b>Add from your results</b><small>Clips and pictures you made here</small></span></button>
              <button type="button" className="add-way" onClick={() => input.current?.click()}><Icon name="upload" size={18} /><span><b>Upload clips or photos</b><small>Or drop them on this page</small></span></button>
              <input ref={input} type="file" accept="video/*,image/*" multiple hidden onChange={(e) => { const l = [...e.target.files]; e.target.value = ""; add(l); }} />
            </div>
            {!n && <div className="plans"><h2>Start from a plan</h2>{PLANS.map((p) => (
              <button key={p.name} type="button" className={film.title === p.title && film.plan?.length ? "on" : ""} onClick={() => onPlan(p)}><b>{p.name}</b><small>{p.shots.length} shots, a voice-over and music, already written</small></button>))}</div>}
          </div>
        )}
      </section>
    </div>
  );
}
