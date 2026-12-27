// Words that are spoken: the text box with its length, the list of voices, and what to do when no voice model is here yet.
import { useEffect } from "react";
import { fmtSecs } from "./api";
import { Icon } from "./icons";
import { useStore } from "./store";
import { sayTime, voiceGroups, voiceLabel } from "./tools";

// The voice used when nobody picked one
export const firstVoice = (state) => (state.helpers?.voices?.includes("kokoro") ? "af_heart" : "voxcpm2");

// `only`: the voices of that model, for a page where the model is already chosen.
export function VoiceSelect({ value, onChange, only }) {
  const { loadVoices, state, voices } = useStore();
  useEffect(() => { loadVoices(); }, [loadVoices]);
  const have = only ? [only] : state.helpers?.voices || [];
  const known = voices?.kokoro?.length ? voices.kokoro : ["af_heart"];
  const list = have.includes("kokoro") ? (!value || value === "voxcpm2" || known.includes(value) ? known : [value, ...known]) : [];      // the list arrives a moment after the page
  if (!have.length) return null;
  return (
    <div className="select">
      <select value={value || firstVoice(state)} onChange={(e) => onChange(e.target.value)} aria-label="Voice">
        {voiceGroups(list).map(([lang, ids]) => <optgroup key={lang} label={lang}>{ids.map((v) => <option key={v} value={v}>{voiceLabel(v)}</option>)}</optgroup>)}
        {have.includes("voxcpm2") && <optgroup label="30 languages"><option value="voxcpm2">VoxCPM2 · speaks the language you type</option></optgroup>}
      </select>
      <Icon name="chevD" size={15} />
    </div>
  );
}

// No voice model on this computer yet: the small one is a quick download and needs no graphics card.
export function VoiceMissing() {
  const { download, state, toolOptions } = useStore();
  const o = toolOptions("voice").find((x) => x.id === "kokoro");
  if (state.helpers?.voices?.length || !o) return null;
  const busy = state.downloads?.kokoro?.status === "running";
  return (
    <div className="note"><Icon name="mic" size={14} /><span>Typed words need a voice model. {o.name} is small ({o.download_gb ?? o.needs.disk} GB) and works on every computer.{" "}
      <button type="button" className="link" disabled={busy} onClick={() => download(o)}>{busy ? "Downloading…" : "Download it"}</button></span></div>
  );
}

// `max`: the seconds that fit, when there is a limit.
export function SayBox({ value, onChange, voice, onVoice, max, rows = 4, placeholder, optional }) {
  const text = (value || "").trim(), secs = sayTime(text), long = max && secs > max;
  return (
    <>
      <div className="prompt-box">
        <textarea rows={rows} value={value || ""} placeholder={placeholder} aria-label="Words to say" onChange={(e) => onChange(e.target.value)} />
        <div className="prompt-foot">
          <span className={`pf-say ${long ? "bad" : ""}`}><Icon name="clock" size={13} />{text ? `about ${fmtSecs(secs)}${max ? ` of ${max}s` : ""}` : max ? `up to ${max}s` : optional ? "optional" : "0s"}</span>
          <span className="pf-count">{(value || "").length}</span>
        </div>
      </div>
      {long && <small className="hint bad">Too long for this graphics card: use fewer words, or pick Draft.</small>}
      <div className="say-voice"><VoiceSelect value={voice} onChange={onVoice} /></div>
      <VoiceMissing />
    </>
  );
}
