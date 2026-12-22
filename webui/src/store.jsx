// App state: server state + catalog + jobs (live over SSE) + the per-tool selections, and every API action.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { estimateCost, money, needsConsent, providerName, slotLabel, SLOT_KEYS, TOOLS, TOOL } from "./tools";

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const LS_SEL = "hf.sel.v2";
const LS_REFS = "hf.refs.v1";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const clone = (x) => JSON.parse(JSON.stringify(x));

const ROUTES = new Set(["explore", "assets", "models", ...TOOLS]);
const parseRoute = () => {
  const r = (location.hash.replace(/^#\/?/, "") || "explore").split("?")[0];
  return ROUTES.has(r) ? r : "explore";
};

// For quick actions: a model that's already downloaded (and picked for this PC) beats one that needs a download.
const bestOption = (list) => list.find((o) => o.installed && o.recommended) || list.find((o) => o.installed)
  || list.find((o) => o.recommended) || list[0];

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
          setJobs((m) => new Map(m).set(msg.job.id, msg.job));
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

  const defaultSel = useCallback((tool) => {
    const opts = toolOptions(tool);
    const plan = state?.plan || {};
    // Models marked not_default (e.g. frame interpolation on the Upscale page) only win when nothing else does.
    const byId = Object.fromEntries(opts.map((x) => [x.id, x]));
    const lastIfNotDefault = (l) => [...l.filter((x) => !x.not_default), ...l.filter((x) => x.not_default)];
    const planPicks = (plan.picks || []).filter((p) => p.tool === tool && p.model && byId[p.model]);
    const pick = planPicks.find((p) => !byId[p.model].not_default) || planPicks[0];
    let o = pick ? byId[pick.model] : null;
    // Never pre-select a paid model: with no free option for this PC, show the free model that needs a GPU
    // (the page then says so) and let the user choose a paid one on purpose.
    const free = lastIfNotDefault(opts.filter((x) => x.backend === "local"));
    o = o || free.find((x) => x.fits && x.installed) || free.find((x) => x.fits)
      || free.find((x) => x.kaggle && x.kaggle_pick) || free.find((x) => x.kaggle) || free[0] || opts[0];
    if (!o) return null;
    const backend = o.backend !== "local" ? o.backend : (pick?.where === "kaggle" || !o.fits) && o.kaggle ? "kaggle" : "local";
    return { option: o.id, backend, mode: o.modes[0]?.id,
             params: { aspect: VIDEO_LIKE.includes(tool) ? "16:9" : "1:1", quality: "standard", count: 1 },
             files: {}, previews: {}, consent: false };
  }, [toolOptions, state]);

  const rawSel = useCallback((tool, all = sels) => {
    const s = all[tool];
    return s && toolOptions(tool).some((o) => o.id === s.option) ? s : defaultSel(tool);
  }, [sels, toolOptions, defaultSel]);

  // Everything a tool page needs, normalised (valid mode, valid length).
  const resolve = useCallback((tool) => {
    const base = rawSel(tool);
    if (!base) return null;
    const s = clone(base);
    const o = toolOptions(tool).find((x) => x.id === s.option);
    const mode = o.modes.find((m) => m.id === s.mode) || o.modes[0];
    s.mode = mode.id;
    const durations = mode.durations || o.modes[0].durations;
    if (durations && !durations.includes(Number(s.params.duration))) s.params.duration = durations[Math.min(1, durations.length - 1)];
    const inputs = new Set(mode.inputs);
    return { s, o, mode, inputs, durations, local: o.backend === "local" };
  }, [rawSel, toolOptions]);

  const patchSel = useCallback((tool, fn) => {
    setSels((all) => {
      const cur = rawSel(tool, all);
      if (!cur) return all;
      const next = clone(cur);
      fn(next);
      return { ...all, [tool]: next };
    });
  }, [rawSel]);

  const chooseModel = useCallback((tool, o) => patchSel(tool, (s) => {
    s.option = o.id; s.mode = o.modes[0].id;
    s.backend = o.backend !== "local" ? o.backend : o.fits ? "local" : "kaggle";
  }), [patchSel]);

  // ---------------------------------------------------------------- actions
  const go = useCallback((r) => { location.hash = `#/${r}`; }, []);

  const upload = useCallback(async (tool, key, file) => {
    const fd = new FormData();
    fd.append("file", file);
    toast(`Uploading ${file.name}…`);
    try {
      const r = await api("/api/upload", { method: "POST", body: fd });
      patchSel(tool, (s) => { s.files[key] = r.id; s.previews[key] = { url: r.url, kind: r.kind, name: file.name }; });
    } catch (e) { toast(e.message, "bad"); }
  }, [patchSel, toast]);

  const clearSlot = useCallback((tool, key) => patchSel(tool, (s) => { delete s.files[key]; delete s.previews[key]; }), [patchSel]);

  const generate = useCallback(async (tool) => {
    const r = resolve(tool);
    if (!r) return false;
    const { s, o, mode, inputs } = r;
    const missing = SLOT_KEYS.filter((k) => inputs.has(k) && !s.files[k]
      && !(k === "audio" && mode.id === "tts") && !(k === "image" && o.backend !== "local" && tool === "video")
      && !(k === "image2" && o.backend !== "local"));
    if (needsConsent(tool, mode.id) && !s.consent) { toast("Tick the consent box first.", "bad"); return false; }
    if (missing.length) { toast(`Add: ${missing.map((k) => slotLabel(k, mode.id)).join(", ")}`, "bad"); return false; }
    const wantsPrompt = inputs.has("prompt") || (o.backend !== "local" && tool !== "upscale");
    if (wantsPrompt && !(s.params.prompt || "").trim() && !["upscale", "motion"].includes(tool)) {
      toast("Type a prompt first.", "bad"); return false;
    }
    const params = { ...s.params };
    const count = params.count || 1;
    delete params.count;
    if (params.seed === "" || params.seed == null) delete params.seed;
    if (o.backend !== "local") {     // paid: say what it costs and ask before spending the user's money
      const est = estimateCost(o, params, count);
      const cost = est != null ? `Estimated cost: about ${money(est)} (${o.price}${count > 1 ? `, ${count} results` : ""}).` : `Price: ${o.price}.`;
      if (!confirm(`This runs on ${providerName(o.backend)} with your own key and is charged to your account.\n${cost}\nPaid models in Homefield are in beta.\n\nGo ahead?`)) return false;
    }
    const body = { tool, model: o.id, mode: o.backend === "local" ? mode.id : "default",
                   backend: o.backend === "local" ? s.backend : o.backend, params, files: s.files, count };
    try {
      const res = await api("/api/jobs", { method: "POST", body });
      setJobs((m) => { const n = new Map(m); res.jobs.forEach((j) => n.set(j.id, j)); return n; });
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
        if (!["local", "kaggle"].includes(j.backend)
            && !confirm(`Run this paid job again? ${providerName(j.backend)} charges your account again.`)) return;
        const r = await api(`/api/jobs/${j.id}/retry`, { method: "POST" });
        setJobs((m) => { const n = new Map(m); r.jobs.forEach((x) => n.set(x.id, x)); return n; });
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
          s.mode = o.modes.some((m) => m.id === j.mode) ? j.mode : o.modes[0].id;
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
        const target = { animate: ["video", "image", "i2v"], upscale: ["upscale", out.kind === "video" ? "video" : "image", null],
                         edit: ["edit", "image", null], smooth: ["upscale", "video", "smooth"], lipsync: ["lipsync", "audio", null] }[act];
        const [tool, key, wantMode] = target;
        patchSel(tool, (s) => {
          const opts = toolOptions(tool);
          if (act === "smooth") {
            const fi = opts.find((o) => o.id === "frame-interp");
            if (fi) { s.option = fi.id; s.backend = fi.fits ? "local" : "kaggle"; s.mode = "smooth"; }
          }
          if (act === "upscale") {
            const takes = (x) => x.modes.some((m) => m.inputs.includes(key));
            const o = bestOption(opts.filter((x) => x.backend === "local" && x.fits && takes(x))) || opts.find(takes);
            if (o) { s.option = o.id; s.backend = o.backend !== "local" ? o.backend : o.fits ? "local" : "kaggle";
                     s.mode = o.modes.find((m) => m.inputs.includes(key))?.id || o.modes[0].id; }
          }
          if (act === "animate") {
            const cur = opts.find((o) => o.id === s.option);
            if (!cur?.modes.some((m) => m.id === "i2v")) {
              const o = bestOption(opts.filter((x) => x.backend === "local" && x.fits && x.modes.some((m) => m.id === "i2v")));
              if (o) { s.option = o.id; s.backend = "local"; }
            }
          }
          if (wantMode) {
            const o = opts.find((x) => x.id === s.option);
            if (o?.modes.some((m) => m.id === wantMode)) s.mode = wantMode;
          }
          s.files[key] = `job:${j.id}:0`;
          s.previews[key] = { url: out.url, kind: out.kind };
        });
        setModal(null);
        go(tool);
      }
    } catch (e) { toast(e.message, "bad"); }
  }, [copyText, go, patchSel, refs, toast, toolOptions]);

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

  const value = {
    state, cat, jobs, jobList, refs, voices, bootError, toasts, modal, route,
    toast, go, setModal, toolOptions, resolve, patchSel, chooseModel, upload, clearSlot, generate, download,
    jobAction, copyText, saveSettings, startEngine, loadVoices, refreshCatalog,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const toolLabel = (t) => TOOL[t]?.name || t;
