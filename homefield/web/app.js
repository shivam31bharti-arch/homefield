/* Homefield studio UI: plain JS, no build step. */
"use strict";

// ------------------------------------------------------------------ icons
const P = {
  explore: '<path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  wand: '<path d="M15 4V2M15 10V8M11 6H9M21 6h-2M18.5 3.5l-1.4 1.4M18.5 8.5l-1.4-1.4M3 21l12-12"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  run: '<circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 3v3M6 12l3-4 4 1 3 3 3 1"/>',
  mouth: '<path d="M4 12c2-3 5-4 8-4s6 1 8 4c-2 3-5 4.5-8 4.5S6 15 4 12z"/><path d="M4 12h16"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
};
const icon = (n, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}">${P[n] || P.sparkle}</svg>`;

const TOOLS = ["image", "edit", "video", "motion", "lipsync", "voice", "music", "upscale"];
const TOOL_ICON = { image: "image", edit: "wand", video: "film", motion: "run", lipsync: "mouth", voice: "mic", music: "music", upscale: "sparkle" };
const TOOL_TEXT = {
  image: ["Image", "Turn words into pictures."],
  edit: ["Edit", "Change a photo with words. Keep the same face."],
  video: ["Video", "Text or image to video, with sound on newer models."],
  motion: ["Motion", "Your character copies the moves from any video."],
  lipsync: ["Lip Sync", "A photo + a voice clip = a talking video."],
  voice: ["Voice", "Voiceovers, voice design and voice cloning."],
  music: ["Music", "Songs, instrumentals and sound effects."],
  upscale: ["Upscale", "Sharper, bigger, smoother. The clarity layer."],
};
const PROMPT_LABEL = {
  image: ["Prompt", "A cozy cabin in a snowy forest at blue hour, warm windows, 35mm photo"],
  edit: ["What should change?", "Make the jacket red and add soft studio light"],
  video: ["Describe the shot", "Slow dolly-in on a chef plating a dessert, steam rising, cinematic"],
  motion: ["Describe your character", "A woman in a yellow raincoat with short black hair"],
  lipsync: ["Describe the scene", "A friendly presenter talking to camera in a bright studio"],
  voice: ["Text to speak", "Welcome back to the channel! Today we're building a free AI studio."],
  music: ["Style", "Upbeat lo-fi hip hop with soft piano and vinyl crackle"],
  upscale: ["", ""],
};
const SLOT_LABEL = {
  image: { i2v: "Start frame", flf2v: "First frame", motion: "Your character", replace: "Your character", avatar: "Photo of the person",
           duet: "Photo of two people", edit: "Image to edit", swap: "Main photo", style_ref: "Style reference", image: "Image to upscale", default: "Image" },
  image2: { flf2v: "Last frame", swap: "Person to put in", default: "Second image" },
  video: { motion: "Video with the moves", replace: "Video to change", video: "Video to upscale", video2x: "Video to upscale",
           video4x: "Video to upscale", smooth: "Video to smooth", default: "Video" },
  audio: { avatar: "Voice clip", duet: "Voice of person 1", tts: "Voice to clone (optional)", default: "Audio" },
  audio2: { duet: "Voice of person 2", default: "Second audio" },
};
const ACCEPT = { image: "image/*", image2: "image/*", video: "video/*", audio: "audio/*", audio2: "audio/*" };

// ------------------------------------------------------------------ state
const S = { state: null, cat: null, jobs: new Map(), sel: {}, voices: null, route: "explore" };
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, opts = {}) {
  const o = { ...opts };
  if (o.body && !(o.body instanceof FormData)) { o.headers = { "Content-Type": "application/json" }; o.body = JSON.stringify(o.body); }
  const r = await fetch(path, o);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || data.error || `Request failed (${r.status})`);
  return data;
}

function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), kind === "bad" ? 9000 : 4500);
}

// ------------------------------------------------------------------ boot
async function boot() {
  try {
    [S.state, S.cat] = await Promise.all([api("/api/state"), api("/api/catalog")]);
    const { jobs } = await api("/api/jobs");
    jobs.forEach((j) => S.jobs.set(j.id, j));
  } catch (e) {
    $("#view").innerHTML = `<div class="explore"><div class="empty"><b>Homefield couldn't start</b>${esc(e.message)}</div></div>`;
    return;
  }
  renderTabs();
  renderMachineChip();
  $("#settingsBtn").onclick = openSettings;
  $("#modelsBtn").onclick = openModels;
  $("#machineChip").onclick = openMachine;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  window.addEventListener("hashchange", route);
  listen();
  route();
  setInterval(refreshState, 4000);
}

async function refreshState() {
  try {
    const st = await api("/api/state");
    const downloading = Object.values(st.downloads || {}).some((d) => d.status === "running");
    const wasDownloading = Object.values(S.state.downloads || {}).some((d) => d.status === "running");
    const changed = JSON.stringify(st.installed) !== JSON.stringify(S.state.installed) || JSON.stringify(st.downloads) !== JSON.stringify(S.state.downloads);
    S.state = st;
    renderMachineChip();
    if (changed) {
      if (wasDownloading && !downloading) S.cat = await api("/api/catalog");
      if (TOOLS.includes(S.route)) renderPanel(S.route);
    }
  } catch (e) { /* server restarting */ }
}

