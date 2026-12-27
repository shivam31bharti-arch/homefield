# GPU memory record: what fits in 12, 8 and 6 GB

> **Alert: Homefield was tested on one 12 GB card only** (NVIDIA GeForce RTX 5070 12 GB, 32 GB RAM, Windows 11). No real 8 GB or 6 GB card was
> available. A model can still fail on those cards, even where this page says "worked in our test".

This page holds two kinds of proof, kept apart:
1. **Measured here:** 137 runs on our card. For 8 GB and 6 GB we held that same card to a smaller size.
2. **Reported by others:** 139 facts with links, 32 of them from a real, named 8 GB or 6 GB card.

## The short answer

| Model | 8 GB card | 6 GB card |
|---|---|---|
| Z-Image Turbo | ✅ Worked in our test; people report it running on a real 8 GB card, with other files | ✅ Worked in our test; people report it running on a real 6 GB card, with other files |
| FLUX.3 Image Klein | ✅ Worked in our test | ✅ Worked in our test |
| FLUX.2 Klein 4B | ✅ Worked in our test | ✅ Worked in our test |
| BiRefNet (remove background) | ✅ Worked in our test; people report it running on a real 8 GB card | ✅ Worked in our test |
| Krea 2 Turbo | ✅ Worked in our test; people report it running on a real 8 GB card, with other files | ✅ Worked in our test |
| Ming Image 0.2 Design | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| MiniMax-H3-Image | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| Qwen-Image-Edit 2511 | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| Wan 2.2 5B | ✅ Worked in our test; people report it running on a real 8 GB card; people report failures on a real 8 GB card and 16 GB of RAM | ✅ Worked in our test |
| Wan 2.2 5B + FastWan | ✅ Worked in our test | ✅ Worked in our test |
| Wan 2.1 Fun Camera 1.3B | ✅ Worked in our test | ✅ Worked in our test |
| Wan 2.2 Fun Control 5B | ✅ Worked in our test | ✅ Worked in our test |
| LTX-2.5 | Not measured; people report it running on a real 8 GB card | Not measured, no report from a real 6 GB card found |
| MiniMax H3 (Pika Flex) | ✅ Worked in our test; people report it running on a real 8 GB card, with other files | ✅ Worked in our test; people report it running on a real 6 GB card, with other files |
| MiniMax H3 (full quality) | Not measured; people report it running on a real 8 GB card, with other files | Not measured; people report it running on a real 6 GB card, with other files |
| FastH3 (8-step) | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| Wan Animate 2 (distilled) | ❌ Did not fit in our test | ❌ Did not fit in our test |
| SCAIL-2 Character Replacement | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| LTX-2.3 Talking Avatar | ✅ Worked in our test; people report it running on a real 8 GB card, with other files | ❌ Did not fit in our test |
| InfiniteTalk (two speakers) | Not measured; people report it running on a real 8 GB card, with other files | Not measured; people report failures on a real 6 GB card |
| VoxCPM2 | ✅ Worked in our test; people report it running on a real 8 GB card | ❌ Did not fit in our test |
| Kokoro (CPU) | ✅ Worked in our test | ✅ Worked in our test |
| ACE Music V1 Flash | ✅ Worked in our test | ✅ Worked in our test |
| ACE-Step 1.5 | ✅ Worked in our test | ✅ Worked in our test; people report it running on a real 6 GB card, with other files |
| MiniMax Music 3 | Not measured, no report from a real 8 GB card found | Not measured, no report from a real 6 GB card found |
| Stable Audio 3 (sound effects) | Not measured; people report it running on a real 8 GB card | Not measured, no report from a real 6 GB card found |
| SeedVR2 3B | ✅ Worked in our test, except “Upscale a video”, which is switched off there | ✅ Worked in our test, except “Upscale a video”, which is switched off there |
| SeedVR2 7B | ✅ Worked in our test | ✅ Worked in our test |
| RelayVSR | ✅ Worked in our test, except “Upscale a video 4x”, which is switched off there; people report it running on a real 8 GB card | ✅ Worked in our test, except “Upscale a video 4x”, which is switched off there |
| FILM Frame Interpolation | ✅ Worked in our test | ✅ Worked in our test |
| Real-ESRGAN x4 | ✅ Needs no graphics card | ✅ Needs no graphics card |

"Worked in our test" means: the job finished and gave a proper result on our 12 GB card held to that size, in a PC with 32 GB of RAM.
It is not a promise for a real card. "Not measured" models are the ones we had not downloaded.

## Measured here

Each cell shows the most GPU memory the job used and how long it took. The last column is the computer memory (RAM) of the whole PC at
the busiest moment, with Windows and normal apps open (they take 9 to 14 GB here).

