// App state: server state + catalog + jobs (live over SSE) + the per-tool selections, and every API action.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { PREVIEW, SITE } from "./site";
import { estimateCost, estimateSecs, fillWords, fitParams, isPaid, KIND_WORD, modeFor, modelsFor, money, nearestShape, needsConsent, personTab,
         providerName, runState, slotKind, slotLabel, SLOT_KEYS, TABS, TOOLS } from "./tools";

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

// How long the clip in a box is, in seconds, when a result can't be longer than it and the user picked more. Otherwise null.
export function useShortClip({ s, mode }) {
  const url = mode.follows_clip && s.files?.video && s.previews?.video?.url, [clip, setClip] = useState(null);
  useEffect(() => {
    if (!url) return;
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) setClip({ url, secs: Math.round(v.duration * 10) / 10 }); };
    v.src = url;
    return () => { v.onloadedmetadata = null; v.removeAttribute("src"); v.load(); };
  }, [url]);
  return clip && clip.url === url && clip.secs + 0.25 < Number(s.params.duration) ? clip.secs : null;
}
export const shortClipNote = (secs) => `Your clip is ${secs} ${secs === 1 ? "second" : "seconds"} long, so the result will be too.`;

const LS_SEL = "hf.sel.v2";
const LS_REFS = "hf.refs.v1";
const LS_FILM = "hf.film.v1";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const clone = (x) => JSON.parse(JSON.stringify(x));
// The answer to "make this" can arrive after the live update that says it already started: the newest news about a job stays.
const withJobs = (m, list) => { const n = new Map(m); for (const j of list) if ((j.updated || 0) >= (m.get(j.id)?.updated || 0)) n.set(j.id, j); return n; };

// The film you are putting together: the shots in order and what goes over them. `ref` = an upload or a result of the studio.
export const MOST_SHOTS = 12;
export const FILM_SHAPES = ["16:9", "9:16", "1:1"];
const NEW_FILM = { title: "", shots: [], aspect: "16:9", join: "cut", sound: true, still: 4, say: "", say_voice: "", music: "none", song: null, style: "",
                   plan: [], next: "" };       // `plan`: words for the shots still to make, `next`: the words in the box right now

// The width and height of a picture, or null when it can't be read.
const pictureSize = (url) => new Promise((done) => {
  const im = new Image();
  im.onload = () => done(im.naturalWidth ? [im.naturalWidth, im.naturalHeight] : null);
  im.onerror = () => done(null);
  im.src = url;
});