function listen() {
  const es = new EventSource("/api/events");
  es.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "job") {
      const before = S.jobs.get(msg.job.id);
      S.jobs.set(msg.job.id, msg.job);
      updateCard(msg.job);
      if (before && before.status !== "done" && msg.job.status === "done") toast(`${msg.job.model_name}: done`, "good");
      if (before && before.status !== "failed" && msg.job.status === "failed") toast(`${msg.job.model_name} failed: ${msg.job.error || ""}`.slice(0, 300), "bad");
    } else if (msg.type === "deleted") {
      S.jobs.delete(msg.id);
      document.querySelectorAll(`[data-job="${msg.id}"]`).forEach((n) => n.remove());
    }
  };
  es.onerror = () => { /* browser retries automatically */ };
}

function renderTabs() {
  const items = [["explore", "Explore", "explore"], ...TOOLS.map((t) => [t, TOOL_TEXT[t][0], TOOL_ICON[t]])];
  $("#tabs").innerHTML = items.map(([id, label, ic]) => `<a href="#/${id}" data-tab="${id}">${icon(ic, 16)}${label}</a>`).join("");
}

function renderMachineChip() {
  const m = S.state.machine;
  const eng = S.state.engine;
  const dot = eng.running ? "ok" : eng.installed ? "warn" : "";
  const gpu = m.runtime === "cpu" ? "No GPU · Kaggle ready" : `${m.name.replace(/NVIDIA |GeForce |Apple /g, "")}`;
  $("#machineChip").innerHTML = `<span class="dot ${dot}"></span>${esc(gpu)}`;
  $("#machineChip").title = eng.running ? "Engine running" : eng.installed ? "Engine installed (starts on first job)" : "Engine not installed yet";
}

function route() {
  const r = (location.hash.replace(/^#\/?/, "") || "explore").split("?")[0];
  S.route = TOOLS.includes(r) ? r : "explore";
  document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === S.route));
  if (S.route === "explore") renderExplore(); else renderCreate(S.route);
}

// ------------------------------------------------------------------ explore
function renderExplore() {
  const m = S.state.machine;
  const plan = S.state.plan || {};
  const seenPick = new Set();
  const picks = (plan.picks || []).filter((p) => p.model && !seenPick.has(p.model + p.where) && seenPick.add(p.model + p.where));
  const done = [...S.jobs.values()].filter((j) => j.status === "done" || j.status === "running" || j.status === "queued")
    .sort((a, b) => b.created - a.created);
  $("#view").innerHTML = `
    <div class="explore">
      <div class="hero">
        <div class="hero-main">
          <h1>Your own AI studio.<br/>Free, on your computer.</h1>
          <p>Images, video, voice, music, motion and upscaling with the best open models that fit <b>${esc(m.name)}</b>.
             No credits. Weak PC? Jobs can run on Kaggle's free GPUs.</p>
          <div class="row" style="max-width:420px">
            <a class="btn accent" href="#/${picks[0]?.tool || "image"}">${icon("bolt", 16)} Start creating</a>
            <button class="btn" id="heroModels">See my models</button>
          </div>
        </div>
        <div class="hero-side">
          <div class="section-label">Picked for this computer</div>
          ${picks.length ? picks.slice(0, 7).map((p) => `
            <div class="row" style="justify-content:space-between">
              <span style="flex:none">${icon(TOOL_ICON[p.tool] || "sparkle", 15)}</span>
              <span style="flex:3">${esc(p.name)}</span>
              <span style="flex:none" class="badge ${p.where === "local" ? "good" : p.where === "kaggle" ? "acc" : "paid"}">${p.where === "local" ? "this PC" : p.where}</span>
            </div>`).join("") : `<div class="hint">Run <b>/setup</b> in OpenCode (or <code>homefield recommend</code>) to get picks for your PC.</div>`}
        </div>
      </div>
      <div class="tool-tiles">
        ${TOOLS.map((t) => `<a class="tile" href="#/${t}"><div class="t-icon">${icon(TOOL_ICON[t], 20)}</div><b>${TOOL_TEXT[t][0]}</b><span>${TOOL_TEXT[t][1]}</span></a>`).join("")}
      </div>
      <div class="feed-head"><h3>Your creations</h3></div>
      ${done.length ? `<div class="masonry" id="exploreGrid"></div>` : `<div class="empty"><b>Nothing here yet</b>Pick a tool above and make your first image, video or voice.</div>`}
    </div>`;
  $("#heroModels").onclick = openModels;
  const grid = $("#exploreGrid");
  if (grid) done.slice(0, 120).forEach((j) => grid.appendChild(card(j)));
}

// ------------------------------------------------------------------ create page
function toolOptions(tool) { return (S.cat.tools[tool] || {}).options || []; }

function defaultSelection(tool) {
  const opts = toolOptions(tool);
  const plan = S.state.plan || {};
  const pick = (plan.picks || []).find((p) => p.tool === tool && p.model && opts.some((o) => o.id === p.model));
  let o = pick ? opts.find((x) => x.id === pick.model) : null;
  o = o || opts.find((x) => x.backend === "local" && x.fits && x.installed) || opts.find((x) => x.backend === "local" && x.fits)
    || opts.find((x) => x.backend === "local" && x.kaggle) || opts.find((x) => x.backend !== "local") || opts[0];
  if (!o) return null;
  const backend = o.backend !== "local" ? o.backend : (pick?.where === "kaggle" || !o.fits) && o.kaggle ? "kaggle" : "local";
  return { option: o.id, backend, mode: o.modes[0]?.id, params: { aspect: tool === "video" ? "16:9" : "1:1", quality: "standard", count: 1 }, files: {}, previews: {} };
}

