// The options on the home page's prompt box: the main menus of the create pages, on the same settings, so both places always agree.
import { useStore } from "../../src/store";
import { hasVoices, ModelMenu, VoiceChoice } from "./create";
import { choicesOf } from "./logic";
import { Choice } from "./ui";

const KINDS = [{ value: "voice", label: "Voice", icon: "mic" }, { value: "song", label: "Song", icon: "music" }, { value: "sfx", label: "Sound effect", icon: "volume" }];

export function QuickSettings({ tool, r, kind, onKind }) {
  const { patchSel } = useStore();
  const p = r.s.params, can = choicesOf(tool, r), set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; }, r.tab.id);
  return <div className="chips setup" role="group" aria-label="Settings">
    {kind && <Choice icon="volume" name="Kind of sound" value={kind} options={KINDS} onPick={onKind} />}
    <ModelMenu tool={tool} r={r} />
    {can.aspect && <Choice icon="ratio" name="Shape" value={p.aspect} options={can.aspect} onPick={(v) => set("aspect", v)} />}
    {can.duration && <Choice icon="clock" name="Length" value={p.duration} options={can.duration} onPick={(v) => set("duration", v)} />}
    {can.quality && <Choice icon="gem" name="Quality" value={p.quality} options={can.quality} onPick={(v) => set("quality", v)} />}
    {hasVoices(tool, r.o) && <VoiceChoice tool={tool} r={r} />}
    {can.count && <Choice icon="layers" name="How many" value={Number(p.count || 1)} options={can.count} onPick={(v) => set("count", Number(v))} />}
  </div>;
}
