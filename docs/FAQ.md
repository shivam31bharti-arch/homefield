# Homefield FAQ

## Is it really free?
Yes. The models are open, and run on your own computer or on Kaggle's free GPUs. You only pay if *you* choose to add a
fal.ai or Gemini key for premium models. Those options always show their price.

## Which models will I get?
It depends on your graphics card, memory, country and what you want to make. Ask your AI helper to set up Homefield
(in OpenCode: `/setup`), or run `uv run homefield recommend --use-cases photo,video_real,voice` to see the picks. The setup tests the quick-start
models on your PC. To test the others too, download them and run `uv run homefield test`.

## Do I have to use OpenCode?
No. Any AI helper that can run commands on your computer can do the setup: it reads the file `AGENTS.md`. The README has
[a list with the costs](../README.md#install-paste-one-prompt). We tested the setup with OpenCode only.
- The commands with a slash (`/setup`, `/fix`, `/kaggle`) exist only in OpenCode. In another helper, write it in words, for example
  *Read AGENTS.md and fix Homefield*.
- A chat in the browser can't do it, because it can't run anything on your computer.

## The NVIDIA key (only for OpenCode)
- Get it free at https://build.nvidia.com: open a model page → **Get API Key** → sign in → verify the email → verify by SMS.
  Generate the key from a model page (keys made elsewhere sometimes return 403).
- In OpenCode type `/connect` → **Nvidia** → paste the key (`nvapi-...`, shown only once).
- **The free tier is rate-limited, not "unlimited".** NVIDIA shows "up to 40 requests per minute", varying by model and
  time of day. At busy times answers can be slow. Press **Tab** to switch to `homefield-backup` (a free OpenCode Zen model).
- **SMS verification sometimes fails for Indian (+91) numbers** and isn't offered in some countries. If it fails,
  use the `homefield-backup` agent. Homefield works the same.
- NVIDIA's terms call the free API a trial for evaluation. Only the setup assistant in OpenCode uses it.
  The studio never does.

## Can I use my NVIDIA key in the studio?
- No. It was tested with a real key in December 2026 and taken out, because **NVIDIA's free picture service doesn't work**:
  23 harmless requests, 0 pictures. Its content filter blocks every prompt and sends back a black image
  ([same report on NVIDIA's forum](https://forums.developer.nvidia.com/t/392005)).
- You don't need a key for **Ideas**, **Improve** and **Fix it**. They are written on your PC.
- An `NVIDIA_API_KEY` line in `.env` does nothing. You can delete it.
- For free pictures without a strong graphics card, use Kaggle (see below).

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

## Google Colab (beta)
[The Homefield notebook](https://colab.research.google.com/github/shivam31bharti-arch/homefield/blob/main/notebooks/homefield-colab.ipynb)
makes pictures, photo edits and 5-second videos on one of Google's free graphics cards. You install nothing.
- **Steps:** open it, sign in with Google, choose what to make, type your words and press the round play button. The result shows up
  under the box and downloads itself.
- **How long:** in our test on 27 December 2026 (free T4 card) the first picture took 8 minutes, with everything it installs. In the same
  session a photo edit then took 2.5 minutes, a video 6.5, and a video from a photo 4. Each kind downloads its own model the first time (12–21 GB).
- **Beta:** we tested each choice once. A free session can be slower than ours.
- **"This notebook was not authored by Google"** is normal for every notebook from GitHub. Press **Run anyway**.
- **"This session has no graphics card":** Runtime → Change runtime type → T4 GPU → Save. If Google has none free, try again later.
- Google sets the limits and doesn't publish them. When the session ends, everything in it is gone, so keep your downloads.
- The studio itself doesn't run on Colab: Google doesn't allow web apps like that on the free plan.

## How do I close Homefield?
Close its black window, or press Ctrl+C in it. The engine stops with it, and your graphics card is free again. Closing only the
browser tab leaves the studio on. If your AI helper started the studio, ask the helper to stop it, or quit the helper.

## My video model is slow
On 12 GB cards, the big video models (LTX-2.5, MiniMax H3) don't fully fit, so they borrow system RAM. Expect roughly
5–11 minutes per 5-second clip on an RTX 5070. Tips: use **Draft** quality and short clips while you try ideas, close
games and other GPU apps, and have 32 GB RAM. Pika H3 Flex and FastH3 are the fast H3 variants.
Measured with H3 Flex on an RTX 5070 12 GB: 4 seconds in Draft about 2.7 minutes.
5 seconds in Standard: 5 min 35 s from words, 6 min 52 s from one photo, 7 min 21 s between two photos.
The studio offers up to 5 seconds in High, 8 in Standard and 10 in Draft on 12 GB cards. Longer clips didn't fit in our tests.

## Will it run on an 8 GB or 6 GB graphics card?
**Homefield was tested on one 12 GB card only**, so on a smaller card a model may not fit, even one the studio shows as ready.
What we did instead: we held that card to 8 GB and then 6 GB, ran every installed model, and collected reports from people who
own such cards. Every number and link is in the [GPU memory record](GPU-MEMORY.md); the studio shows the same table
(Models page → **See what we measured**).

If a job stops or the engine closes without a message on a small card:
- **Computer memory (RAM) matters as much as the card.** Big models are parked there. 16 GB is often not enough for video; 32 GB is.
- **Give Windows room for its page file:** keep 50 GB free on the system disk and leave the page file on "System managed" (search
  Windows for "Adjust the appearance and performance of Windows" → Advanced → Virtual memory). A person with 8 GB of GPU memory and
  16 GB of RAM fixed silent crashes with Wan 2.2 5B this way.
- Use **Draft** and short clips first, and close games and browsers.
- Use **Kaggle** for that tool: its free cards have 16 GB.

What didn't fit in our tests, so the studio keeps it switched off on such cards:

| Card | Switched off |
|---|---|
| 12 GB and smaller | Enlarging a video with SeedVR2 3B (not done after 15 minutes). RelayVSR did the same 4-second clip in 43 seconds. |
| 8 GB and smaller | Wan Animate 2 (motion transfer), 4x video enlarging. Enlarging a short clip 2x works (see below). |
| 6 GB | VoxCPM2 (voice) and talking photos. Kokoro (voice) works. |

## How long can a talking photo be?
As long as your voice clip, up to what your card can hold. Measured on our 12 GB card, also held to 8 GB:

| Card | Standard or High | Draft |
|---|---|---|
| 12 GB | 20 seconds (about 9 minutes to make) | 45 seconds (we measured 30: about 4 minutes) |
| 8 GB | 8 seconds (about 3 minutes to make) | 20 seconds |

With a longer voice clip the studio stops at once and tells you the limit. Cut the clip into parts, make one video per part, and join them.

## How long can a video be that I want to enlarge?
It depends on the size of your clip. Worked out from 17 test runs with RelayVSR on our 12 GB card, also held to 8 and 6 GB (24 frames a
second; a clip with 60 frames a second can only be less than half as long):

| Card | 540p clip | 720p clip | Full HD clip |
|---|---|---|---|
| 12 GB, 2x | 20 seconds | 11 seconds | 5 seconds |
| 12 GB, 4x | 7 seconds | 4 seconds | 1 second |
| 8 GB, 2x | 8 seconds | 5 seconds | 2 seconds |
| 6 GB, 2x | 7 seconds | 4 seconds | 1 second |

A clip that is too long is refused at once, with the longest length for its size. Cut it into parts, enlarge each part, and join them.

## Why is my enlarged photo less than 4x bigger?
Photos are enlarged 4x until the result reaches 24 megapixels, or 8 megapixels (about 4K) on cards under 10 GB. A big photo reaches that
sooner, so it grows less. Without this limit a 4 megapixel photo ran out of memory even on our 12 GB card.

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