function sel(tool) {
  if (!S.sel[tool] || !toolOptions(tool).some((o) => o.id === S.sel[tool].option)) S.sel[tool] = defaultSelection(tool);
  return S.sel[tool];
}
const optionOf = (tool) => toolOptions(tool).find((o) => o.id === sel(tool)?.option);

function renderCreate(tool) {
  $("#view").innerHTML = `<div class="create"><aside class="panel" id="panel"></aside><section class="feed" id="feed"></section></div>`;
  renderPanel(tool);
  renderFeed(tool);
}

function renderPanel(tool) {
  const panel = $("#panel");
  if (!panel) return;
  const s = sel(tool);
  if (!s) { panel.innerHTML = `<div class="empty"><b>No models for this yet</b></div>`; return; }
  const o = optionOf(tool);
  const mode = o.modes.find((m) => m.id === s.mode) || o.modes[0];
  s.mode = mode.id;
  const inputs = new Set(mode.inputs);
  const [title, sub] = TOOL_TEXT[tool];
  const pl = PROMPT_LABEL[tool];
  const durations = mode.durations || o.modes[0].durations;
  if (durations && !durations.includes(Number(s.params.duration))) s.params.duration = durations[Math.min(1, durations.length - 1)];
  const slotKeys = ["image", "image2", "video", "audio", "audio2"].filter((k) => inputs.has(k));

  panel.innerHTML = `
    <div><h2>${title}</h2><div class="sub">${sub}</div></div>
    <div>
      <div class="section-label">Model</div>
      <button class="model-card" id="pickModel">
        <div class="m-icon">${icon(TOOL_ICON[tool], 20)}</div>
        <div style="min-width:0">
          <div class="m-name">${esc(o.name)}</div>
          <div class="m-meta">${optionBadges(o, s.backend)}</div>
        </div>
        <span class="chev">${icon("chev", 16)}</span>
      </button>
      ${o.backend === "local" && o.kaggle ? `
        <div class="seg" style="margin-top:8px" id="backendSeg">
          <button data-b="local" class="${s.backend === "local" ? "on" : ""}" ${o.fits ? "" : "disabled title='Does not fit this PC'"}>This PC</button>
          <button data-b="kaggle" class="${s.backend === "kaggle" ? "on" : ""}">Kaggle (free GPU)</button>
        </div>` : ""}
      ${o.tight && o.tight.length && s.backend === "local" ? `<div class="hint" style="color:var(--warn)">${esc(o.tight.join(" · "))}</div>` : ""}
    </div>
    ${o.modes.length > 1 ? `<div><div class="section-label">Mode</div><div class="seg" id="modeSeg">
      ${o.modes.map((m) => `<button data-m="${m.id}" class="${m.id === s.mode ? "on" : ""}">${esc(m.label)}</button>`).join("")}</div></div>` : ""}
    ${slotKeys.length ? `<div><div class="slots" id="slots">${slotKeys.map((k) => slotHtml(k, s, mode.id, slotKeys.length === 1)).join("")}</div>
      ${inputs.has("image") && mode.id === "t2v" ? "" : ""}</div>` : ""}
    ${inputs.has("prompt") || (o.backend !== "local" && tool !== "upscale") ? `
      <div><div class="section-label">${pl[0]}</div>
      <textarea id="prompt" placeholder="${esc(pl[1])}">${esc(s.params.prompt || "")}</textarea>
      ${mode.prompt_hint ? `<div class="hint">${esc(mode.prompt_hint)}</div>` : ""}
      ${tool === "voice" && o.id === "voxcpm2" ? `<div class="hint">Voice design: start with a description in brackets, e.g. <i>(A calm, deep male voice) Hello…</i></div>` : ""}
      </div>` : ""}
    ${inputs.has("lyrics") ? `<div><div class="section-label">Lyrics</div><textarea id="lyrics" placeholder="[verse]&#10;Your words here…&#10;or [instrumental]">${esc(s.params.lyrics || "")}</textarea></div>` : ""}
    ${inputs.has("target") ? `<div><div class="section-label">Who to replace in the video</div><input type="text" id="target" placeholder="e.g. man in the blue shirt" value="${esc(s.params.target || "")}"/></div>` : ""}
    ${tool === "voice" && (o.id === "kokoro" || o.backend === "gemini") ? `<div><div class="section-label">Voice</div><select id="voice">${voiceOptions(o, s)}</select></div>` : ""}
    ${(inputs.has("aspect") || inputs.has("width") || (o.backend !== "local" && ["image", "video"].includes(tool))) ? `
      <div><div class="section-label">Aspect ratio</div><div class="chips" id="aspects">
        ${["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"].map((a) => `<button class="chip ${s.params.aspect === a ? "on" : ""}" data-a="${a}">${a}</button>`).join("")}</div></div>` : ""}
    ${(inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels")) && o.backend === "local" ? `
      <div><div class="section-label">Quality</div><div class="seg" id="quality">
        ${[["draft", "Draft · fastest"], ["standard", "Standard"], ["high", "High"]].map(([q, l]) => `<button data-q="${q}" class="${s.params.quality === q ? "on" : ""}">${l}</button>`).join("")}</div></div>` : ""}
    ${durations && (inputs.has("duration") || inputs.has("frames") || o.backend !== "local") && tool !== "upscale" ? `
      <div><div class="section-label">Length</div><div class="chips" id="durations">
        ${durations.map((d) => `<button class="chip ${Number(s.params.duration) === d ? "on" : ""}" data-d="${d}">${d >= 60 ? d / 60 + " min" : d + " s"}</button>`).join("")}</div></div>` : ""}
    ${inputs.has("multiplier") ? `<div><div class="section-label">Smoothness</div><div class="seg" id="mult">
        ${[2, 3, 4].map((x) => `<button data-x="${x}" class="${Number(s.params.multiplier || 2) === x ? "on" : ""}">${x}× frames</button>`).join("")}</div></div>` : ""}
    ${["image", "edit"].includes(tool) ? `<div class="row"><div><div class="section-label">How many</div>
        <div class="seg" id="count">${[1, 2, 4].map((c) => `<button data-c="${c}" class="${Number(s.params.count || 1) === c ? "on" : ""}">${c}</button>`).join("")}</div></div>
        <div><div class="section-label">Seed</div><input type="number" id="seed" placeholder="random" value="${esc(s.params.seed ?? "")}"/></div></div>` : ""}
    ${needsConsent(tool, mode.id) ? `<label class="consent"><input type="checkbox" id="consent" ${s.consent ? "checked" : ""}/>
      <span>The people in these photos and videos agreed to this (or it's me). I'll label the result as AI-generated.</span></label>` : ""}
    <div class="generate">${generateButton(tool, o, s)}</div>`;

  wirePanel(tool);
}

// Motion, lip-sync and swaps put a real person's face or body in a new video: ask for consent first.
function needsConsent(tool, modeId) {
  return ["motion", "lipsync"].includes(tool) || ["swap", "replace"].includes(modeId);
}

function optionBadges(o, backend) {
  const out = [];
  if (o.backend !== "local") out.push(`<span class="badge paid">${esc(o.backend)} · ${esc(o.price)}</span>`);
  else {
    if (backend === "kaggle") out.push(`<span class="badge acc">Kaggle · free</span>`);
    else if (o.tested && Object.values(o.tested).some((t) => t.ok)) {
      const t = Object.values(o.tested).find((t) => t.ok);
      out.push(`<span class="badge good">✓ tested${t.secs ? " · " + fmtSecs(t.secs) : ""}</span>`);
    } else if (o.installed) out.push(`<span class="badge good">installed</span>`);
    else out.push(`<span class="badge">${o.needs.disk} GB download</span>`);
    out.push(`<span class="badge">${esc(o.license)}</span>`);
    if (o.audio) out.push(`<span class="badge">with sound</span>`);
  }
  if (o.recommended) out.push(`<span class="badge acc">picked for you</span>`);
  return out.join("");
}

function fmtSecs(s) { s = Math.round(s); return s < 90 ? `${s}s` : `${Math.round(s / 60)} min`; }

function voiceOptions(o, s) {
  const list = o.backend === "gemini" ? ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"] : (S.voices || ["af_heart", "af_bella", "am_adam", "bf_emma", "bm_george"]);
  if (!S.voices && o.backend !== "gemini") api("/api/voices").then((v) => { S.voices = v.kokoro; if (S.route === "voice") renderPanel("voice"); }).catch(() => {});
  return list.map((v) => `<option ${s.params.voice === v ? "selected" : ""}>${esc(v)}</option>`).join("");
}

function slotHtml(key, s, modeId, full) {
  const label = (SLOT_LABEL[key] || {})[modeId] || (SLOT_LABEL[key] || {}).default || key;
  const prev = s.previews[key];
  let inner = `<div>${icon("upload", 22)}${esc(label)}<div class="hint">click or drop a file</div></div>`;
  if (prev) {
    const media = prev.kind === "image" ? `<img src="${prev.url}">` : prev.kind === "video" ? `<video src="${prev.url}" muted loop autoplay playsinline></video>` : `<audio src="${prev.url}" controls></audio>`;
    inner = `${media}<button class="x" data-clear="${key}" title="Remove">✕</button><span class="slot-label">${esc(label)}</span>`;
  }
  return `<label class="slot ${full ? "full" : ""}" data-slot="${key}">${inner}<input type="file" accept="${ACCEPT[key]}" hidden></label>`;
}

function generateButton(tool, o, s) {
  if (o.backend === "local" && s.backend === "local" && !o.installed) {
    const d = (S.state.downloads || {})[o.id];
    if (d && d.status === "running") {
      return `<button class="btn-primary" disabled><span class="spinner" style="width:18px;height:18px"></span> Downloading ${esc(o.name)}…</button>
        <div class="log" style="margin-top:8px">${esc((d.log || []).slice(-4).join("\n"))}</div>`;
    }
    const failed = d && d.status === "failed" ? `<div class="err" style="margin-top:8px">${esc(d.error || "Download failed")}</div>` : "";
    return `<button class="btn-primary" id="downloadBtn">${icon("down", 18)} Download ${esc(o.name)} <span class="cost">${o.needs.disk} GB · one time</span></button>${failed}
      ${o.gated ? `<div class="hint">Needs a free Hugging Face token (Settings) and the licence accepted on huggingface.co/${esc(o.gated)}.</div>` : ""}`;
  }
  if (o.backend === "fal" && !S.state.paid.fal) return `<button class="btn-primary" id="keyBtn">Add your fal.ai key to use this</button>`;
  if (o.backend === "gemini" && !S.state.paid.gemini) return `<button class="btn-primary" id="keyBtn">Add your Gemini key to use this</button>`;
  if (s.backend === "kaggle" && !S.state.kaggle.configured) return `<button class="btn-primary" id="keyBtn">Connect Kaggle (free GPU) first</button>`;
  const cost = o.backend !== "local" ? esc(o.price) : s.backend === "kaggle" ? "Free · Kaggle" : "Free · this PC";
  return `<button class="btn-primary" id="genBtn">${icon("sparkle", 18)} Generate <span class="cost">${cost}</span></button>`;
}

function wirePanel(tool) {
  const s = sel(tool);
  const o = optionOf(tool);
  const p = s.params;
  const rerender = () => renderPanel(tool);
  $("#pickModel").onclick = () => openPicker(tool);
  document.querySelectorAll("#backendSeg button").forEach((b) => (b.onclick = () => { s.backend = b.dataset.b; rerender(); }));
  document.querySelectorAll("#modeSeg button").forEach((b) => (b.onclick = () => { s.mode = b.dataset.m; rerender(); }));
  document.querySelectorAll("#aspects button").forEach((b) => (b.onclick = () => { p.aspect = b.dataset.a; rerender(); }));
  document.querySelectorAll("#quality button").forEach((b) => (b.onclick = () => { p.quality = b.dataset.q; rerender(); }));
  document.querySelectorAll("#durations button").forEach((b) => (b.onclick = () => { p.duration = Number(b.dataset.d); rerender(); }));
  document.querySelectorAll("#mult button").forEach((b) => (b.onclick = () => { p.multiplier = Number(b.dataset.x); rerender(); }));
  document.querySelectorAll("#count button").forEach((b) => (b.onclick = () => { p.count = Number(b.dataset.c); rerender(); }));
  const bind = (id, key) => { const el = $("#" + id); if (el) el.oninput = () => (p[key] = el.value); };
  bind("prompt", "prompt"); bind("lyrics", "lyrics"); bind("target", "target"); bind("seed", "seed");
  const v = $("#voice"); if (v) { p.voice = p.voice || v.value; v.onchange = () => (p.voice = v.value); }
  document.querySelectorAll(".slot").forEach((slot) => {
    const key = slot.dataset.slot;
    const input = slot.querySelector("input");
    input.onchange = () => input.files[0] && uploadTo(tool, key, input.files[0]);
    slot.ondragover = (e) => { e.preventDefault(); slot.classList.add("drag"); };
    slot.ondragleave = () => slot.classList.remove("drag");
    slot.ondrop = (e) => { e.preventDefault(); slot.classList.remove("drag"); const f = e.dataTransfer.files[0]; if (f) uploadTo(tool, key, f); };
    const clear = slot.querySelector("[data-clear]");
    if (clear) clear.onclick = (e) => { e.preventDefault(); delete s.files[key]; delete s.previews[key]; rerender(); };
  });
  const dl = $("#downloadBtn");
  if (dl) dl.onclick = async () => {
    try { await api(`/api/models/${o.id}/download`, { method: "POST" }); S.state = await api("/api/state"); rerender(); toast(`Downloading ${o.name}. You can keep using other tools.`); }
    catch (e) { toast(e.message, "bad"); }
  };
  const cs = $("#consent"); if (cs) cs.onchange = () => (s.consent = cs.checked);
  const kb = $("#keyBtn"); if (kb) kb.onclick = openSettings;
  const gb = $("#genBtn"); if (gb) gb.onclick = () => generate(tool);
}

async function uploadTo(tool, key, file) {
  const s = sel(tool);
  const fd = new FormData();
  fd.append("file", file);
  toast(`Uploading ${file.name}…`);
  try {
    const r = await api("/api/upload", { method: "POST", body: fd });
    s.files[key] = r.id;
    s.previews[key] = { url: r.url, kind: r.kind };
    renderPanel(tool);
  } catch (e) { toast(e.message, "bad"); }
}

async function generate(tool) {
  const s = sel(tool);
  const o = optionOf(tool);
  const mode = o.modes.find((m) => m.id === s.mode) || o.modes[0];
  const inputs = new Set(mode.inputs);
  const needs = ["image", "video", "audio", "audio2", "image2"].filter((k) => inputs.has(k) && !s.files[k]
    && !(k === "audio" && mode.id === "tts") && !(k === "image" && o.backend !== "local" && tool === "video") && !(k === "image2" && o.backend !== "local"));
  if (needsConsent(tool, mode.id) && !s.consent) { toast("Tick the consent box first.", "bad"); $("#consent")?.focus(); return; }
  if (needs.length) { toast(`Add: ${needs.map((k) => (SLOT_LABEL[k] || {})[mode.id] || (SLOT_LABEL[k] || {}).default).join(", ")}`, "bad"); return; }
  if ((inputs.has("prompt") || (o.backend !== "local" && tool !== "upscale")) && !(s.params.prompt || "").trim() && tool !== "upscale" && tool !== "motion") {
    toast("Type a prompt first.", "bad"); $("#prompt")?.focus(); return;
  }
  const params = { ...s.params };
  const count = params.count || 1;
  delete params.count;
  if (params.seed === "") delete params.seed;
  const body = { tool, model: o.id, mode: o.backend === "local" ? mode.id : "default", backend: o.backend === "local" ? s.backend : o.backend,
                 params, files: s.files, count };
  const btn = $("#genBtn");
  if (btn) { btn.disabled = true; setTimeout(() => (btn.disabled = false), 1200); }
  try {
    const r = await api("/api/jobs", { method: "POST", body });
    r.jobs.forEach((j) => { S.jobs.set(j.id, j); });
    renderFeed(tool);
  } catch (e) { toast(e.message, "bad"); }
}

// ------------------------------------------------------------------ feed + cards
function renderFeed(tool) {
  const feed = $("#feed");
  if (!feed) return;
  const list = [...S.jobs.values()].filter((j) => j.tool === tool).sort((a, b) => b.created - a.created);
  feed.innerHTML = `<div class="feed-head"><h3>${list.length ? `${list.length} creation${list.length > 1 ? "s" : ""}` : ""}</h3></div>
    ${list.length ? `<div class="grid" id="grid"></div>` : `<div class="empty"><b>Your ${TOOL_TEXT[tool][0].toLowerCase()} results show up here</b>Pick a model on the left and press Generate.</div>`}`;
  const grid = $("#grid");
  if (grid) list.forEach((j) => grid.appendChild(card(j)));
}

function card(j) {
  const el = document.createElement("div");
  el.className = "card";
  el.dataset.job = j.id;
  fillCard(el, j);
  return el;
}

function fillCard(el, j) {
  const out = j.outputs?.[0];
  const wide = ["video", "motion", "lipsync"].includes(j.tool) || (out && out.kind === "video");
  let media;
  if (j.status === "done" && out) {
    media = out.kind === "image" ? `<img src="${out.url}" loading="lazy" data-view="${out.url}">`
      : out.kind === "video" ? `<video src="${out.url}" muted loop playsinline preload="metadata" data-view="${out.url}" onmouseenter="this.play()" onmouseleave="this.pause()"></video>`
      : `<audio src="${out.url}" controls preload="none"></audio>`;
  } else if (j.status === "failed") {
    media = `<div class="progress-wrap"><div class="err">${esc(j.error || "Failed")}</div></div>`;
  } else if (j.status === "cancelled") {
    media = `<div class="progress-wrap"><div class="progress-msg">Cancelled</div></div>`;
  } else {
    const pct = Math.round((j.progress || 0) * 100);
    media = `<div class="progress-wrap"><div class="spinner"></div><div class="progress-bar"><i style="width:${Math.max(3, pct)}%"></i></div>
      <div class="progress-msg">${esc(j.message || "Working…")}</div></div>`;
  }
  const where = j.backend === "local" ? "this PC" : j.backend;
  const more = (j.outputs || []).length > 1 ? `<span class="badge">+${j.outputs.length - 1} more</span>` : "";
  el.innerHTML = `
    <div class="media ${wide ? "wide" : ""}">${media}</div>
    <div class="info">
      ${j.params?.prompt ? `<div class="prompt" title="${esc(j.params.prompt)}">${esc(j.params.prompt)}</div>` : ""}
      <div class="meta"><span>${esc(j.model_name)}</span>·<span>${esc(where)}</span>${j.took ? `·<span>${fmtSecs(j.took)}</span>` : ""}${more}</div>
      <div class="actions">
        ${j.status === "done" && out ? `<a class="btn small" href="${out.url}" download>${icon("down", 13)} Save</a>` : ""}
        ${j.status === "done" && out && out.kind === "image" ? `<button class="btn small" data-act="animate">Animate</button><button class="btn small" data-act="upscale">Upscale</button><button class="btn small" data-act="edit">Edit</button>` : ""}
        ${j.status === "done" && out && out.kind === "video" ? `<button class="btn small" data-act="upscale">Upscale</button><button class="btn small" data-act="smooth">Smoother</button>` : ""}
        ${j.status === "done" && out && out.kind === "audio" ? `<button class="btn small" data-act="lipsync">Lip-sync</button>` : ""}
        ${["failed", "done", "cancelled"].includes(j.status) ? `<button class="btn small" data-act="retry">Rerun</button>` : ""}
        ${j.status === "queued" ? `<button class="btn small" data-act="cancel">Cancel</button>` : ""}
        ${["failed", "done", "cancelled"].includes(j.status) ? `<button class="btn small danger" data-act="delete">Delete</button>` : ""}
      </div>
    </div>`;
  el.querySelectorAll("[data-view]").forEach((m) => (m.onclick = () => openViewer(j)));
  el.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => cardAction(j, b.dataset.act)));
}

