// Saved characters: the chip that puts one in a picture or video, and the window that saves a new one.
import { useRef, useState } from "react";
import { Icon } from "./icons";
import { useStore } from "./store";
import { Popover, usePop } from "./components";

// A chip for prompts that work with words only. The chosen character is kept with the page's other settings.
export function CharacterChip({ tool, tab, value, onPick }) {
  const { chars, patchSel, removeCharacter, resolve, setModal, state } = useStore();
  const pop = usePop();
  const { s, canCast } = resolve(tool, tab);
  if (!canCast) return null;
  const pick = onPick || ((id) => patchSel(tool, (x) => { if (id) x.params.character = id; else delete x.params.character; }, tab));
  const cur = chars.find((c) => c.id === (onPick ? value : s.params.character));
  const choose = (id) => { pick(id); pop.close(); };
  return (
    <>
      <button type="button" className={`pchip cast ${pop.open ? "on" : ""} ${cur ? "lit" : ""}`} onClick={pop.toggle} title="Use a saved character" aria-haspopup="dialog" aria-expanded={pop.open}>
        {cur ? <img src={cur.url} alt="" /> : <Icon name="user" size={15} />}<span>{cur?.name || "Character"}</span>
      </button>
      <Popover pop={pop} width={300}>
        <div className="pop-title">Character<span>The same person or figure in every new picture and video.</span></div>
        <div className="cast-list">
          {chars.length > 0 && <button type="button" className={`pop-item ${cur ? "" : "sel"}`} onClick={() => choose(null)}><span className="cast-none"><Icon name="x" size={15} /></span><span className="pi-body"><b>None</b></span>{!cur && <Icon name="check" size={16} className="pi-check" />}</button>}
          {chars.map((c) => (
            <div key={c.id} className={`cast-row ${cur?.id === c.id ? "sel" : ""}`}>
              <button type="button" className="pop-item" onClick={() => choose(c.id)}><img src={c.url} alt="" /><span className="pi-body"><b>{c.name}</b></span>{cur?.id === c.id && <Icon name="check" size={16} className="pi-check" />}</button>
              <button type="button" className="ibtn" aria-label={`Remove ${c.name}`} title={`Remove ${c.name}`} onClick={() => removeCharacter(c)}><Icon name="trash" size={14} /></button>
            </div>))}
        </div>
        <button type="button" className="btn sm accent cast-add" onClick={() => { pop.close(); setModal({ type: "character", pick }); }}><Icon name="plus" size={14} />Add a character</button>
        <p className="cast-note">{tool === "video" ? "The first picture of the video is drawn from the saved photo, then your video model takes over." : "The picture is drawn from the saved photo by the model that edits photos."}{state.helpers?.character ? "" : " That model isn't downloaded yet."}</p>
      </Popover>
    </>
  );
}

export function CharacterSheet({ from, pick }) {
  const { saveCharacter, sendFile, setModal } = useStore();
  const [photo, setPhoto] = useState(from || null);
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const add = async (f) => {
    const r = f && await sendFile(f, ["image"]);
    if (r) setPhoto({ ref: r.id, url: r.url });
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const c = await saveCharacter({ name, file: photo.ref });
    setBusy(false);
    if (c) { pick?.(c.id); setModal(null); }
  };
  return (
    <form className="sheet character" role="dialog" aria-modal="true" aria-label="Save a character" onClick={(e) => e.stopPropagation()} onSubmit={save}>
      <div className="sheet-head">
        <div><h2>Save a character</h2><p>Save a person or figure once and use them in as many new pictures and videos as you like. The photo stays on this computer.</p></div>
        <button type="button" className="ibtn" aria-label="Close" title="Close" onClick={() => setModal(null)}><Icon name="x" size={16} /></button>
      </div>
      <div className="char-body">
        <button type="button" className={`char-photo ${photo ? "has" : ""}`} onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files[0]); }}>
          {photo ? <><img src={photo.url} alt="The photo of your character" /><span>Change photo</span></> : <><span className="slot-plus"><Icon name="upload" size={20} /></span><b>Add a photo</b><small>Click or drop a file</small></>}
        </button>
        <div className="char-main">
          <label className="field"><span className="f-label">Name</span>
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nora" autoFocus /></label>
          <ul className="char-tips"><li>One person, face to the camera, good light.</li><li>Head and shoulders, or the whole body if the clothes matter.</li><li>No sunglasses, no hand in front of the face.</li></ul>
          <label className="consent"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span className="box"><Icon name="check" size={13} /></span>
            <span>This is me, a made-up person, or someone who said yes to this.</span></label>
        </div>
      </div>
      <div className="sheet-foot"><button type="button" className="btn ghost" onClick={() => setModal(null)}>Cancel</button>
        <button className="btn accent" disabled={busy || !photo || !name.trim() || !ok}>{busy ? "Saving…" : "Save character"}</button></div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; add(f); }} />
    </form>
  );
}
