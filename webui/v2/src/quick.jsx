// The one settings button on the home page's prompt box. It shows the main choices of the chosen kind at once, and changes the
// same settings as the create pages (choicesOf in logic.js), so both places always agree.
import { useStore } from "../../src/store";
import { ASPECTS } from "../../src/tools";
import { hasVoices, useVoices } from "./create";
import { choicesOf, long, modelGroups, modelLine, SHAPES, tagsOf } from "./logic";
import { Menu, Pick } from "./ui";

const KINDS = [["voice", "Voice"], ["song", "Song"], ["sfx", "Sound effect"]];

function Row({ label, value, children }) {
  return <section aria-label={label}><h3>{label}{value && <span>{value}</span>}</h3>{children}</section>;
}

function Voices({ tool, r, set }) {
  const { value, options } = useVoices(tool, r), cur = options.find((x) => x.value === value);
  return <Row label="Voice" value={cur && [cur.label, cur.sub].filter(Boolean).join(", ")}>
    <div className="q-voices">{options.map((x) => <button key={x.value} type="button" aria-pressed={x.value === value} onClick={() => set("voice", x.value)}><b>{x.label}</b>{x.sub && <small>{x.sub}</small>}</button>)}</div></Row>;
}

function Panel({ tool, r, kind, onKind, onAll, close }) {
  const { patchSel, tabModels, chooseModel, howLong } = useStore();
  const { s, o, tab } = r, p = s.params, can = choicesOf(tool, r);
  const all = tabModels(tool, tab), tags = tagsOf(all), { open } = modelGroups(all);
  const set = (k, v) => patchSel(tool, (x) => { x.params[k] = v; }, tab.id);
  const sub = (list, v) => list.find((x) => String(x.value) === String(v))?.sub;
  // a length the graphics card can't do in this quality is off, and says why
  const picks = (list, short = (x) => x.label) => list.map((x) => [x.value, short(x), x.disabled && (x.sub || true)]);
  const off = can.duration?.find((x) => x.disabled);
  const more = [
    can.keeps && <Row key="k" label="Shape" value={`The same as your ${can.keeps}`} />,
    can.aspect && <Row key="a" label="Shape" value={SHAPES[p.aspect]?.[0]}>
      <div className="q-shapes" role="group" aria-label="Shape">{ASPECTS.map((a) => <button key={a} type="button" aria-label={`${SHAPES[a][0]} ${a}`} aria-pressed={a === p.aspect} onClick={() => set("aspect", a)}><i style={{ "--r": a.replace(":", "/") }} />{a}</button>)}</div></Row>,
    can.duration && <Row key="d" label="Length" value={off?.sub.replace("this", "longer ones")}>
      <Pick label="Length" value={Number(p.duration)} options={picks(can.duration, (x) => (x.value >= 60 ? long(x.value) : `${x.value} sec`))} onPick={(v) => set("duration", v)} /></Row>,
    can.quality && <Row key="q" label="Quality" value={sub(can.quality, p.quality)}><Pick label="Quality" value={p.quality} options={picks(can.quality)} onPick={(v) => set("quality", v)} /></Row>,
    hasVoices(tool, o) && <Voices key="v" tool={tool} r={r} set={set} />,
    can.count && <Row key="n" label="How many"><Pick label="How many" value={Number(p.count || 1)} options={can.count.map((x) => [x.value, String(x.value)])} onPick={(v) => set("count", v)} /></Row>,
  ].filter(Boolean);
  return <div className="quick">
    <div className={more.length ? "q-cols" : undefined}>
      <div>
        {kind && <Row label="Kind"><Pick label="Kind of sound" value={kind} options={KINDS} onPick={onKind} /></Row>}
        <Row label="Model">
          <div className="q-models" role="radiogroup" aria-label="Model">{(open.length ? open : all.slice(0, 1)).map((x) => <button key={x.o.id} type="button" role="radio" aria-checked={x.o.id === o.id} onClick={() => chooseModel(tool, x.o, tab.id)}>
            <i aria-hidden="true" /><b>{x.o.name}{tags[x.o.id] && <em>{tags[x.o.id]}</em>}</b><small>{modelLine(x, p, howLong)}</small></button>)}</div>
        </Row>
      </div>
      {more.length > 0 && <div>{more}</div>}
    </div>
    <footer><button type="button" className="link" onClick={onAll}>Looks and all settings</button><button type="button" className="btn lamp" onClick={() => close()}>Done</button></footer>
  </div>;
}

export function QuickSettings({ tool, r, kind, onKind, onAll }) {
  const { s, o, inputs } = r, p = s.params, can = choicesOf(tool, r);
  const facts = [o.name, can.aspect && p.aspect, can.duration && (p.duration >= 60 ? long(Number(p.duration)) : `${p.duration} sec`), can.quality && inputs.size > 0 && p.quality[0].toUpperCase() + p.quality.slice(1),
                 can.count && p.count > 1 && `${p.count} pictures`].filter(Boolean);
  return <Menu icon="sliders" name="Settings" label={facts.join(" · ")} className="setup" wide="quickbox" end>{(close) => <Panel tool={tool} r={r} kind={kind} onKind={onKind} onAll={onAll} close={close} />}</Menu>;
}