function updateCard(j) {
  const nodes = document.querySelectorAll(`[data-job="${j.id}"]`);
  if (nodes.length) { nodes.forEach((n) => fillCard(n, j)); return; }
  if (S.route === j.tool) {
    const grid = $("#grid");
    if (grid) grid.prepend(card(j)); else renderFeed(j.tool);
  }
}

async function cardAction(j, act) {
  try {
    if (act === "retry") { const r = await api(`/api/jobs/${j.id}/retry`, { method: "POST" }); r.jobs.forEach((x) => S.jobs.set(x.id, x)); renderFeed(S.route); }
    else if (act === "cancel") await api(`/api/jobs/${j.id}/cancel`, { method: "POST" });
    else if (act === "delete") { if (confirm("Delete this result from your computer?")) await api(`/api/jobs/${j.id}`, { method: "DELETE" }); }
    else {
      const out = j.outputs[0];
      const target = { animate: ["video", "image", "i2v"], upscale: ["upscale", out.kind === "video" ? "video" : "image", null], edit: ["edit", "image", null],
                       smooth: ["upscale", "video", "smooth"], lipsync: ["lipsync", "audio", null] }[act];
      const [tool, key, wantMode] = target;
      const s = sel(tool);
      if (act === "smooth") { const fi = toolOptions("upscale").find((o) => o.id === "frame-interp"); if (fi) { s.option = fi.id; s.backend = fi.fits ? "local" : "kaggle"; } }
      if (act === "upscale") {
        const o = toolOptions("upscale").find((x) => x.modes.some((m) => m.inputs.includes(key)) && x.fits) || optionOf("upscale");
        s.option = o.id; s.mode = o.modes.find((m) => m.inputs.includes(key))?.id || o.modes[0].id;
      }
      if (wantMode) { const o = optionOf(tool); if (o.modes.some((m) => m.id === wantMode)) s.mode = wantMode; }
      s.files[key] = `job:${j.id}:0`;
      s.previews[key] = { url: out.url, kind: out.kind };
      location.hash = `#/${tool}`;
      if (S.route === tool) renderPanel(tool);
    }
  } catch (e) { toast(e.message, "bad"); }
}

