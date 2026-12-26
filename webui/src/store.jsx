// App state: server state + catalog + jobs (live over SSE) + the per-tool selections, and every API action.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { estimateCost, estimateSecs, fillWords, fitParams, isPaid, KIND_WORD, modeFor, modelsFor, money, needsConsent, providerName, runState, slotKind, slotLabel, SLOT_KEYS, TABS, TOOLS } from "./tools";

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
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const clone = (x) => JSON.parse(JSON.stringify(x));
// The answer to "make this" can arrive after the live update that says it already started: the newest news about a job stays.
const withJobs = (m, list) => { const n = new Map(m); for (const j of list) if ((j.updated || 0) >= (m.get(j.id)?.updated || 0)) n.set(j.id, j); return n; };

const ROUTES = new Set(["explore", "assets", "models", ...TOOLS]);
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
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-4), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "bad" ? 9000 : 4500);
  }, []);

  // ---------------------------------------------------------------- boot, live updates, polling
  useEffect(() => {
    let es;
    (async () => {
      try {
        const [st, c, j] = await Promise.all([api("/api/state"), api("/api/catalog"), api("/api/jobs")]);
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
    return { s, o, tab, mode, inputs: new Set(mode.inputs), durations, local: o.backend === "local", st: runState(state, o, mode) };
  }, [applyTab, rawSel, state, toolOptions]);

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

  const upload = useCallback(async (tool, key, file) => {
    const want = slotKind(key), kind = (file.type || "").split("/")[0];
    if (KIND_WORD[kind] && kind !== want) { toast(`That box needs ${KIND_WORD[want]}, and this is ${KIND_WORD[kind]}.`, "bad"); return false; }
    const fd = new FormData();
    fd.append("file", file);
    toast(`Uploading ${file.name}…`);
    try {
      const r = await api("/api/upload", { method: "POST", body: fd });
      if (r.kind !== want) { toast(`That box needs ${KIND_WORD[want]}, and this is ${KIND_WORD[r.kind]}.`, "bad"); return false; }
      patchSel(tool, (s) => { s.files[key] = r.id; s.previews[key] = { url: r.url, kind: r.kind, name: file.name }; });
      return true;
    } catch (e) { toast(e.message, "bad"); }
    return false;
  }, [patchSel, toast]);

  const clearSlot = useCallback((tool, key) => patchSel(tool, (s) => { delete s.files[key]; delete s.previews[key]; }), [patchSel]);

  const generate = useCallback(async (tool) => {
    const r = resolve(tool);
    if (!r) return false;
    const { s, o, mode, inputs } = r;
    const missing = SLOT_KEYS.filter((k) => inputs.has(k) && !s.files[k]
      && !(k === "audio" && mode.id === "tts") && !(k === "image2" && o.backend !== "local"));
    if (needsConsent(tool, mode.id) && !s.consent) { toast("Tick the consent box first.", "bad"); return false; }
    if (missing.length) { toast(`Add: ${missing.map((k) => slotLabel(k, mode.id)).join(", ")}`, "bad"); return false; }
    const wantsPrompt = inputs.has("prompt");
    if (wantsPrompt && !(s.params.prompt || "").trim() && !["upscale", "motion"].includes(tool)) {
      toast("Type a prompt first.", "bad"); return false;
    }
    const params = { ...s.params };
    const count = params.count || 1;
    delete params.count;
    if (params.seed === "" || params.seed == null) delete params.seed;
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
      if (Object.keys(s.previews || {}).length) {
        setRefs((x) => { const n = { ...x }; res.jobs.forEach((j) => { n[j.id] = s.previews; }); return n; });
      }
      return true;
    } catch (e) { toast(e.message, "bad"); return false; }
  }, [resolve, toast]);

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
      } else if (act === "reuse") {
        const o = toolOptions(j.tool).find((x) => x.id === j.model);
        if (!o) { toast("That model isn't available any more.", "bad"); return; }
        patchSel(j.tool, (s) => {
          s.option = o.id;
          s.tab = TABS[j.tool].find((t) => (o.backend === "local" ? t.modes.includes(j.mode) : modeFor(o, t) && (t.id !== "t2v" || !j.files?.image)))?.id;
          s.mode = j.mode;
          s.backend = o.backend === "local" ? (j.backend === "kaggle" ? "kaggle" : "local") : o.backend;
          s.params = { ...s.params, ...j.params, count: s.params.count || 1 };
          s.files = { ...(j.files || {}) };
          s.previews = { ...(refs[j.id] || {}) };
        });
        setModal(null);
        go(j.tool);
        toast("Settings loaded. Change anything, then Generate.");
      } else {
        const out = j.outputs[0];
        const [tool, key, tab] = { animate: ["video", "image", "i2v"], upscale: ["upscale", out.kind === "video" ? "video" : "image", out.kind === "video" ? "video" : "image"],
                                   edit: ["edit", "image", "edit"], cutout: ["edit", "image", "cutout"], smooth: ["upscale", "video", "smooth"],
                                   restyle: ["motion", "video", "restyle"], lipsync: ["lipsync", "audio", "avatar"] }[act];
        patchSel(tool, (s) => {
          applyTab(tool, s, tab);
          s.files[key] = `job:${j.id}:0`;
          s.previews[key] = { url: out.url, kind: out.kind };
        });
        setModal(null);
        go(tool);
      }
    } catch (e) { toast(e.message, "bad"); }
  }, [applyTab, copyText, go, patchSel, refs, toast, toolOptions]);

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
  const openTool = useCallback((tool, { tab, model, params, preset, prompt } = {}) => {
    patchSel(tool, (s) => {
      if (tab) applyTab(tool, s, tab);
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
      if (j.status !== "done" || j.backend !== "local" || !j.took || !["image", "edit", "video", "motion", "music"].includes(j.tool)) continue;
      const k = `${j.model}:${j.mode}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push({ secs: j.took, quality: j.params?.quality || "standard", duration: j.params?.duration });
    }
    return m;
  }, [jobList]);
  const howLong = (o, mode, params) => (o && mode ? estimateSecs(o, mode, params, runs.get(`${o.id}:${mode.id}`)) : null);

  const value = {
    state, cat, jobs, jobList, refs, voices, bootError, toasts, modal, route,
    toast, go, setModal, toolOptions, tabModels, tabsOf, resolve, patchSel, chooseTab, chooseModel, openTool, remake, aiPrompt, upload, clearSlot, generate, download, howLong,
    jobAction, copyText, saveSettings, startEngine, loadVoices, refreshCatalog,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