const ROUTES = new Set(["explore", "assets", "models", "film", ...TOOLS]);
const parseRoute = () => {
  const r = (location.hash.replace(/^#\/?/, "") || "explore").split("?")[0];
  return ROUTES.has(r) ? r : "explore";
};

const USABLE = new Set(["ready", "download", "kaggle"]);     // free, and it really runs (here or on Kaggle)
const backendOf = (o) => (o.backend !== "local" ? o.backend : o.fits ? "local" : "kaggle");

const dlKey = (st) => JSON.stringify(Object.fromEntries(Object.entries(st?.downloads || {}).map(([k, v]) => [k, v.status])));
const VIDEO_LIKE = ["video", "motion", "lipsync"];

export function StoreProvider({ children }) {
  const [state, setState] = useState(null);
  const [cat, setCat] = useState(null);
  const [jobs, setJobs] = useState(() => new Map());
  const [sels, setSels] = useState(() => load(LS_SEL, {}));
  const [refs, setRefs] = useState(() => load(LS_REFS, {}));
  const [voices, setVoices] = useState(null);
  const [chars, setChars] = useState([]);
  const [film, setFilm] = useState(() => ({ ...NEW_FILM, ...load(LS_FILM, {}) }));
  const [bootError, setBootError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [modal, setModal] = useState(null);
  const [route, setRoute] = useState(parseRoute);
  const jobsRef = useRef(jobs);
  const stateRef = useRef(state);
  useLayoutEffect(() => {   // latest values for the SSE handler, updated after each render (not during it)
    jobsRef.current = jobs;
    stateRef.current = state;
  });

  // ---------------------------------------------------------------- toasts
  const toast = useCallback((msg, kind = "") => {
    if (SITE && msg === PREVIEW) return;      // the "Get Homefield" window says it
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-4), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "bad" ? 9000 : 4500);
  }, []);

  // ---------------------------------------------------------------- boot, live updates, polling
  useEffect(() => {
    let es;
    (async () => {
      try {
        const [st, c, j, ch] = await Promise.all([api("/api/state"), api("/api/catalog"), api("/api/jobs"), api("/api/characters")]);
        setChars(ch.characters);
        setState(st); setCat(c);
        setJobs(new Map(j.jobs.map((x) => [x.id, x])));
      } catch (e) { setBootError(e.message); return; }
      es = new EventSource("/api/events");
      es.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "job") {
          const before = jobsRef.current.get(msg.job.id);
          setJobs((m) => withJobs(m, [msg.job]));
          if (before && before.status !== "done" && msg.job.status === "done") toast(`${msg.job.model_name}: done`, "good");
          if (before && before.status !== "failed" && msg.job.status === "failed")
            toast(`${msg.job.model_name} failed: ${(msg.job.error || "").split(" Details: ")[0]}`.slice(0, 300), "bad");
        } else if (msg.type === "deleted") {
          setJobs((m) => { const n = new Map(m); n.delete(msg.id); return n; });
        }
      };
    })();
    const onHash = () => { setRoute(parseRoute()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", onHash);
    return () => { es?.close(); window.removeEventListener("hashchange", onHash); };
  }, [toast]);

  // The photo editor that draws saved characters, when none is downloaded yet
  const castModel = useMemo(() => ["flux3-klein", "flux2-klein-4b"].map((id) => cat?.tools?.edit?.options.find((o) => o.id === id)).find((o) => o?.fits) || null, [cat]);

  const refreshCatalog = useCallback(async () => setCat(await api("/api/catalog")), []);

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const st = await api("/api/state");
        const prev = stateRef.current;
        const changed = !prev || JSON.stringify(st.installed) !== JSON.stringify(prev.installed)
          || JSON.stringify(st.tested) !== JSON.stringify(prev.tested) || dlKey(st) !== dlKey(prev)
          || JSON.stringify(st.keys) !== JSON.stringify(prev.keys) || st.plan?.picks?.length !== prev.plan?.picks?.length;
        setState(st);
        if (changed) refreshCatalog();
      } catch { /* the server is restarting */ }
    }, 4000);
    return () => clearInterval(t);
  }, [refreshCatalog]);

  useEffect(() => { localStorage.setItem(LS_SEL, JSON.stringify(sels)); }, [sels]);
  useEffect(() => { localStorage.setItem(LS_REFS, JSON.stringify(refs)); }, [refs]);
  useEffect(() => { localStorage.setItem(LS_FILM, JSON.stringify(film)); }, [film]);

  // ---------------------------------------------------------------- selections
  const toolOptions = useCallback((tool) => cat?.tools?.[tool]?.options || [], [cat]);

  // Models for one tab of a tool, best usable first: [{o, mode, st}]
  const tabModels = useCallback((tool, tab) => modelsFor(state, toolOptions(tool), tab), [state, toolOptions]);

  // The tabs of a tool that have at least one model in the catalog
  const tabsOf = useCallback((tool) => TABS[tool].filter((t) => toolOptions(tool).some((o) => o.backend === "local" && modeFor(o, t))), [toolOptions]);

  // The model a tab opens with: one that is ready beats one that needs a download; the plan's pick beats the rest.
  // Never a paid model: with nothing free, the free model that needs a bigger GPU is shown and the page says so.
  const bestFor = useCallback((tool, tab) => {
    const list = tabModels(tool, tab);
    return list.find((x) => x.st === "ready" && x.o.recommended) || list.find((x) => x.st === "ready" && !x.o.not_default)
      || list.find((x) => x.st === "download" && x.o.recommended) || list.find((x) => x.st === "kaggle" && x.o.kaggle_pick)
      || list.find((x) => USABLE.has(x.st)) || list.find((x) => x.o.backend === "local") || list[0] || null;
  }, [tabModels]);

  const defaultSel = useCallback((tool) => {
    const tabs = TABS[tool].map((tab) => ({ tab, best: bestFor(tool, tab) })).filter((x) => x.best);
    if (!tabs.length) return null;
    const { tab, best } = tabs.find((x) => USABLE.has(x.best.st)) || tabs[0];
    return { option: best.o.id, backend: best.st === "kaggle" ? "kaggle" : backendOf(best.o), tab: tab.id, mode: best.mode.id,
             params: { aspect: VIDEO_LIKE.includes(tool) ? "16:9" : "1:1", quality: "standard", count: 1 },
             files: {}, previews: {}, consent: false };
  }, [bestFor]);

  const rawSel = useCallback((tool, all = sels) => {
    const s = all[tool];
    if (!s) return defaultSel(tool);
    const o = toolOptions(tool).find((x) => x.id === s.option);
    if (o && runState(state, o) !== "locked") return s;
    // the saved model is gone or doesn't run on this computer: keep the words and files, take a model that works
    const d = defaultSel(tool);
    return d && { ...d, params: { ...d.params, ...s.params }, files: s.files || {}, previews: s.previews || {} };
  }, [sels, state, toolOptions, defaultSel]);

  // A tab keeps the chosen model when it can do that tab, else it takes the best one that runs.
  const applyTab = useCallback((tool, s, tabId) => {
    const tab = TABS[tool].find((t) => t.id === tabId);
    if (!tab) return;
    s.tab = tab.id;
    const cur = toolOptions(tool).find((x) => x.id === s.option);
    const mode = cur && modeFor(cur, tab, s.mode);
    if (mode && runState(state, cur, mode) !== "locked") { s.mode = mode.id; return; }
    const best = bestFor(tool, tab);
    if (best) { s.option = best.o.id; s.mode = best.mode.id; s.backend = best.st === "kaggle" ? "kaggle" : backendOf(best.o); }
  }, [bestFor, state, toolOptions]);

  // Everything a tool page needs, normalised (valid tab, mode and length). With `tabId`: as it would be on that tab.
  const resolve = useCallback((tool, tabId) => {
    const base = rawSel(tool);
    if (!base) return null;
    const s = clone(base);
    if (tabId) applyTab(tool, s, tabId);
    const o = toolOptions(tool).find((x) => x.id === s.option);
    const can = TABS[tool].filter((t) => modeFor(o, t));
    const tab = can.find((t) => t.id === s.tab) || can.find((t) => t.modes.includes(s.mode)) || can[0];
    if (!tab) return null;
    const mode = modeFor(o, tab, s.mode);
    s.tab = tab.id;
    s.mode = mode.id;
    if (o.backend === "local") s.backend = !o.fits && mode.kaggle ? "kaggle" : s.backend === "kaggle" && mode.kaggle ? "kaggle" : "local";
    const durations = mode.durations;
    if (durations && !durations.includes(Number(s.params.duration))) s.params.duration = durations[Math.min(1, durations.length - 1)];
    if (o.backend === "local" && s.backend !== "kaggle") s.params = fitParams(mode, s.params);
    const here = o.backend === "local" && s.backend !== "kaggle", inputs = new Set(mode.inputs);
    // A talking photo: the words are typed and the voice is made on the way, unless a voice clip was added.
    const canType = here && tool === "lipsync" && mode.id === "avatar", typed = canType && (s.typed ?? !s.files.audio);
    if (typed) inputs.delete("audio");
    // A saved character plays in this picture or video (only models on this computer can start from its photo).
    const canCast = here && personTab(tool, tab.id) && (tool === "image" || o.modes.some((m) => m.id === "i2v"));
    const who = (canCast && chars.find((c) => c.id === s.params.character)) || null;
    // With a character, the photo editor draws the picture (or the first picture of the video), whatever model is chosen.
    const own = runState(state, o, mode), st = who && (tool === "image" || own === "ready") ? (state?.helpers?.character ? "ready" : "nocast") : own;
    return { s, o, tab, mode, inputs, durations, local: o.backend === "local", st, canType, typed, canCast, who };
  }, [applyTab, chars, rawSel, state, toolOptions]);

  // With `tabId` the change is made on that tab of the page.
  const patchSel = useCallback((tool, fn, tabId) => {
    setSels((all) => {
      const cur = rawSel(tool, all);
      if (!cur) return all;
      const next = clone(cur);
      if (tabId) applyTab(tool, next, tabId);
      fn(next);
      return { ...all, [tool]: next };
    });
  }, [applyTab, rawSel]);

  const chooseTab = useCallback((tool, tabId) => patchSel(tool, (s) => applyTab(tool, s, tabId)), [applyTab, patchSel]);

  const chooseModel = useCallback((tool, o, tabId) => patchSel(tool, (s) => {
    const can = TABS[tool].filter((t) => modeFor(o, t));
    const tab = can.find((t) => t.id === (tabId || s.tab)) || can[0];
    s.option = o.id;
    s.tab = tab?.id;
    s.mode = tab ? modeFor(o, tab, s.mode).id : o.modes[0].id;
    s.backend = backendOf(o);
  }), [patchSel]);

  // ---------------------------------------------------------------- actions
  const go = useCallback((r) => { location.hash = `#/${r}`; }, []);

  // Send a file to the studio. Returns {id, url, kind, name}, or null after telling the user what is wrong.
  const sendFile = useCallback(async (file, wants) => {
    const word = wants.map((k) => KIND_WORD[k]).join(" or "), kind = (file.type || "").split("/")[0];
    if (KIND_WORD[kind] && !wants.includes(kind)) { toast(`That box needs ${word}, and this is ${KIND_WORD[kind]}.`, "bad"); return null; }
    const fd = new FormData();
    fd.append("file", file);
    toast(SITE ? "This file stays in your browser. Nothing is uploaded." : `Uploading ${file.name}…`);
    try {
      const r = await api("/api/upload", { method: "POST", body: fd });
      if (!wants.includes(r.kind)) { toast(`That box needs ${word}, and this is ${KIND_WORD[r.kind] || "something else"}.`, "bad"); return null; }
      return { ...r, name: file.name };
    } catch (e) { toast(e.message, "bad"); return null; }
  }, [toast]);

  // Put a picture that is already in the studio (a result, a saved character, an upload) in a box. A talking video takes the shape of its
  // photo: in a wide video a tall photo would lose the top of the head.
  const fillSlot = useCallback(async (tool, key, ref, preview) => {
    const size = tool === "lipsync" && key === "image" ? await pictureSize(preview.url) : null;
    patchSel(tool, (s) => {
      s.files[key] = ref;
      s.previews[key] = preview;
      if (size) s.params.aspect = nearestShape(...size);
    });
  }, [patchSel]);

  const upload = useCallback(async (tool, key, file) => {
    const r = await sendFile(file, [slotKind(key)]);
    if (r) await fillSlot(tool, key, r.id, { url: r.url, kind: r.kind, name: r.name });
    return !!r;
  }, [fillSlot, sendFile]);

  const clearSlot = useCallback((tool, key) => patchSel(tool, (s) => { delete s.files[key]; delete s.previews[key]; }), [patchSel]);

  // Make it. `tab`: with the settings of that tab. `with`: settings that count for this one job only. Returns the new jobs, or false.
  const generate = useCallback(async (tool, { tab, with: extra } = {}) => {
    const r = resolve(tool, tab);
    if (!r) return false;
    const { s, o, mode, inputs, typed } = r;
    s.params = { ...s.params, ...extra };
    const who = r.canCast && chars.find((c) => c.id === s.params.character);
    const missing = SLOT_KEYS.filter((k) => inputs.has(k) && !s.files[k]
      && !(k === "audio" && mode.id === "tts") && !(k === "image2" && o.backend !== "local"));
    if (needsConsent(tool, mode.id) && !s.consent) {
      toast("Tick the consent box first.", "bad");
      const el = document.querySelector(".consent input");       // it can be below the edge of the panel
      el?.closest(".consent").scrollIntoView({ block: "center" });
      el?.focus();
      return false;
    }
    if (missing.length) { toast(`Add: ${missing.map((k) => slotLabel(k, mode.id)).join(", ")}`, "bad"); return false; }
    if (typed && !(s.params.say || "").trim()) { toast("Type the words the person says first.", "bad"); return false; }
    if (inputs.has("prompt") && !typed && !(s.params.prompt || "").trim() && !["upscale", "motion"].includes(tool)) {
      toast("Type a prompt first.", "bad"); return false;
    }
    const params = { ...s.params };
    const count = params.count || 1;
    delete params.count;
    if (params.seed === "" || params.seed == null) delete params.seed;
    if (!typed) { delete params.say; delete params.say_voice; }
    else params.say_voice = params.say_voice || (state.helpers?.voices?.includes("kokoro") ? "af_heart" : "voxcpm2");
    if (!who) delete params.character;
    if (isPaid(o.backend)) {     // paid: say what it costs and ask before spending the user's money
      const est = estimateCost(o, params, count);
      const cost = est != null ? `Estimated cost: about ${money(est)} (${o.price}${count > 1 ? `, ${count} results` : ""}).` : `Price: ${o.price}.`;
      if (!confirm(`This runs on ${providerName(o.backend)} with your own key and is charged to your account.\n${cost}\nPaid models in Homefield are in beta.\n\nGo ahead?`)) return false;
    }
    // only the files this mode uses: a photo left over from another tab must not change the job
    const files = Object.fromEntries(Object.entries(s.files).filter(([k]) => inputs.has(k)));
    const body = { tool, model: o.id, mode: o.backend === "local" ? mode.id : "default",
                   backend: o.backend === "local" ? s.backend : o.backend, params, files, count };
    try {
      const res = await api("/api/jobs", { method: "POST", body });
      setJobs((m) => withJobs(m, res.jobs));
      const shown = who ? { image: { url: who.url, kind: "image", name: who.name } } : Object.fromEntries(Object.entries(s.previews || {}).filter(([k]) => files[k]));
      if (Object.keys(shown).length) setRefs((x) => { const n = { ...x }; res.jobs.forEach((j) => { n[j.id] = shown; }); return n; });
      return res.jobs;
    } catch (e) { toast(e.message, "bad"); return false; }
  }, [chars, resolve, state, toast]);

  // ---------------------------------------------------------------- saved characters
  const saveCharacter = useCallback(async ({ name, file }) => {
    try {
      const c = await api("/api/characters", { method: "POST", body: { name, file, consent: true } });
      setChars((l) => [c, ...l.filter((x) => x.id !== c.id)]);
      toast(`${c.name} is saved`, "good");
      return c;
    } catch (e) { toast(e.message, "bad"); return null; }
  }, [toast]);

  const removeCharacter = useCallback(async (c) => {
    if (!confirm(`Remove ${c.name}? The pictures and videos you made with ${c.name} stay.`)) return;
    try {
      await api(`/api/characters/${c.id}`, { method: "DELETE" });
      setChars((l) => l.filter((x) => x.id !== c.id));
      const ref = `char:${c.id}`;
      setSels((all) => {
        const next = clone(all);
        for (const s of Object.values(next)) {
          if (s.params?.character === c.id) delete s.params.character;
          for (const [k, v] of Object.entries(s.files || {})) if (v === ref) { delete s.files[k]; delete s.previews?.[k]; }
        }
        return next;
      });
    } catch (e) { toast(e.message, "bad"); }
  }, [toast]);

  // ---------------------------------------------------------------- short film
  const patchFilm = useCallback((p) => setFilm((f) => ({ ...f, ...(typeof p === "function" ? p(f) : p) })), []);
  const newFilm = useCallback(() => setFilm({ ...NEW_FILM }), []);
  // `shot` = {ref, url, kind, name} or {job} for a result that is still being made
  const addShots = useCallback((shots) => {
    const room = MOST_SHOTS - film.shots.length;
    if (room <= 0) { toast(`A film has up to ${MOST_SHOTS} shots. Take one out first.`, "bad"); return false; }
    if (shots.length > room) toast(`A film has up to ${MOST_SHOTS} shots: only the first ${room} went in.`, "bad");
    patchFilm((f) => ({ shots: [...f.shots, ...shots.slice(0, room).map((x) => ({ ...x, id: Math.random().toString(36).slice(2) }))].slice(0, MOST_SHOTS) }));
    return true;
  }, [film.shots.length, patchFilm, toast]);

  const makeFilm = useCallback(async () => {
    const f = film, params = { aspect: f.aspect, join: f.join, sound: f.sound ? 1 : 0, still: f.still };
    if (f.title.trim()) params.prompt = f.title.trim();
    if (f.say.trim()) { params.say = f.say.trim(); if (f.say_voice) params.say_voice = f.say_voice; }
    const files = Object.fromEntries(f.shots.map((x, i) => [`shot${i + 1}`, x.ref]));
    if (f.music === "file") {
      if (!f.song) { toast("Add your music first, or pick No music.", "bad"); return false; }
      files.music = f.song.ref;
    } else if (f.music === "words") {
      if (!f.style.trim()) { toast("Describe the music first, or pick No music.", "bad"); return false; }
      params.music_style = f.style.trim();
    }
    try {
      const res = await api("/api/jobs", { method: "POST", body: { tool: "film", model: "film", params, files } });
      setJobs((m) => withJobs(m, res.jobs));
      const shown = Object.fromEntries(f.shots.map((x, i) => [`shot${i + 1}`, x.url ? { url: x.url, kind: x.kind, name: x.name } : { job: x.ref.split(":")[1] }]));
      setRefs((x) => ({ ...x, [res.jobs[0].id]: { ...shown, ...(files.music ? { music: { url: f.song.url, kind: "audio", name: f.song.name } } : {}) } }));
      return res.jobs;
    } catch (e) { toast(e.message, "bad"); return false; }
  }, [film, toast]);

  const download = useCallback(async (o) => {
    try {
      await api(`/api/models/${o.id}/download`, { method: "POST" });
      setState(await api("/api/state"));
      toast(`Downloading ${o.name}. You can keep using other tools.`);
    } catch (e) { toast(e.message, "bad"); }
  }, [toast]);

  const copyText = useCallback(async (text) => {
    try { await navigator.clipboard.writeText(text || ""); toast("Copied", "good"); } catch { toast("Couldn't copy", "bad"); }
  }, [toast]);

  const jobAction = useCallback(async (j, act) => {
    try {
      if (act === "retry") {
        if (isPaid(j.backend)
            && !confirm(`Run this paid job again? ${providerName(j.backend)} charges your account again.`)) return;
        const r = await api(`/api/jobs/${j.id}/retry`, { method: "POST" });
        setJobs((m) => withJobs(m, r.jobs));
        if (refs[j.id]) setRefs((x) => ({ ...x, ...Object.fromEntries(r.jobs.map((n) => [n.id, refs[j.id]])) }));
        toast("Running it again");
      } else if (act === "cancel") {
        await api(`/api/jobs/${j.id}/cancel`, { method: "POST" });
      } else if (act === "delete") {
        if (confirm("Delete this result from your computer?")) {
          await api(`/api/jobs/${j.id}`, { method: "DELETE" });
          setJobs((m) => { const n = new Map(m); n.delete(j.id); return n; });
          setModal((md) => (md?.type === "viewer" && md.id === j.id ? null : md));
        }
      } else if (act === "copy") {
        copyText(j.params?.prompt);
      } else if (act === "reuse" && j.tool === "film") {
        const p = j.params || {}, seen = refs[j.id] || {};
        const back = (k, ref) => {
          const [kind, id, n] = String(ref).split(":"), out = kind === "job" ? jobs.get(id)?.outputs?.[Number(n) || 0] : null;
          return { ref, id: Math.random().toString(36).slice(2), url: out?.url || seen[k]?.url, kind: out?.kind || seen[k]?.kind, name: seen[k]?.name };
        };
        const names = Object.keys(j.files || {}).filter((k) => k !== "music").sort((a, b) => a.slice(4) - b.slice(4));
        setFilm({ ...NEW_FILM, title: p.prompt || "", aspect: p.aspect || "16:9", join: p.join || "cut", sound: Number(p.sound ?? 1) !== 0, still: Number(p.still) || 4,
                  say: p.say || "", say_voice: p.say_voice || "", style: p.music_style || "", shots: names.map((k) => back(k, j.files[k])),
                  music: j.files?.music ? "file" : p.music_style ? "words" : "none", song: j.files?.music ? back("music", j.files.music) : null });
        setModal(null);
        go("film");
        toast("The film is open again. Change anything, then make it.");
      } else if (act === "reuse") {
        const cast = !!j.params?.character;      // words + a saved character: the photo came from the character, not from a box
        const o = toolOptions(j.tool).find((x) => x.id === j.model);
        if (!o) { toast("That model isn't available any more.", "bad"); return; }
        patchSel(j.tool, (s) => {
          s.option = o.id;
          s.tab = cast ? (j.tool === "video" ? "t2v" : "t2i")
            : TABS[j.tool].find((t) => (o.backend === "local" ? t.modes.includes(j.mode) : modeFor(o, t) && (t.id !== "t2v" || !j.files?.image)))?.id;
          s.mode = cast ? s.tab : j.mode;
          s.backend = o.backend === "local" ? (j.backend === "kaggle" ? "kaggle" : "local") : o.backend;
          s.params = { ...s.params, ...j.params, count: s.params.count || 1 };
          if (!cast) delete s.params.character;
          s.files = cast ? {} : { ...(j.files || {}) };
          s.previews = cast ? {} : { ...(refs[j.id] || {}) };
          if (j.tool === "lipsync") s.typed = !!j.params?.say;
        });
        setModal(null);
        go(j.tool);
        toast("Settings loaded. Change anything, then Generate.");
      } else if (act === "film") {
        const out = j.outputs[0];
        if (addShots([{ ref: `job:${j.id}:0`, url: out.url, kind: out.kind, name: (j.params?.prompt || j.model_name || "").slice(0, 80) }])) {
          setModal(null);
          go("film");
        }
      } else if (act === "character") {
        setModal({ type: "character", from: { ref: `job:${j.id}:0`, url: j.outputs[0].url } });
      } else {
        const out = j.outputs[0];
        const [tool, key, tab] = { animate: ["video", "image", "i2v"], upscale: ["upscale", out.kind === "video" ? "video" : "image", out.kind === "video" ? "video" : "image"],
                                   edit: ["edit", "image", "edit"], cutout: ["edit", "image", "cutout"], smooth: ["upscale", "video", "smooth"],
                                   restyle: ["motion", "video", "restyle"], lipsync: ["lipsync", "audio", "avatar"], talk: ["lipsync", "image", "avatar"] }[act];
        patchSel(tool, (s) => { applyTab(tool, s, tab); if (tool === "lipsync") s.typed = act === "talk"; });
        await fillSlot(tool, key, `job:${j.id}:0`, { url: out.url, kind: out.kind });
        setModal(null);
        go(tool);
      }
    } catch (e) { toast(e.message, "bad"); }
  }, [addShots, applyTab, copyText, fillSlot, go, jobs, patchSel, refs, toast, toolOptions]);

  // Run a result again with a better prompt and maybe another model (the "Fix it" window).
  const remake = useCallback(async (j, { prompt, option, count }) => {
    const o = toolOptions(j.tool).find((x) => x.id === option) || toolOptions(j.tool).find((x) => x.id === j.model);
    const tab = TABS[j.tool].find((t) => t.modes.includes(j.mode)) || TABS[j.tool].find((t) => (j.files?.image ? t.id === "i2v" || t.id === "edit" : true));
    const mode = o && modeFor(o, tab, j.mode);
    if (!mode) { toast("That model can't redo this result.", "bad"); return false; }
    let params = { ...j.params, prompt };
    delete params.seed;
    if (mode.durations && !mode.durations.includes(Number(params.duration))) params.duration = mode.durations[Math.min(1, mode.durations.length - 1)];
    const backend = o.id === j.model ? j.backend : backendOf(o);
    if (backend === "local") params = fitParams(mode, params);
    try {
      const res = await api("/api/jobs", { method: "POST", body: { tool: j.tool, model: o.id, mode: o.backend === "local" ? mode.id : "default",
                                                                   backend, params, files: j.files || {}, count } });
      setJobs((m) => withJobs(m, res.jobs));
      if (refs[j.id]) setRefs((x) => ({ ...x, ...Object.fromEntries(res.jobs.map((n) => [n.id, refs[j.id]])) }));
      setModal(null);
      go(j.tool);
      toast(count > 1 ? `Making ${count} new versions` : "Making a new version");
      return true;
    } catch (e) { toast(e.message, "bad"); return false; }
  }, [go, refs, toast, toolOptions]);

  // Ideas and better prompts: {prompts: [{title, prompt}], by, source, note}. This PC's text model, else the built-in list.
  const aiPrompt = useCallback((action, tool, body = {}) => api("/api/ai/prompt", { method: "POST", body: { action, tool, ...body } }), []);

  // Open a page with everything filled in (home page cards and one-click apps).
  const openTool = useCallback((tool, { tab, model, params, preset, prompt, typed } = {}) => {
    if (tool === "film") { go("film"); return; }
    patchSel(tool, (s) => {
      if (tab) applyTab(tool, s, tab);
      if (typed != null) s.typed = typed;
      const o = model && toolOptions(tool).find((x) => x.id === model);
      const t = TABS[tool].find((x) => x.id === s.tab);
      if (o && t && modeFor(o, t) && runState(state, o) !== "locked") { s.option = o.id; s.mode = modeFor(o, t).id; s.backend = backendOf(o); }
      if (params) s.params = { ...s.params, ...params };
      const pr = preset && (cat?.presets?.[tool] || []).find((x) => x.id === preset);
      if (pr?.template) {
        const out = fillWords(pr.template, pr.example);
        s.params.prompt = out;
        s.preset = { id: pr.id, raw: "", out };
      } else if (prompt != null) { s.params.prompt = prompt; s.preset = null; }
    });
    go(tool);
  }, [applyTab, cat, go, patchSel, state, toolOptions]);

  const saveSettings = useCallback(async (body) => {
    await api("/api/settings", { method: "POST", body });
    setState(await api("/api/state"));
    await refreshCatalog();
  }, [refreshCatalog]);

  const startEngine = useCallback(async () => {
    await api("/api/engine/start", { method: "POST" });
    toast("Starting the engine…");
  }, [toast]);

  const loadVoices = useCallback(() => {
    if (voices) return;
    setVoices({ kokoro: [], gemini: [] });
    api("/api/voices").then(setVoices).catch(() => setVoices(null));
  }, [voices]);

  const jobList = useMemo(() => [...jobs.values()].sort((a, b) => b.created - a.created), [jobs]);
  // how long this computer really took, per model and mode (not for tools where the length of the input decides)
  const runs = useMemo(() => {
    const m = new Map();
    for (const j of jobList) {
      if (j.status !== "done" || j.backend !== "local" || !j.took || j.params?.character || !["image", "edit", "video", "motion", "music"].includes(j.tool)) continue;
      const k = `${j.model}:${j.mode}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push({ secs: j.took, quality: j.params?.quality || "standard", duration: j.params?.duration });
    }
    return m;
  }, [jobList]);
  const howLong = (o, mode, params) => (o && mode ? estimateSecs(o, mode, params, runs.get(`${o.id}:${mode.id}`)) : null);

  const value = {
    state, cat, jobs, jobList, refs, voices, chars, film, bootError, toasts, modal, route,
    toast, go, setModal, toolOptions, tabModels, tabsOf, resolve, patchSel, chooseTab, chooseModel, openTool, remake, aiPrompt, upload, sendFile, fillSlot, clearSlot,
    generate, download, howLong, castModel, saveCharacter, removeCharacter, patchFilm, newFilm, addShots, makeFilm,
    jobAction, copyText, saveSettings, startEngine, loadVoices, refreshCatalog,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