// ------------------------------------------------------------------ modals
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; $("#modalCard").innerHTML = ""; }

function openViewer(j) {
  const out = j.outputs[0];
  openModal(`<div class="modal-head"><h2 style="font-size:16px">${esc(j.model_name)}</h2><button class="icon-btn" onclick="closeModal()">${icon("x", 16)}</button></div>
    <div class="viewer">${out.kind === "image" ? `<img src="${out.url}">` : `<video src="${out.url}" controls autoplay loop></video>`}</div>
    <p class="hint">${esc(j.params?.prompt || "")}</p>
    <div class="row" style="justify-content:flex-start;gap:8px">${(j.outputs || []).map((o, i) => `<a class="btn small" href="${o.url}" download>Save ${i + 1}</a>`).join("")}</div>`);
  $("#modalCard").style.width = "auto";
}

function openPicker(tool) {
  const s = sel(tool);
  const opts = toolOptions(tool);
  const groups = [
    ["Picked for your computer", opts.filter((o) => o.recommended)],
    ["Runs on this computer", opts.filter((o) => o.backend === "local" && o.fits && !o.recommended)],
    ["Free on Kaggle (your PC can't run these)", opts.filter((o) => o.backend === "local" && !o.fits && o.kaggle && !o.recommended)],
    ["Paid, with your own key", opts.filter((o) => o.backend !== "local")],
    ["Too big for this computer", opts.filter((o) => o.backend === "local" && !o.fits && !o.kaggle && !o.recommended)],
  ];
  $("#modalCard").style.width = "";
  openModal(`<div class="modal-head"><div><h2>Choose a model</h2><div class="hint">Every free model runs an official, tested ComfyUI workflow.</div></div>
      <button class="icon-btn" onclick="closeModal()">${icon("x", 16)}</button></div>
    ${groups.filter(([, l]) => l.length).map(([title, list]) => `<div class="group-title">${title}</div>
      ${list.map((o) => `<button class="opt ${o.id === s.option ? "sel" : ""}" data-o="${o.id}" ${title.startsWith("Too big") ? "disabled" : ""}>
        <div class="m-icon">${icon(TOOL_ICON[tool], 18)}</div>
        <div class="o-body"><div class="o-name">${esc(o.name)} ${o.by ? `<span class="hint" style="margin:0">by ${esc(o.by)}</span>` : ""}</div>
          <div class="o-blurb">${esc(o.blurb)}${o.why_not && !o.fits && !o.kaggle ? ` <span style="color:var(--bad)">(${esc(o.why_not)})</span>` : ""}</div>
          <div class="m-meta" style="display:flex;gap:6px;flex-wrap:wrap">${optionBadges(o, o.backend === "local" && !o.fits ? "kaggle" : "local")}
          ${o.backend === "local" ? `<span class="badge">quality ${"★".repeat(o.quality)}</span><span class="badge">speed ${"★".repeat(o.speed)}</span>` : `<span class="badge">${esc(o.tier)}</span>`}</div>
        </div></button>`).join("")}`).join("")}`);
  document.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => {
    const o = opts.find((x) => x.id === b.dataset.o);
    s.option = o.id; s.mode = o.modes[0].id;
    s.backend = o.backend !== "local" ? o.backend : o.fits ? "local" : "kaggle";
    closeModal(); renderPanel(tool);
  }));
}

