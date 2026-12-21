# Homefield FAQ

## Is it really free?
Yes. The models are open, and run on your own computer or on Kaggle's free GPUs. You only pay if *you* choose to add a
fal.ai or Gemini key for premium models. Those options always show their price.

## Which models will I get?
It depends on your graphics card, memory, country and what you want to make. Run `/setup` in OpenCode, or
`uv run homefield recommend --use-cases photo,video_real,voice` to see the picks. Every pick is tested on your PC
(`homefield test`) before you use it.

## The NVIDIA key (for the OpenCode agent)
- Get it free at https://build.nvidia.com: open a model page → **Get API Key** → sign in → verify the email → verify by SMS.
  Generate the key from a model page (keys made elsewhere sometimes return 403).
- In OpenCode type `/connect` → **Nvidia** → paste the key (`nvapi-...`, shown only once).
- **The free tier is rate-limited, not "unlimited".** NVIDIA shows "up to 40 requests per minute", varying by model and
  time of day. At busy times answers can be slow. Press **Tab** to switch to `homefield-backup` (a free OpenCode Zen model).
- **SMS verification sometimes fails for Indian (+91) numbers** and isn't offered in some countries. If it fails,
  use the `homefield-backup` agent. Homefield works the same.
- NVIDIA's terms call the free API a trial for evaluation. Homefield only uses it for the setup assistant, not to make
  your images or videos.

## Hugging Face token (LTX-2.5 and FLUX.3 Klein)
These models are "gated": you must accept their licence once. (LTX-2.3 lip-sync is not gated.)
1. Make a free account at https://huggingface.co.
2. Open https://huggingface.co/Lightricks/LTX-2.5 (video) and/or
   https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy (images and edits) and accept the licence.
3. Create a **Read** token at https://huggingface.co/settings/tokens.
4. Paste it in Homefield → Settings → Hugging Face token. Then run the download again.

## Kaggle
- **Free quota:** about 30 GPU hours a week on 2× NVIDIA T4. The reset is on Saturday (UTC).
- **Needs:** a Kaggle account with a **verified phone**. ID or face verification is only for TPUs, which Homefield doesn't use.
- **Token:** kaggle.com → Settings → API → Create New Token. Paste it in Homefield Settings with your username.
- **How it works:** Homefield sends your queued jobs as one private notebook. The first run installs ComfyUI and downloads
  models (10–20 min), then runs your jobs and Homefield downloads the results. No web UI, no tunnel.
- **Queue:** since late November 2026 Kaggle GPU runs sometimes wait for hours. The card shows "Waiting for a free Kaggle GPU".
  That's Kaggle. You can leave Homefield open and it will finish.
- **Rules:** Kaggle bans accounts for adult content, so Homefield blocks it on Kaggle. One account per person.
- **What runs on Kaggle's T4:** Z-Image Turbo, FLUX.2 Klein 4B edits, Wan 2.2 5B video, SeedVR2 3B, ACE-Step music,
  frame interpolation, Kokoro and VoxCPM2 voice. Big models (LTX-2.5, MiniMax H3) don't fit a T4 well.

## My video model is slow
On 12 GB cards, the big video models (LTX-2.5, MiniMax H3) don't fully fit, so they borrow system RAM. Expect roughly
5–11 minutes per 5-second clip on an RTX 5070. Tips: use **Draft** quality and short clips while you try ideas, close
games and other GPU apps, and have 32 GB RAM. Pika H3 Flex and FastH3 are the fast H3 variants.

## It says "GPU memory is tight"
The model will still run by offloading to RAM, just slower. If it crashes with "out of memory", use Draft quality or the
lighter model Homefield suggests.

## Mac
Apple Silicon runs Z-Image Turbo images (MLX), Kokoro voice, and small utilities locally. 16 GB+ Macs also get VoxCPM2.
Video, motion and music go to Kaggle (Mac video through MLX is planned). MLX needs macOS 15+.

## Where are my files?
Results are in `data/jobs/<job>/`. Use **Save** on any card to download. Models are in `engines/ComfyUI/models/`.

## How do I uninstall?
Delete the homefield folder. Everything (ComfyUI, models, results) lives inside it.
