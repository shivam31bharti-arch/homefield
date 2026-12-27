// The settings of a tool as small chips, for prompt boxes outside its own page: the home page and the next shot of a film.
import { fmtSecs } from "./api";
import { ChoiceChip } from "./components";
import { useStore } from "./store";
import { ASPECTS, fitsGpu, QUALITY } from "./tools";

export function ModelChip({ tool, tab }) {
  const { tabModels, chooseModel, howLong, resolve } = useStore();
  const { s, o, tab: t } = resolve(tool, tab);
  const list = tabModels(tool, t).filter((x) => ["ready", "download", "kaggle"].includes(x.st) || x.o.id === o.id);
  const sub = (x) => {
    if (x.st === "download") return `${x.o.download_gb ?? x.o.needs?.disk} GB download`;
    if (x.st !== "ready") return x.st === "kaggle" ? "Free on Kaggle" : x.o.price || x.o.why_not;
    const secs = howLong(x.o, x.mode, s.params);
    return `Ready${secs ? ` · about ${fmtSecs(secs)}` : ""}${x.o.audio ? " · with sound" : ""}`;
  };
  return <ChoiceChip icon="layers" label="Model" value={o.id} width={290} prefer="auto" options={list.map((x) => ({ value: x.o.id, label: x.o.name, sub: sub(x) }))}
                     onPick={(id) => chooseModel(tool, list.find((x) => x.o.id === id).o, t.id)} />;
}

export function LengthChip({ tool, tab }) {
  const { patchSel, resolve } = useStore();
  const { s, mode, durations, local } = resolve(tool, tab);
  if (!durations) return null;
  const capped = local && s.backend !== "kaggle" && mode.max_work, q = s.params.quality || "standard";
  const limit = (d) => (capped && !fitsGpu(mode, q, d) ? { disabled: true, sub: fitsGpu(mode, "standard", d) ? "Pick Standard for this" : fitsGpu(mode, "draft", d) ? "Pick Draft for this" : "Needs a bigger GPU" } : {});
  return <ChoiceChip icon="clock" label="Length" value={s.params.duration} width={180} prefer="auto" options={durations.map((d) => ({ value: d, label: d >= 60 ? `${d / 60} min` : `${d}s`, ...limit(d) }))}
                     onPick={(v) => patchSel(tool, (x) => { x.params.duration = v; }, tab)} />;
}

export function ShapeChip({ tool, tab }) {
  const { patchSel, resolve } = useStore();
  const { s, mode, inputs } = resolve(tool, tab);
  if (mode.keeps_shape || !(inputs.has("aspect") || inputs.has("width"))) return null;
  return <ChoiceChip icon="ratio" label="Shape" value={s.params.aspect} width={170} prefer="auto" options={ASPECTS.map((a) => ({ value: a, label: a }))}
                     onPick={(v) => patchSel(tool, (x) => { x.params.aspect = v; }, tab)} />;
}

export function QualityChip({ tool, tab }) {
  const { patchSel, resolve } = useStore();
  const { s, inputs, local } = resolve(tool, tab);
  if (!local || !(inputs.has("aspect") || inputs.has("width") || inputs.has("megapixels"))) return null;
  return <ChoiceChip icon="gem" label="Quality" value={s.params.quality} width={220} prefer="auto" options={QUALITY.map(([v, l, sub]) => ({ value: v, label: l, sub }))}
                     onPick={(v) => patchSel(tool, (x) => { x.params.quality = v; }, tab)} />;
}
