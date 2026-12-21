# Pinned workflow templates

These are copies of official ComfyUI workflow templates from
[Comfy-Org/workflow_templates](https://github.com/Comfy-Org/workflow_templates) (MIT licence,
© Comfy Org). Homefield pins them so every install runs the exact workflows it was tested with,
even after the upstream templates change. Homefield fills in the prompts, images and sizes at run
time; the files here are unchanged copies, except:

- `video_wan2_2_5B_ti2v_fastwan.json`: made from `video_wan2_2_5B_ti2v.json` by
  `scripts/make_variant_templates.py`. It adds one `LoraLoaderModelOnly` node that loads the
  FastWan 5B LoRA ([Kijai/WanVideo_comfy](https://huggingface.co/Kijai/WanVideo_comfy), from
  [FastVideo](https://github.com/hao-ai-lab/FastVideo), Apache-2.0).

The model files the templates download keep their own licences; see the main README.

To refresh a template: `uv run homefield catalog --pin-templates` (needs the internet), then
`uv run homefield catalog --validate` and `uv run homefield test --all-modes`.
