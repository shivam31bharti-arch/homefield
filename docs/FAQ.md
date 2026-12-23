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
- NVIDIA's terms call the free API a trial for evaluation. The setup assistant uses it in OpenCode. The studio only uses
  it if you add the key in **Settings** yourself.

## The NVIDIA key in the studio
- Settings → **NVIDIA key** → paste → Save. Homefield then tries NVIDIA's text models and keeps the best one that answers.
- It writes prompts (**Ideas**, **Improve**, **Fix it**) and makes pictures with FLUX.3 Klein and FLUX.2 Klein on NVIDIA's
  servers. It can't edit your photos or make video: NVIDIA's free models don't offer that.
- Your prompts are sent to NVIDIA when you use it. Without a key, everything is written on your PC.

## My result looks generic
- Short prompts give stock-photo results. Press **Improve** before you generate, or **Ideas** for a starting point.
- On a finished result press **Not right? Fix it**, pick what is wrong, and make new versions. You can switch the model
  there too: the one marked **Best quality** is slower but usually looks better.
- **A clip changed the person or thing in my photo:** this happens now and then with every image-to-video model. Press
  **Not right? Fix it → It changed my photo**, or just Rerun: another random seed often keeps it.
- **Restyle a video looks weak:** download FLUX.2 Klein or FLUX.3 Klein too (Edit page). Homefield then redraws the first
  picture in the new look and the video follows it. Without one, words alone have to do the work. Use a clip without cuts.

## Can I leave the PC alone while it works?
Yes. Homefield keeps the PC awake during jobs and downloads; the screen may turn off. Closing a laptop's lid still puts it
to sleep: the job continues when you open it again.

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
Measured with H3 Flex on an RTX 5070 12 GB: 4 seconds in Draft about 2.7 minutes, 5 seconds in Standard about 5.4 minutes.
The studio offers up to 5 seconds in High, 8 in Standard and 10 in Draft on 12 GB cards. Longer clips didn't fit in our tests.

## Can I use MiniMax H3 with 8 GB?
Yes, in a smaller size, where its licence allows it (not in the US, EU, UK or South Korea). With a 12 GB card limited to
8 GB, a 4-second clip took about 1.6 minutes at 608×320 and 2.8 minutes at 832×480. You need 32 GB RAM and 45 GB of disk.
The studio offers up to 4 seconds in High, 5 in Standard and 8 in Draft on these cards. Longer clips needed more than 8 GB in
our tests, so they are switched off.

## It says "GPU memory is tight"
The model will still run by offloading to RAM, just slower. Where we measured that a length and quality together don't fit your
card, the studio switches that length off and says which quality it needs. If a job still stops with "out of memory", close
other apps that use the graphics card, use Draft quality, or pick the lighter model Homefield suggests.

## Mac
Apple Silicon runs Z-Image Turbo images (MLX), Kokoro voice, and small utilities locally. 16 GB+ Macs also get VoxCPM2.
Video, motion and music go to Kaggle (Mac video through MLX is planned). MLX needs macOS 15+.

## Where are my files?
Results are in `data/jobs/<job>/`. Use **Save** on any card to download. Models are in `engines/ComfyUI/models/`.

## How do I uninstall?
Delete the homefield folder. Everything (ComfyUI, models, results) lives inside it.
