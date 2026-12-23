"""Build Homefield's variant templates from the pinned official ComfyUI templates.

Run from the repo root:  uv run python scripts/make_variant_templates.py

video_wan2_2_5B_ti2v_fastwan.json = the official `video_wan2_2_5B_ti2v` template (Comfy-Org/workflow_templates, MIT)
with one LoraLoaderModelOnly node that loads the FastWan 5B LoRA (Kijai/WanVideo_comfy, Apache-2.0) between the
UNETLoader and ModelSamplingSD3. The catalog sets 4 steps and CFG 1 for it.

utility_birefnet_cutout.json = the official `utility_birefnet_remove_background` template (same repo, MIT) with its
PreviewImage node turned into SaveImage (the result must be a file) and the mask preview removed. The template is read
from ComfyUI's own template package, so the engine must be installed to rebuild it.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

TEMPLATES = Path(__file__).resolve().parent.parent / "catalog" / "templates"

FASTWAN_NAME = "Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors"
FASTWAN_URL = ("https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/FastWan/"
               "Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors")


def insert_model_lora(wf: dict, unet_id: int, next_id: int, lora_name: str, lora_url: str, strength: float = 1.0) -> dict:
    """Put a LoraLoaderModelOnly between node `unet_id` (MODEL out) and node `next_id` (MODEL in)."""
    wf = copy.deepcopy(wf)
    nodes = {n["id"]: n for n in wf["nodes"]}
    unet, nxt = nodes[unet_id], nodes[next_id]
    model_in = next(i for i in nxt["inputs"] if i.get("type") == "MODEL")
    old_link = model_in["link"]
    new_node_id = int(wf.get("last_node_id", max(nodes))) + 1
    new_link_id = int(wf.get("last_link_id", max(link[0] for link in wf["links"]))) + 1

    # Re-point the old link (unet -> next) at the LoRA node, add LoRA -> next.
    for link in wf["links"]:
        if link[0] == old_link:
            link[3], link[4] = new_node_id, 0
    wf["links"].append([new_link_id, new_node_id, 0, next_id, nxt["inputs"].index(model_in), "MODEL"])
    model_in["link"] = new_link_id

    ux, uy = (unet.get("pos") or [0, 0])[:2]
    wf["nodes"].append({
        "id": new_node_id,
        "type": "LoraLoaderModelOnly",
        "pos": [ux, uy + 140],
        "size": [320, 82],
        "flags": {},
        "order": unet.get("order", 0) + 1,
        "mode": 0,
        "inputs": [{"name": "model", "type": "MODEL", "link": old_link}],
        "outputs": [{"name": "MODEL", "type": "MODEL", "slot_index": 0, "links": [new_link_id]}],
        "properties": {"Node name for S&R": "LoraLoaderModelOnly",
                       "models": [{"name": lora_name, "url": lora_url, "directory": "loras"}]},
        "widgets_values": [lora_name, strength],
        "title": "FastWan LoRA (4 steps)",
    })
    wf["last_node_id"] = new_node_id
    wf["last_link_id"] = new_link_id
    return wf


def save_instead_of_preview(wf: dict, preview_id: int, drop: set[int], prefix: str) -> dict:
    """Turn a PreviewImage node into SaveImage and remove nodes that only show something."""
    wf = copy.deepcopy(wf)
    dead = {i["link"] for n in wf["nodes"] if n["id"] in drop for i in n.get("inputs") or []}
    wf["nodes"] = [n for n in wf["nodes"] if n["id"] not in drop]
    wf["links"] = [ln for ln in wf["links"] if ln[0] not in dead]
    for n in wf["nodes"]:
        for o in n.get("outputs") or []:
            o["links"] = [x for x in o.get("links") or [] if x not in dead]
        if n["id"] == preview_id:
            n.update(type="SaveImage", widgets_values=[prefix])
            n["properties"] = {"Node name for S&R": "SaveImage"}
    return wf


def main() -> None:
    src = TEMPLATES / "video_wan2_2_5B_ti2v.json"
    wf = json.loads(src.read_text(encoding="utf-8"))
    out = insert_model_lora(wf, unet_id=37, next_id=48, lora_name=FASTWAN_NAME, lora_url=FASTWAN_URL)
    dest = TEMPLATES / "video_wan2_2_5B_ti2v_fastwan.json"
    dest.write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
    print(f"wrote {dest.name}")

    found = list(TEMPLATES.parents[1].glob("engines/ComfyUI/.venv/**/templates/utility_birefnet_remove_background.json"))
    if found:
        wf = save_instead_of_preview(json.loads(found[0].read_text(encoding="utf-8")), 18, {20, 21}, "homefield_cutout")
        dest = TEMPLATES / "utility_birefnet_cutout.json"
        dest.write_text(json.dumps(wf, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
        print(f"wrote {dest.name}")


if __name__ == "__main__":
    main()