function openSettings() {
  const k = S.state.keys;
  const row = (key, label, help, type = "password") => `<label>${label}</label><div><input type="${type}" id="k_${key}" placeholder="${k[key]?.set ? "saved (" + esc(k[key].preview || "") + ") · type to replace" : "not set"}"/>
    <div class="hint">${help}</div></div>`;
  $("#modalCard").style.width = "";
  openModal(`<div class="modal-head"><div><h2>Settings</h2><div class="hint">Keys are saved in the <code>.env</code> file on this computer and only sent to their own service.</div></div>
      <button class="icon-btn" onclick="closeModal()">${icon("x", 16)}</button></div>
    <div class="kv">
      ${row("HF_TOKEN", "Hugging Face token", 'Free. Needed for LTX-2.5. Create a "Read" token at huggingface.co/settings/tokens, and accept the model licence on its page.')}
      ${row("KAGGLE_API_TOKEN", "Kaggle API token", "Free GPU path. kaggle.com → Settings → API → Create New Token. Verify your phone on Kaggle first.")}
      ${row("KAGGLE_USERNAME", "Kaggle username", "Your kaggle.com profile name.", "text")}
      ${row("FAL_KEY", "fal.ai key", "Optional paid models (minimum top-up $10). fal.ai/dashboard/keys")}
      ${row("GEMINI_API_KEY", "Gemini API key", "Optional. Free tier covers voice; images/video need billing. aistudio.google.com/apikey")}
      ${row("HOMEFIELD_COUNTRY", "Country (2 letters)", "Only used to hide models whose licence excludes your country (e.g. MiniMax H3 in US/EU/UK/KR).", "text")}
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:16px;gap:8px">
      <button class="btn" id="kaggleTest">Check Kaggle</button><button class="btn accent" id="saveKeys">Save</button></div>
    <div id="kaggleOut"></div>`);
  $("#saveKeys").onclick = async () => {
    const body = {};
    ["HF_TOKEN", "KAGGLE_API_TOKEN", "KAGGLE_USERNAME", "FAL_KEY", "GEMINI_API_KEY", "HOMEFIELD_COUNTRY"].forEach((key) => {
      const v = $("#k_" + key).value.trim(); if (v) body[key] = key === "HOMEFIELD_COUNTRY" ? v.toUpperCase() : v; });
    try { await api("/api/settings", { method: "POST", body }); S.state = await api("/api/state"); S.cat = await api("/api/catalog"); toast("Saved", "good"); closeModal(); route(); }
    catch (e) { toast(e.message, "bad"); }
  };
  $("#kaggleTest").onclick = async () => {
    $("#kaggleOut").innerHTML = `<div class="log">Checking…</div>`;
    try { const r = await api("/api/kaggle/status"); $("#kaggleOut").innerHTML = `<div class="log">${esc(JSON.stringify(r, null, 1))}</div>`; }
    catch (e) { $("#kaggleOut").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
}

function openModels() {
  const rows = [];
  for (const t of TOOLS) for (const o of toolOptions(t).filter((x) => x.backend === "local")) {
    if (rows.some((r) => r.id === o.id)) continue;
    rows.push({ ...o, tool: t });
  }
  const st = (o) => o.tested && Object.values(o.tested).some((t) => t.ok) ? `<span class="badge good">✓ tested</span>` : o.installed ? `<span class="badge good">installed</span>`
    : (S.state.downloads[o.id]?.status === "running") ? `<span class="badge acc">downloading…</span>` : o.fits ? `<span class="badge">not downloaded</span>`
    : o.kaggle ? `<span class="badge acc">Kaggle</span>` : `<span class="badge bad">too big</span>`;
  $("#modalCard").style.width = "min(980px,100%)";
  openModal(`<div class="modal-head"><div><h2>Models</h2><div class="hint">${esc(S.state.machine.name)} · ${S.state.machine.vram_gb} GB GPU · ${S.state.machine.ram_gb} GB RAM</div></div>
      <button class="icon-btn" onclick="closeModal()">${icon("x", 16)}</button></div>
    <table class="table"><tr><th>Model</th><th>For</th><th>Needs</th><th>Licence</th><th>Status</th><th></th></tr>
    ${rows.map((o) => `<tr><td><b>${esc(o.name)}</b><div class="hint" style="margin:0">${esc(o.blurb)}</div></td><td>${TOOL_TEXT[o.tool][0]}</td>
      <td>${o.needs.vram} GB GPU<br/><span class="hint" style="margin:0">${o.needs.disk} GB disk</span></td><td><span title="${esc(o.license_detail)}">${esc(o.license)}</span></td>
      <td>${st(o)}${o.recommended ? ' <span class="badge acc">picked</span>' : ""}</td>
      <td>${o.fits && !o.installed ? `<button class="btn small" data-dl="${o.id}">Download</button>` : ""}</td></tr>`).join("")}</table>`);
  document.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = async () => {
    try { await api(`/api/models/${b.dataset.dl}/download`, { method: "POST" }); toast("Download started"); b.disabled = true; } catch (e) { toast(e.message, "bad"); }
  }));
}