| Model | Job | Result size | 12 GB card | held to 8 GB | held to 6 GB | Most RAM in use |
|---|---|---|---|---|---|---|
| Kokoro (CPU) | Voice, 8 seconds | sound | no GPU used, 2 s | no GPU used, 2 s | no GPU used, 3 s | 11 GB |
| VoxCPM2 | Voice, 7 seconds | sound | 5.8 GB, 42 s | 5.7 GB, 38 s | **out of memory** | 22 GB |
| VoxCPM2 | Voice, long text | sound | not measured | 7.1 GB, 66 s | not measured | 25 GB |
| BiRefNet (remove background) | Remove a background | 1120×837 | 2.3 GB, 3 s | 2.3 GB, 3 s | 3.3 GB, 3 s | 12 GB |
| BiRefNet (remove background) | Remove a background, 4 MP picture | 1840×2112 | not measured | 3.3 GB, 3 s | 2.4 GB, 7 s | 13 GB |
| Z-Image Turbo | Picture, Standard | 992×992 | 9.6 GB, 18 s | 7.2 GB, 17 s | 5.1 GB, 18 s | 14 GB |
| Z-Image Turbo | Picture, High | 1680×944 | 10.0 GB, 25 s | 7.2 GB, 24 s | 5.2 GB, 24 s | 16 GB |
| SeedVR2 7B | Enlarge a small picture 4x | 1840×2112 | 10.5 GB, 14 s | 7.2 GB, 14 s | 5.2 GB, 14 s | 17 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 4 MP | 1858×2132 | not measured | not measured | 5.2 GB, 15 s | 19 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 6 MP | 2282×2618 | not measured | 7.2 GB, 20 s | 5.2 GB, 19 s | 19 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 8 MP | 2630×3020 | not measured | 7.2 GB, 23 s | 5.2 GB, 23 s | 20 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 12 MP | 3220×3696 | not measured | 7.2 GB, 31 s | not measured | 21 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 16 MP | 3716×4266 | 11.0 GB, 73 s | **out of memory**, so Homefield never asks for it | not measured | 25 GB |
| SeedVR2 7B | Enlarge a 4 MP picture to 24 MP | 4562×5238 | 10.8 GB, 67 s | not measured | not measured | 26 GB |
| SeedVR2 7B | Enlarge a 4 MP picture 4x (62 MP) | none | **out of memory**, so Homefield never asks for it | **out of memory**, so Homefield never asks for it | **out of memory**, so Homefield never asks for it | 31 GB |
| FLUX.2 Klein 4B | Edit a picture | 944×1088 | 10.4 GB, 10 s | 7.2 GB, 10 s | 5.3 GB, 11 s | 15 GB |
| FLUX.2 Klein 4B | Edit a 4 MP picture, High | 944×1088 | not measured | 7.2 GB, 12 s | 5.3 GB, 15 s | 14 GB |
| Krea 2 Turbo | Picture, Standard | 1024×1024 | 9.9 GB, 34 s | 7.3 GB, 34 s | 5.3 GB, 34 s | 23 GB |
| Krea 2 Turbo | Picture, High | 1672×944 | 10.1 GB, 44 s | 7.3 GB, 46 s | 5.3 GB, 44 s | 27 GB |
| Krea 2 Turbo | Copy a style, High | 1672×944 | not measured | 7.3 GB, 79 s | not measured | 24 GB |
| FLUX.3 Image Klein | Picture, Standard | 1024×1024 | 10.6 GB, 23 s | 7.2 GB, 24 s | 4.9 GB, 24 s | 14 GB |
| FLUX.3 Image Klein | Edit a picture | 944×1088 | 9.8 GB, 40 s | 7.3 GB, 40 s | 5.3 GB, 40 s | 17 GB |
| FLUX.3 Image Klein | Picture, High | 1664×944 | 10.6 GB, 32 s | 6.8 GB, 33 s | 5.1 GB, 32 s | 19 GB |
| FLUX.3 Image Klein | Edit a 4 MP picture, High | 944×1088 | not measured | 7.2 GB, 41 s | not measured | 15 GB |
| FILM Frame Interpolation | Smoother motion, 4 s clip | 832×480 | 2.2 GB, 12 s | 2.2 GB, 12 s | 2.2 GB, 12 s | 15 GB |
| ACE Music V1 Flash | Song, 60 seconds | sound | 8.4 GB, 151 s | 7.2 GB, 153 s | 5.3 GB, 150 s | 14 GB |
| ACE Music V1 Flash | Song, 2 minutes | sound | not measured | 7.3 GB, 279 s | not measured | 15 GB |
| Wan 2.1 Fun Camera 1.3B | Camera move, 3 s, Standard | 592×672 | 10.1 GB, 105 s | 7.3 GB, 106 s | 5.3 GB, 105 s | 18 GB |
| Wan 2.1 Fun Camera 1.3B | Camera move, 5 s, High | 592×672 | not measured | 7.2 GB, 212 s | 5.3 GB, 212 s | 22 GB |
| Wan 2.2 5B + FastWan | Photo to video, 3 s, Standard | 896×1024 | 10.8 GB, 50 s | 7.3 GB, 63 s | 5.4 GB, 61 s | 25 GB |
| Wan 2.2 5B + FastWan | Photo to video, 5 s, Standard | 896×1024 | 11.1 GB, 114 s | 7.5 GB, 105 s | 5.3 GB, 103 s | 28 GB |
| Wan 2.2 5B + FastWan | Text to video, 5 s, High | 1280×704 | not measured | 7.3 GB, 104 s | not measured | 22 GB |
| MiniMax H3 (Pika Flex) | Photo to video with sound, 5 s, Standard | 1120×640 / 736×416 | 10.2 GB, 341 s | 7.3 GB, 152 s | 5.4 GB, 155 s | 30 GB |
| MiniMax H3 (Pika Flex) | Photo to video with sound, 4 s, High | 832×480 | not measured | 7.2 GB, 177 s | not measured | 29 GB |
| MiniMax H3 (Pika Flex) | Photo to video with sound, 8 s, Draft | 608×320 | not measured | 7.2 GB, 154 s | not measured | 29 GB |
| RelayVSR | Enlarge a 4 s clip 2x | 1664×960 | 8.8 GB, 42 s | 7.2 GB, 43 s | 5.2 GB, 43 s | 20 GB |
| RelayVSR | Enlarge a 4 s clip 4x | 3328×1920 | 10.7 GB, 205 s | **out of memory**, so Homefield switches this job off | **out of memory**, so Homefield switches this job off | 28 GB |
| RelayVSR | Enlarge a 480p clip of 10 s 2x | 1664×960 | not measured | 7.2 GB, 93 s | 5.2 GB, 92 s | 20 GB |
| RelayVSR | Enlarge a 720p clip of 5 s 2x | 2560×1440 | not measured | 7.2 GB, 126 s | **out of memory**, so Homefield never asks for it | 21 GB |
| RelayVSR | Enlarge a 720p clip of 10 s 2x | 2560×1440 | 10.2 GB, 244 s | **out of memory**, so Homefield never asks for it | not measured | 26 GB |
| RelayVSR | Enlarge a 1080p clip of 5 s 2x | 3840×2160 | 11.2 GB, 343 s | **out of memory**, so Homefield never asks for it | **out of memory**, so Homefield never asks for it | 28 GB |
| RelayVSR | Enlarge a 480p clip of 10 s 4x | 3328×1920 | 10.6 GB, 429 s | not measured | not measured | 31 GB |
| RelayVSR | Enlarge a 720p clip of 5 s 4x | none | **out of memory**, so Homefield never asks for it | not measured | not measured | 31 GB |
| LTX-2.3 Talking Avatar | Talking photo, 8 s, Standard | 1280×704 | 10.2 GB, 153 s | 7.3 GB, 184 s | **over the limit** (6.4 GB) | 30 GB |
| LTX-2.3 Talking Avatar | Talking photo, 20 s, High (same size as Standard) | 1280×704 | 10.6 GB, 517 s | **out of memory**, so Homefield never asks for it | not measured | 31 GB |
| LTX-2.3 Talking Avatar | Talking photo, 12 s, Standard | 1280×704 | not measured | **over the limit** (8.2 GB), so Homefield never asks for it | not measured | 30 GB |
| LTX-2.3 Talking Avatar | Talking photo, 20 s, Draft | 832×448 | not measured | 7.3 GB, 190 s | not measured | 30 GB |
| LTX-2.3 Talking Avatar | Talking photo, 30 s, Draft | 832×448 | 10.4 GB, 220 s | **over the limit** (8.4 GB), so Homefield never asks for it | not measured | 31 GB |
| LTX-2.3 Talking Avatar | Talking photo, 15 s, Standard | none | not measured | **out of memory**, so Homefield never asks for it | not measured | 27 GB |
| LTX-2.3 Talking Avatar | Talking photo, 30 s, Standard | none | **out of memory**, so Homefield never asks for it | not measured | not measured | 31 GB |
| Wan 2.2 Fun Control 5B | Motion transfer, 3 s, Standard | 928×544 | 10.3 GB, 113 s | 7.2 GB, 113 s | 5.3 GB, 138 s | 30 GB |
| Wan 2.2 Fun Control 5B | Motion transfer, 5 s, High | 1280×704 | not measured | 7.4 GB, 441 s | not measured | 26 GB |
| Wan 2.2 Fun Control 5B | Restyle a video, 5 s, High | 1280×704 | not measured | 7.4 GB, 476 s | not measured | 26 GB |
| Wan 2.2 5B | Text to video, 3 s, Standard | 1280×704 | 10.5 GB, 201 s | 7.5 GB, 215 s | 5.4 GB, 216 s | 27 GB |
| Wan 2.2 5B | Text to video, 5 s, High | 1280×704 | not measured | 7.4 GB, 407 s | not measured | 21 GB |
| Wan Animate 2 (distilled) | Motion transfer, first 3 s of a clip | 368×640 | 11.2 GB, 264 s | **out of memory** | **out of memory** | 29 GB |
| SeedVR2 3B | Enlarge a small picture 4x | 1840×2112 | 8.9 GB, 17 s | 6.6 GB, 17 s | 5.2 GB, 17 s | 14 GB |
| SeedVR2 3B | Enlarge a 4 MP picture | 4562×5238 / 2630×3020 | 10.2 GB, 63 s | 7.1 GB, 25 s | 5.2 GB, 25 s | 25 GB |
| SeedVR2 3B | Enlarge a 4 s clip | none | **too slow**, so Homefield switches this job off | **out of memory**, so Homefield switches this job off | **out of memory**, so Homefield switches this job off | 29 GB |
| SeedVR2 3B | Enlarge a 5 s clip | none | **too slow**, so Homefield switches this job off | **out of memory**, so Homefield switches this job off | **out of memory**, so Homefield switches this job off | 31 GB |
| ACE-Step 1.5 | Song, 60 seconds | sound | 9.7 GB, 16 s | 7.1 GB, 15 s | 5.1 GB, 15 s | 14 GB |
| ACE-Step 1.5 | Song, 2 minutes | sound | 10.2 GB, 22 s | 7.1 GB, 24 s | 5.2 GB, 24 s | 20 GB |