function openMachine() {
  const m = S.state.machine;
  const plan = S.state.plan || {};
  $("#modalCard").style.width = "";
  openModal(`<div class="modal-head"><div><h2>${esc(m.name)}</h2><div class="hint">${m.runtime.toUpperCase()} · ${m.vram_gb} GB GPU · ${m.ram_gb} GB RAM</div></div>
      <button class="icon-btn" onclick="closeModal()">${icon("x", 16)}</button></div>
    <p>Engine: ${S.state.engine.installed ? (S.state.engine.running ? "running ✓" : "installed (starts on your first job)") : "not installed. Run <b>/setup</b> in OpenCode."}</p>
    ${(m.notes || []).map((n) => `<p class="hint">• ${esc(n)}</p>`).join("")}
    ${(plan.picks || []).length ? `<div class="group-title">Your plan</div>${plan.picks.map((p) => `<div class="row" style="margin-bottom:6px"><span>${esc(p.label)}</span><b>${esc(p.name)}</b><span class="badge">${esc(p.where)}</span></div>`).join("")}` : ""}
    ${!S.state.engine.running && S.state.engine.installed ? `<button class="btn" id="startEngine">Start engine now</button>` : ""}`);
  const b = $("#startEngine"); if (b) b.onclick = async () => { await api("/api/engine/start", { method: "POST" }); toast("Starting the engine…"); closeModal(); };
}

window.closeModal = closeModal;
boot();