**How we held the card to a smaller size.** The engine (ComfyUI) was told the card has 8 GB (or 6 GB) and was refused more than
7.1 GB (or 5.1 GB), because Windows and other apps take about 0.9 GB of a real card. The numbers are not the setting: they are the
memory Windows says the process really used, read 2 to 3 times a second. Every result file was opened to make sure it holds a real
picture, clip or sound. The engine was emptied between jobs, and only one job ran at a time.

"Over the limit" means the job finished, but used more memory than a real card of that size has.

**How to read the GB numbers.** The engine fills whatever memory it gets and moves the rest to computer memory (RAM). So "7.2 GB" under
"held to 8 GB" doesn't mean the job needs 7.2 GB: it means the job finished without going over the limit. Compare the times instead.

**Do these numbers match real cards?** Where we could compare, yes:
- VoxCPM2 used 5.7 GB in our 8 GB test. A person with a real RTX 4060 Laptop 8 GB measured 5.1 to 5.7 GB ([VoxCPM2](#voxcpm2)).
- Wan 2.2 5B filled 7.5 GB (7,686 MB) of a real RTX 3070 Ti 8 GB ([Wan 2.2 5B](#wan-22-5b)); the same model used 7.5 GB in our 8 GB test.

**What this can't show.** A real 8 GB or 6 GB card is usually also an older and slower chip, often in a laptop with 16 GB of RAM. Big
models borrow computer memory: they need the RAM listed in the studio, and a large Windows page file helps. Times will be longer.
Our PC has 32 GB of RAM, so with 16 GB a job can fail where this table says it worked.

Raw data: [runs.json](gpu-memory/runs.json).

## Reported by others

Every link was opened again by a script on 23 December 2026, and a fact was kept only if the words that prove it were on the page.
"Other files" means a smaller or different version of the model than the one Homefield downloads.

### Z-Image Turbo

- On a real 6 GB RTX 2060 with 32 GB RAM, BF16 in ComfyUI made a 1024x1024 image in about 49-50 s with 5.8 GB peak. *(other files)* ([source](https://note.com/lowvramlab/n/n2564b6aa5b8f?hl=en))
- On an 8 GB RTX 3070, BF16 (larger than our INT8) ran, and still ran when free VRAM was squeezed to 4, 3 and 2 GB. *(other files)* ([source](https://raw.githubusercontent.com/laxshmate/genmodelfit/main/docs/accuracy.md), 2026-11-02)
- On a 12 GB RTX 3060 with 64 GB RAM it averaged 21.6 s per image (precision not confirmed). *(other files)* ([source](https://games.mediapixel.kr/blog/qwen-image-2-1-vs-image-models-rtx-3060-12gb))
- The maker says the model fits comfortably in 16 GB consumer cards. *(other files)* ([source](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo))
- The INT8 diffusion file our template loads is 6.20 GB. ([source](https://huggingface.co/Comfy-Org/z_image_turbo/tree/main))

### FLUX.3 Image Klein

- The maker points 8 GB cards such as the RTX 3070 to the INT8 ComfyUI files. ([source](https://raw.githubusercontent.com/black-forest-labs/flux-3-image-klein/main/README.md))
- INT8 ran within 8 GiB without the prompt upsampler (the setting our catalog uses). ([source](https://insiderllm.com/guides/flux-locally-complete-guide/))
- With the upsampler on, the image model and even the smallest upsampler file do not fit together on 8 GiB (stated, not measured). *(other files)* ([source](https://insiderllm.com/guides/flux-locally-complete-guide/))
- A GGUF Q3_K build in stable-diffusion.cpp peaked at 6.8 GB at 1024x1024, above a 6 GB card. *(other files)* ([source](https://huggingface.co/DogukanUrker/FLUX.3-Image-Klein-GGUF))
- The INT8 diffusion file our template loads is 5.83 GB. ([source](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy/tree/main))

### FLUX.2 Klein 4B

- The same tests ran klein 4B BF16 within 8 GiB with some offload. *(other files)* ([source](https://insiderllm.com/guides/flux-locally-complete-guide/))
- On a 12 GB RTX 3060 the BF16 4B made a 1024x1024 image in 6.7 s. *(other files)* ([source](https://insiderllm.com/guides/flux-locally-complete-guide/))
- The maker card states about 13 GB VRAM for the full-precision diffusers path. *(other files)* ([source](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B))
- ComfyUI docs report 8.4 GB VRAM use for the distilled 4B on an RTX 5090. *(other files)* ([source](https://docs.comfy.org/tutorials/flux/flux-2-klein.md))
- The FP8 diffusion file our template loads is 4.07 GB. ([source](https://huggingface.co/black-forest-labs/FLUX.2-klein-4b-fp8/tree/main))

### BiRefNet (remove background)

- On an 8 GB RTX 3070 the ComfyUI background removal template ran with 1.25 GB torch peak in 2.1 s (GPU-wide rise 3.55 GB). ([source](https://raw.githubusercontent.com/laxshmate/genmodelfit/main/src/genmodelfit/data/measurements.json), 2026-10-19)
- The BiRefNet file our template loads is 0.44 GB. ([source](https://huggingface.co/Comfy-Org/BiRefNet/tree/main))

### Krea 2 Turbo

- A ComfyUI pull request author reports 16 of 16 Krea 2 generations completed on an 8 GB RTX 2080 (files not stated). *(other files)* ([source](https://github.com/Comfy-Org/ComfyUI/pull/17848), 2026-11-19)
- A blog says 8 GB needs text-encoder CPU offload, about 25 s per image (no card or method given). *(other files)* ([source](https://hoangyell.com/krea-2-turbo-comfyui-guide/))
- On a 12 GB RTX 3060 (48 GB RAM) Turbo INT8 ConvRot averaged 19.34 s per image. ([source](https://note.com/sepiablue/n/n8a0b20850ca7?hl=en))
- FP8 Turbo ran on a 12 GB RTX 3060 with 64 GB RAM; the author did not test 32 GB or less. *(other files)* ([source](https://games.mediapixel.kr/blog/krea2-turbo-comfyui-low-vram-guide))
- The INT8 diffusion file our template loads is 13.49 GB. ([source](https://huggingface.co/Comfy-Org/Krea-2/tree/main))

### Ming Image 0.2 Design

- The maker validated its own (non-ComfyUI) stack only on one 80 GiB GPU. *(other files)* ([source](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design))
- The INT8 diffusion file our template loads is 6.18 GB. ([source](https://huggingface.co/Comfy-Org/Ming-Image/tree/main))
- The INT8 Ling text encoder file our template loads is 19.51 GB. ([source](https://huggingface.co/Comfy-Org/Ming-Image/tree/main))
- The Qwen3.8 27B text encoder the official template also file our template loads is 17.29 GB. ([source](https://huggingface.co/Comfy-Org/Qwen3.8-27B/tree/main))

### MiniMax-H3-Image

- With the card filled to leave 8 GB, and an NVFP4 text encoder, 16 MP images used at most 3.7 GB VRAM with 24 GB system RAM. *(other files)* ([source](https://huggingface.co/vyrekai/minimax-h3-image-comfyui-workflows))
- On a 12 GB RTX 4070 SUPER with the INT8 files, about 41 GB of system RAM was in use. ([source](https://huggingface.co/Comfy-Org/MiniMax-H3-Image/tree/main), 2026-11-11)
- The INT8 diffusion file our template loads is 20.98 GB. ([source](https://huggingface.co/Comfy-Org/MiniMax-H3-Image/tree/main))
- The INT8 32B text encoder file our template loads is 27.14 GB. ([source](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main))

### Qwen-Image-Edit 2511

- The same author says 12 GB should be enough with a Q3 GGUF. *(other files)* ([source](https://note.com/mayu_hiraizumi/n/n89a343aa1f49?hl=en))
- On an RTX 5060 Ti (VRAM size not stated) a Q4_K_M GGUF edit took about 30 s. *(other files)* ([source](https://note.com/mayu_hiraizumi/n/n89a343aa1f49?hl=en))
- The INT8 diffusion file our template loads is 20.50 GB. ([source](https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/tree/main))
- The FP8 text encoder file our template loads is 9.38 GB. ([source](https://huggingface.co/Comfy-Org/HunyuanVideo_1.5_repackaged/tree/main))

### Wan 2.2 5B

- ComfyUI docs say the 5B version fits on 8 GB of VRAM with native offloading. ([source](https://docs.comfy.org/tutorials/video/wan/wan2_2.md))
- An 8 GB RTX 3070 Ti made a 1280x704, 121-frame clip with the fp16 model in 10 min 52 s, with one VAE decode retry in tiled mode. ([source](https://www.alexanderharte.com/wan-2-2-comfyui-guide/), 2026-10-16)
- At 832x480 and 49 frames on 8 GB, the peak was 7,686 MiB and the run took 73 s. ([source](https://www.alexanderharte.com/wan-2-2-comfyui-guide/), 2026-10-16)
- With 8 GB VRAM and 16 GB RAM, ComfyUI crashed silently on the 5B template. ([source](https://github.com/Comfy-Org/ComfyUI/issues/10140), 2025-10-01)
- The same reporter fixed the crash by freeing SSD space and raising the Windows page file to 50 GB. ([source](https://github.com/Comfy-Org/ComfyUI/issues/10140))
- The maker's own Python code (not ComfyUI) needs at least 24 GB of VRAM for the 5B model. *(other files)* ([source](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B))
- Model wan2.2_ti2v_5B_fp16.safetensors is 10.00 GB on disk. ([source](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/tree/main))

### Wan 2.2 5B + FastWan

- A FastWan 5B LoRA Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors is 0.66 GB on disk. *(other files)* ([source](https://huggingface.co/Kijai/WanVideo_comfy/tree/main))

### Wan 2.1 Fun Camera 1.3B

- ComfyUI docs time the 1.3B camera model at about 72 s for 81 frames at 512x512 on an RTX 4090. ([source](https://docs.comfy.org/tutorials/video/wan/fun-camera.md))
- Model wan2.1_fun_camera_v1.1_1.3B_bf16.safetensors is 3.23 GB on disk. ([source](https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/tree/main))

### Wan 2.2 Fun Control 5B

- A blog (no measurements shown) puts the floor for 5B Fun Control and Inpaint at 10 GB of VRAM. *(other files)* ([source](https://apatero.com/blog/wan22-5b-fun-control-inpaint-comfyui-guide-2025))
- Model wan2.2_fun_control_5B_bf16.safetensors is 10.00 GB on disk. ([source](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/tree/main))

### LTX-2.5

- A blog relays a community report of a 6 GB card with 44 GB RAM making 720p 10-second clips, heavily offloaded. *(other files)* ([source](https://runaihome.com/blog/ltx-2-5-local-ai-video-hardware-guide-2026/), 2026-08-19)
- An RTX 4060 8 GB with 32 GB RAM ran LTX-2.5 in ComfyUI. ([source](https://note.com/techno_aichannel/n/n7807617eb999?hl=en), 2026-08-19)
- On that 8 GB card a 6-second 1280x704 clip at 24 fps took about 4 minutes. ([source](https://note.com/techno_aichannel/n/n7807617eb999?hl=en), 2026-08-19)
- ComfyUI docs warn the default diffusion video VAE cannot be offloaded and may run out of memory; a lighter conv VAE is offered. ([source](https://docs.comfy.org/tutorials/video/ltx/ltx-2-5.md))
- Distilled int8 transformer ltx-2.5-22b-distilled-transformer-comfy-int8-convrot.safetensors is 21.50 GB on disk. ([source](https://huggingface.co/Lightricks/LTX-2.5/tree/main))
- Int8 text encoder gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors is 15.37 GB on disk. ([source](https://huggingface.co/Lightricks/LTX-2.5/tree/main))

### MiniMax H3 (Pika Flex)

- The same guide says 6 GB cards with 24 GB+ RAM work with an INT4 model (not our files) and run out of memory above about 0.4 MP. *(other files)* ([source](https://raw.githubusercontent.com/wildminder/awesome-minimax-H3/main/guides/minimax-h3-performance.md))
- A community guide lists a 4060 laptop 8 GB running base H3 pruned int8 (not Pika Flex) in about 10-15 minutes. *(other files)* ([source](https://raw.githubusercontent.com/wildminder/awesome-minimax-H3/main/guides/minimax-h3-performance.md))
- Base model minimax_h3_fl2va_pruned_int8_convrot.safetensors is 20.97 GB on disk. ([source](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main))

### MiniMax H3 (full quality)

- The same summary lists a 6 GB 3060 Laptop with 32 GB RAM at about 700 s for 5 s at 480p. *(other files)* ([source](https://www.virse.ai/blog/minimax-h3-reddit-review))
- The same summary lists 6 GB VRAM with 16 GB RAM taking 51 minutes for a 5 s 0.2 MP clip. *(other files)* ([source](https://www.virse.ai/blog/minimax-h3-reddit-review))
- A guide relays a user running H3 on a 6 GB RTX 2060 at about 12 minutes per clip with visibly soft detail. *(other files)* ([source](https://www.mindstudio.ai/blog/minimax-h3-run-locally-guide))
- A summary of Reddit tests lists an RTX 3070 8 GB with 32 GB RAM making a 5 s 0.4 MP I2V clip in about 9-10 minutes. *(other files)* ([source](https://www.virse.ai/blog/minimax-h3-reddit-review))
- Vendor telemetry shows H3 image-to-video at 1344x768, 5 s, typically taking 11 minutes on a 12 GB RTX 5070. *(other files)* ([source](https://www.simpligen.io/gpu/rtx-5070-12gb))
- ComfyUI says dynamic VRAM offloading lets H3 run locally on a card like the RTX 3060. ([source](https://blog.comfy.org/p/minimax-h3-day-0-support-in-comfyui))

### FastH3 (8-step)

- Base H3 (not FastH3) peaked at 11,649 MiB VRAM and 43,587 MiB system RAM on a 3060 12 GB. *(other files)* ([source](https://www.genvidkit.com/blog/fasth3-vram-requirements))
- The FastH3 templates at 15 s and 1344x768 ran out of memory on a 12 GB RTX 3060. ([source](https://github.com/Comfy-Org/ComfyUI/issues/17703), 2026-11-11)
- The four int8 files the FastH3 templates load total 41.23 GB, so 12-24 GB cards rely on offloading to system RAM. ([source](https://www.genvidkit.com/blog/fasth3-vram-requirements))

### Wan Animate 2 (distilled)

- Our own 12 GB card (RTX 5070, 32 GB RAM, 368×640, 81 frames): between 264 s and 20 min 38 s for the same kind of clip. In the slow runs
  the card was full and Windows moved parts of the model back and forth. (26 December 2026)
- A guide (no timings measured) calls 8 GB not realistic even with a Q2_K GGUF. *(other files)* ([source](https://localaimaster.com/blog/wan-animate-2-local-guide), 2026-09-06)
- A third-party GGUF repo says its quants let the model run on 8-12 GB cards (no test shown). *(other files)* ([source](https://huggingface.co/realrebelai/Wan-Animate-2_GGUFs))
- A workflow author measured 11.4 GB VRAM and 17.5 GB RAM peaks for Wan Animate 2 distilled int8 on a 3060 12 GB. ([source](https://civitai.com/api/v1/models/3050292), 2026-11-16)
- Model wan_animate_2_distill_int8_convrot.safetensors is 16.65 GB on disk. ([source](https://huggingface.co/Comfy-Org/Wan-Animate-2/tree/main))

### SCAIL-2 Character Replacement

- SCAIL-2 int8 character swap was tested working on an RTX 3060 12 GB with 32 GB RAM. ([source](https://civitai.com/api/v1/models/3050130), 2026-11-15)
- A guide says the full fp16/fp8 SCAIL-2 checkpoint needs 16 GB+ (tested only on a 4090). *(other files)* ([source](https://www.earngenix.com/workflows/scail-2-comfyui-motion-transfer), 2026-07-22)
- Model wan2.1_14B_SCAIL_2_int8_convrot.safetensors is 16.65 GB on disk. ([source](https://huggingface.co/Comfy-Org/SCAIL-2/tree/main))
- NVFP4 variant wan2.1_14B_SCAIL_2_nvfp4_mxpf8_mix.safetensors is 11.02 GB on disk. *(other files)* ([source](https://huggingface.co/Comfy-Org/SCAIL-2/tree/main))

### LTX-2.3 Talking Avatar

- LTX-2.3 ran on an RTX 4060 8GB with 32GB RAM; 15 s at 1280x720 worked but 17 s ran out of memory (not stated to be the audio-to-video template). *(other files)* ([source](https://note.com/techno_aichannel/n/n9a94150f67b8?hl=en), 2026-05-09)
- On that RTX 4060 8GB a second of 1280x720 video took about 2 minutes. *(other files)* ([source](https://note.com/techno_aichannel/n/n9a94150f67b8?hl=en), 2026-05-09)
- A GGUF Q4_K_M low-VRAM workflow (not our fp8 files) peaked at 8.1GB in the first pass on an 8GB card. *(other files)* ([source](https://aistudynow.com/how-to-run-ltx-2-3-on-an-8gb-gpu-without-oom-errors/), 2026-05-08)
- Lightricks' own ComfyUI node README lists a CUDA GPU with 32GB+ VRAM as a prerequisite. *(other files)* ([source](https://raw.githubusercontent.com/Lightricks/ComfyUI-LTXVideo/master/README.md))
- The image+audio-to-video template's checkpoint ltx-2.3-22b-dev-fp8 is listed at 27.14 GB. ([source](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/video_ltx2_3_ia2v.json))

### InfiniteTalk (two speakers)

- The original (non-ComfyUI) InfiniteTalk app stopped while creating the model on an RTX 3050 6GB laptop-class setup. *(other files)* ([source](https://github.com/MeiGen-AI/InfiniteTalk/issues/66), 2025-09-01)
- A commenter says it can run on a 4060 8GB (second-hand, via Wan2GP context, no settings given). *(other files)* ([source](https://github.com/MeiGen-AI/InfiniteTalk/issues/83), 2025-09-06)
- A commenter says Wan2GP (not ComfyUI) can make an 81-frame InfiniteTalk video with 8GB VRAM. *(other files)* ([source](https://github.com/MeiGen-AI/InfiniteTalk/issues/25), 2025-08-24)
- A vendor guide advises against InfiniteTalk on 6GB or 8GB cards. *(other files)* ([source](https://aigcpanel.com/en/document/229))
- Two-person ComfyUI InfiniteTalk (int8 DiT, fp8 T5, 40 blocks swapped) on a 3060 12GB took about 464 s for a 3-second clip in WSL2 with a 9.44GB peak (604.6 s on native Windows). *(other files)* ([source](https://aigcpanel.com/en/document/229))
- That vendor says its ComfyUI builds need at least 32GB system RAM, 64GB recommended. *(other files)* ([source](https://aigcpanel.com/en/document/229))
- The template's Wan 2.1 I2V 14B 480p fp8 base model is listed at 15.5 GB, larger than any 8GB or 12GB card. ([source](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/video_wan2_1_infinitetalk.json))

### VoxCPM2

- A 6GB 3060 laptop report of 700 s for 29 s of audio (older VoxCPM; PyTorch was the CPU build, so it says nothing about VRAM fit). *(other files)* ([source](https://github.com/OpenBMB/VoxCPM/issues/60), 2025-10-03)
- OpenBMB's README lists about 8GB VRAM for VoxCPM2 and about 6GB for VoxCPM 1.5. ([source](https://raw.githubusercontent.com/OpenBMB/VoxCPM/main/README.md))
- On an RTX 4060 Laptop 8GB (Windows 11) VoxCPM2 bf16 used about 5.1-5.7GB of VRAM. ([source](https://raw.githubusercontent.com/VTT789/khmer-voice-studio-voxcpm2/main/README.md))
- Two model instances do not fit on that 8GB card and give CUDA out of memory. ([source](https://raw.githubusercontent.com/VTT789/khmer-voice-studio-voxcpm2/main/README.md))
- (Turkish) On a 4060 Laptop 8GB, encoding a 30 s reference needs 1.2GB more, and with desktop apps holding 0.6-1.3GB the card fills and a sentence slows from 3.5 s to 40 s-10 min. ([source](https://github.com/Baglare/VoxForge/pull/15))

### Kokoro (CPU)

- Kokoro has 82 million parameters and is described as lightweight; the model card states no VRAM or RAM requirement. ([source](https://huggingface.co/hexgrad/Kokoro-82M))
- kokoro-onnx reports near real-time speed on an Apple M1. *(other files)* ([source](https://raw.githubusercontent.com/thewh1teagle/kokoro-onnx/main/README.md))
- A CPU-only benchmark ran Kokoro on a 4-core Xeon with 15.6GB RAM and no GPU. *(other files)* ([source](https://raw.githubusercontent.com/gauravvij/kokoro-tts-vs-supertonic-3-tts/main/README.md))
- kokoro-v1_0.pth is 327,212,226 bytes. ([source](https://huggingface.co/hexgrad/Kokoro-82M/tree/main))

### ACE Music V1 Flash

- The maker states the acemusic app runs down to an 8GB laptop GPU (its own app with INT4 LM, not the ComfyUI int8 file). *(other files)* ([source](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash))
- In the maker's app an 8GB card runs with --staged, 4.2 GiB at once; this was emulated on an RTX 3080. *(other files)* ([source](https://raw.githubusercontent.com/ACE-Music/ACE-Music-V1-Flash/main/docs/INSTALL.md))
- ComfyUI Wiki says the acemusic app goes down to 8GB by choosing an INT4 language model. *(other files)* ([source](https://comfyui-wiki.com/en/news/2026-12-11-ace-music-v1-flash), 2026-12-11)
- The maker's app failed to load its language model on a GTX 1080 8GB (GPU too old for the quantization). *(other files)* ([source](https://github.com/ACE-Music/ACE-Music-V1-Flash/issues/184), 2026-12-18)
- In ComfyUI on ROCm a 16GB card ran out of memory and only finished with tiled VAE decode just under 16GB (AMD, not NVIDIA). ([source](https://github.com/Comfy-Org/ComfyUI/issues/18409), 2026-12-12)
- The ComfyUI int8 checkpoint is 6,916,029,163 bytes. ([source](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash/tree/main))

### ACE-Step 1.5

- The maker says ACE-Step 1.5 runs locally with under 4GB VRAM. *(other files)* ([source](https://raw.githubusercontent.com/ace-step/ACE-Step-1.5/main/README.md))
- For 6GB or less the maker disables the LM and requires INT8 and full CPU offload (its own app). *(other files)* ([source](https://raw.githubusercontent.com/ace-step/ACE-Step-1.5/main/docs/en/GPU_COMPATIBILITY.md))
- The maker's REST API stalled at audio decode on a 3060 Laptop 6GB in repeated 10 s tests. *(other files)* ([source](https://github.com/ace-step/ACE-Step-1.5/issues/1235), 2026-06-04)
- On an RTX 2060 6GB with 16GB RAM and CPU offload, one 30 s cover left about 33.6GB of private memory (RAM leak). *(other files)* ([source](https://github.com/ace-step/ACE-Step-1.5/discussions/1293))
- In an early ComfyUI version the text encode step took about 14 minutes for 2 minutes of audio on an RTX 2060 with 32GB RAM. *(other files)* ([source](https://github.com/Comfy-Org/ComfyUI/issues/12271), 2026-02-04)
- The ComfyUI all-in-one turbo checkpoint is listed at 9.34 GB. ([source](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/audio_ace_step_1_5_checkpoint.json))

### MiniMax Music 3

- MiniMax says that with Diffusers CPU offload and layer streaming of the language model it fits 8GB cards. *(other files)* ([source](https://huggingface.co/MiniMaxAI/MiniMax-Music3))
- ComfyUI with original files, capped to 8GB on an L40S with dynamic VRAM off, made a 10 s song in 80 s using 24GB RAM (12GB cap: 39 s, 15GB RAM). *(other files)* ([source](https://huggingface.co/neuregex/MiniMax-Music-3-w4a8-comfy))
- A GGUF repackager estimates Q4_K_M DiT for 8GB cards (estimate, not a test). *(other files)* ([source](https://huggingface.co/TeamAudiyo/MM3-GGUF))
- Same test at a 12GB cap: original files 39 s and 15GB RAM. *(other files)* ([source](https://huggingface.co/neuregex/MiniMax-Music-3-w4a8-comfy))
- The pruned int8 text encoder is 9,196,611,886 bytes, larger than an 8GB card. ([source](https://huggingface.co/Comfy-Org/MiniMax-Music-3/tree/main))

### Stable Audio 3 (sound effects)

- ComfyUI with Stable Audio 3 Medium on an RTX 3070 8GB made a 150 s track in about 38-48 s. ([source](https://freecraftlog.com/comfyui-stable-audio-3-guide/), 2026-05-21)
- A user with an 8GB RTX 5060 Laptop chose Small-SFX because of the 8GB limit. *(other files)* ([source](https://zenn.dev/yorumunnnnnn/articles/1fcda2b9988238))
- Stability measured medium at 6.49GB peak for 120 s unchunked (own inference code, not ComfyUI). *(other files)* ([source](https://raw.githubusercontent.com/Stability-AI/stable-audio-3/main/README.md))
- Chunked decoding lowers medium at 120 s from 6.49GB to about 5.14GB, which suggests 6GB is tight but not tested. *(other files)* ([source](https://raw.githubusercontent.com/Stability-AI/stable-audio-3/main/README.md))
- stable_audio_3_medium.safetensors is 9,222,116,660 bytes (plus a 1.19GB text encoder). ([source](https://huggingface.co/Comfy-Org/stable-audio-3/tree/main))

### SeedVR2 3B

- The custom-node maker says no figure exists for the native ComfyUI nodes on 8 GB. *(other files)* ([source](https://www.ainvfx.com/blog/seedvr2-v2-5-the-complete-redesign-that-makes-7b-models-run-on-8gb-gpus/))
- A user on a 16 GB card hit OOM upscaling 5 s of video from 360p to 1080p (3 s worked). ([source](https://huggingface.co/Comfy-Org/SeedVR2/tree/main), 2026-07-23)
- On a 16 GB RTX 5080 the 3B INT8 image template peaked at 1.94 GB torch memory at 2880x1612. ([source](https://raw.githubusercontent.com/laxshmate/genmodelfit/main/src/genmodelfit/data/measurements.json), 2026-11-13)
- The 3B INT8 file our template loads is 3.46 GB. ([source](https://huggingface.co/Comfy-Org/SeedVR2/tree/main))

### SeedVR2 7B

- The custom node runs 7B on 8 GB only with GGUF files and its own memory options. *(other files)* ([source](https://www.ainvfx.com/blog/seedvr2-v2-5-the-complete-redesign-that-makes-7b-models-run-on-8gb-gpus/))
- A user on a 16 GB card hit out of memory with the 7B INT8 file (video upscaling, July 2026). ([source](https://huggingface.co/Comfy-Org/SeedVR2/tree/main), 2026-07-23)
- The 7B INT8 file our template loads is 8.33 GB. ([source](https://huggingface.co/Comfy-Org/SeedVR2/tree/main))

### RelayVSR

- ComfyUI's native RelayVSR at 4x on an 8 GB laptop GPU spills into system RAM and takes 23.5 min for a 5 s clip, against 118 s with patched chunking. ([source](https://github.com/Comfy-Org/ComfyUI/issues/18277), 2026-12-07)
- A tool author got 4x RelayVSR working on a 3060 Ti 8 GB with inputs downscaled to about 854x480. *(other files)* ([source](https://raw.githubusercontent.com/uhf987/Auto-RelayVSR/main/README.md))
- Native defaults at 4x peaked at 21 GB on a 32 GB card. ([source](https://github.com/Comfy-Org/ComfyUI/issues/18277), 2026-12-07)
- 2x model relayvsr_x2_lightx2v_int8_convrot.safetensors is 5.16 GB on disk. ([source](https://huggingface.co/Comfy-Org/RelayVSR/tree/main))

### FILM Frame Interpolation

- FILM fp16 in ComfyUI used 6 GB of VRAM and took 3 minutes (measured on a 4090; clip size not given). ([source](https://note.com/kongo_jun/n/ne11a0f2766ef?hl=en), 2026-06-08)
- Model film_net_fp16.safetensors is 0.07 GB on disk. ([source](https://huggingface.co/Comfy-Org/frame_interpolation/tree/main))

### Real-ESRGAN x4

- With the original script and tiling off (-t 0), a 4 GB card ran out of memory. *(other files)* ([source](https://github.com/xinntao/Real-ESRGAN/issues/314), 2022-05-01)
- The x4plus file our template loads is 0.07 GB. ([source](https://huggingface.co/Comfy-Org/Real-ESRGAN_repackaged/tree/main))

### The engine (ComfyUI) and Windows

- ComfyUI's README says it can run the biggest open models on as little as 4GB VRAM plus 8GB RAM through weight streaming. ([source](https://raw.githubusercontent.com/Comfy-Org/ComfyUI/master/README.md))
- (Turkish) Desktop apps on an 8GB laptop GPU held 0.6-1.3GB at idle, and on overflow Windows moved memory into system RAM, slowing generation heavily. ([source](https://github.com/Baglare/VoxForge/pull/15))
- ComfyUI requires PyTorch cu130 or above on NVIDIA 20 series and newer. ([source](https://raw.githubusercontent.com/Comfy-Org/ComfyUI/master/README.md))
- --lowvram does nothing while dynamic VRAM is enabled; otherwise it runs text encoders on the CPU. ([source](https://docs.comfy.org/development/comfyui-server/startup-flags.md))
- --reserve-vram sets VRAM kept for the OS and other software, with an OS-dependent default. ([source](https://docs.comfy.org/development/comfyui-server/startup-flags.md))
- Dynamic VRAM is on automatically for NVIDIA and ROCm 7.14+. ([source](https://docs.comfy.org/development/comfyui-server/startup-flags.md))
- With dynamic VRAM, a weight that does not fit is copied in temporarily for its layer instead of causing an out-of-memory error. ([source](https://blog.comfy.org/p/dynamic-vram-in-comfyui-saving-local))
- Dynamic VRAM shipped in stable ComfyUI for NVIDIA on Windows and Linux, not WSL. ([source](https://blog.comfy.org/p/dynamic-vram-in-comfyui-saving-local))
- ComfyUI's code keeps 600MB of VRAM in reserve on Windows (400MB elsewhere), plus 100MB more in some cases. ([source](https://raw.githubusercontent.com/Comfy-Org/ComfyUI/master/comfy/model_management.py))

Raw data: [sources.json](gpu-memory/sources.json).

## You have an 8 GB or 6 GB card?

Your result is worth more than our simulation. Run `uv run homefield test`, then open an issue on GitHub with your card, your RAM and
the output.
