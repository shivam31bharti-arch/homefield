# Homefield

**Your own AI studio. Free, on your computer.**

Made by **[Outskill](https://www.youtube.com/@outskillai)**.

[![Homefield version 2: a snow tiger fills the screen, with a box to type your own scene](docs/images/studio-v2.jpg)](https://toolod-glitch.github.io/homefield/)

- **[See version 2 in your browser](https://toolod-glitch.github.io/homefield/)**, nothing to install
- **[See version 1 in your browser](https://toolod-glitch.github.io/homefield/v1/)**, the first design
- **[Download version 2](https://github.com/toolod-glitch/homefield/archive/refs/tags/v2.0.2.zip)** (ZIP, the new design)
- **[Download version 1](https://github.com/toolod-glitch/homefield/archive/refs/tags/v1.1.0.zip)** (ZIP, the [first design](docs/images/studio.jpg) with short films and saved characters)

Images, photo edits, video, motion transfer, lip-sync, voiceovers, music and upscaling, all in one dashboard.
Homefield checks your computer, asks what you want to make, and installs the **best free open model that actually runs
on your hardware**. Then it **tests the first ones on your PC**; the rest are checked the first time you use them.
No credits, no subscription.

No strong graphics card? Use a free one from **[Kaggle](https://www.kaggle.com/settings)** or
**[Google Colab](https://colab.research.google.com/github/toolod-glitch/homefield/blob/main/notebooks/homefield-colab.ipynb)**:
[the steps are below](#no-graphics-card). Want premium models anyway?
Paste your own **fal.ai** or **Google Gemini** key. Paid options are always labelled with their price and are in
**beta** (not yet tested with real keys).

> Homefield is an independent open-source project. It is not affiliated with any AI video company or model maker.
> Every free model runs an **official ComfyUI workflow template**, maintained by the ComfyUI team.

---

## Install: paste one prompt

1. Install an **AI helper**, a program that runs the commands for you. Use the one you like:

   | Helper | What it costs | How to start |
   |---|---|---|
   | **[OpenCode](https://opencode.ai)** (the one we tested) | Free | Type `/connect`, choose **Nvidia** and paste your free key from [build.nvidia.com](https://build.nvidia.com). Then `/models` → **Nemotron 3.5 Super** |
   | **[Antigravity](https://antigravity.google/download)** by Google | Free with a Google account, up to a weekly limit | Sign in |
   | **[ChatGPT desktop app](https://learn.chatgpt.com/docs/app)** | The free plan covers short tasks. A full setup may need a paid plan | Sign in and open **Codex** |
   | **[Claude desktop app](https://claude.com/download)** | Paid plan, Pro or higher | Sign in and open the **Code** tab |
   | GitHub Copilot, Cursor and others | See their site | It must be able to run commands on your computer. A chat in the browser can't |

2. Make an empty folder: **`C:\AI`** on Windows, **`~/AI`** on a Mac (not inside OneDrive / iCloud Desktop or Documents).
   Open it in your helper.
3. Paste **all** of this (every line) and press Enter:

```
Install Homefield, the free open-source AI studio from https://github.com/toolod-glitch/homefield, on this computer for me. Use only that GitHub repo; don't install any other app with a similar name. I am not technical, so explain each step in one simple line.
1. Check that git works with: git --version. If it is missing, install it (Windows: winget install --id Git.Git -e --source winget; Mac: xcode-select --install). Tell me exactly what to click, wait for me, then use git's full path if needed.
2. If AGENTS.md is in this folder, Homefield is already here: don't clone and skip to step 4. If a homefield folder is here, run: git -C homefield pull --ff-only. Otherwise run: git clone --depth 1 https://github.com/toolod-glitch/homefield.git homefield. Never delete, rename or re-clone a homefield folder: it holds my models, results and keys.
3. Move this session into the homefield folder. If you can't, tell me to open the homefield folder in this app and to type: Read AGENTS.md and set up Homefield (in OpenCode: /cd homefield, then /setup).
4. Read AGENTS.md there and do every step of "Setup" in order. Ask me every choice with the question tool, or as a short numbered list if you have no such tool. Never ask me to paste API keys, tokens or passwords in this chat.
5. If anything fails, find the cause, fix it yourself and try again. If my computer is too weak, set up the free Kaggle path.
```

Your helper downloads Homefield, checks your PC, asks what you want to make, installs the right models, tests them and
opens the studio at **http://127.0.0.1:7860**. You type no commands. When it asks to run a Homefield command
(`uv run homefield …`, the bootstrap script), allow it.

The first image and voice are usually ready in **30–60 minutes**: Homefield first downloads about 25–30 GB (the engine
and a quick-start pack). Without a graphics card, the first image runs on Kaggle (free account needed; the first Kaggle
run takes 10–20 minutes, longer when Kaggle has a queue). Bigger models download the first time you use them.

<details><summary>Longer starter prompt (more robust, for slow models)</summary>

```
You are setting up "Homefield" (the free open-source AI studio from https://github.com/toolod-glitch/homefield) for a non-technical person. Use only that GitHub repo; don't install any other app with a similar name. Keep every message short and simple.

GET THE CODE
- Run one command per tool call. On Windows the shell is Windows PowerShell: never use && or ||, never add 2>&1, never use iex/Invoke-Expression. On Mac use the normal shell.
- Check git with: git --version
  - Windows, if missing: winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
    Tell me to click "Yes" on the Windows prompt. Afterwards call git as "C:\Program Files\Git\cmd\git.exe" because PATH is not refreshed yet.
    If winget is missing or fails, tell me to install Git from https://git-scm.com/download/win and say "done".
  - Mac, if missing: run xcode-select --install, tell me to click "Install" and wait until I say it finished (5-15 minutes).
- If AGENTS.md is in this folder, you are already inside Homefield: don't clone, don't move, go to SET UP.
  If a folder named homefield already exists here, run: git -C homefield pull --ff-only
  Otherwise run: git clone --depth 1 https://github.com/toolod-glitch/homefield.git homefield
  Never delete, rename or re-clone a homefield folder: it holds my models (engines/), results (data/) and keys (.env).
  If the pull fails, follow "Updating" in homefield/AGENTS.md.
- Move this session into the homefield folder (session move tool). If you cannot, stop and tell me: "Open the homefield folder in this app and type: Read AGENTS.md and set up Homefield" (in OpenCode: "Type /cd homefield, press Enter, then type /setup").

SET UP
- Read AGENTS.md in the homefield folder and follow "Setup" step by step, starting with the bootstrap script for my system.
- Ask every choice with the question tool, or as a short numbered list if you have none (what I want to make, country, fast or best quality, commercial use).
- Before any big download, tell me the size and time. Run long steps (install, download, test, start) in the background, not in the foreground.
- Never ask me to paste API keys, tokens or passwords into this chat. Keys go into the studio's Settings page. Never open, print or copy .env, kaggle.json or token files.
- Never delete my files, never change Windows or Mac system settings, never run anything as administrator without asking me first.

WHEN THINGS GO WRONG
- If a command fails, read the error, follow "Fixing problems" in AGENTS.md, fix it and re-run the failed step. Only ask me when you need me to click something.
- If my PC has no usable graphics card or not enough memory, set up the free Kaggle path (the Kaggle section of AGENTS.md).
- If you see "content safety screening", or the model stops answering, tell me to type /new and then /setup (setup continues where it stopped).
```
</details>

Later, open the `homefield` folder in your helper again and just say what you need:

| You want | In OpenCode, type | In any other helper, type |
|---|---|---|
| Set up, or continue the setup | `/setup` | Read AGENTS.md and set up Homefield |
| Something broke | `/fix` | Read AGENTS.md and fix Homefield |
| Kaggle's free graphics cards | `/kaggle` | Read AGENTS.md and connect Kaggle |
| Start the studio | `/start` | Read AGENTS.md and start Homefield |
| Test the models | `/test` | Read AGENTS.md and test my models |
| Another model | `/add-model` | Read AGENTS.md and add this model: … |
| The newest version | `/update-homefield` | Read AGENTS.md and update Homefield |

In OpenCode: if NVIDIA's free model is slow, type **`/models`** and pick *Nemotron 3.5 Lightning* (same key) or
*DeepSeek V4.1 Flash Free* (no key needed).

<details><summary>Manual install (without an AI helper)</summary>

```bash
git clone --depth 1 https://github.com/toolod-glitch/homefield.git homefield
cd homefield
# Windows (PowerShell):  powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1
# macOS / Linux:         sh scripts/bootstrap.sh
uv run homefield recommend --use-cases photo,video_real,voice --country IN --priority balanced
uv run homefield install
uv run homefield download --quick      # first image + voice model + upscaler
uv run homefield test
uv run homefield start
```
</details>

**To close Homefield,** close its black window, or press Ctrl+C in it. That also stops the engine and frees your graphics card.
Closing only the browser tab leaves the studio on. If your AI helper started it, ask the helper to stop the studio, or quit the helper.

## No graphics card?
Voices run on any computer. For the rest, two websites lend you a graphics card for free.

**[Kaggle](https://www.kaggle.com/settings): about 30 hours a week, for pictures, photo edits, video, moves, music and sound effects**
1. Install Homefield with the prompt above. Your AI helper does it, and shows you the next steps too.
2. [Open Kaggle](https://www.kaggle.com/settings), make a free account and verify your phone number.
3. There, press **Create New Token** and copy the token. Paste it in Homefield → **Settings**, with your Kaggle username.
4. Open any tool, choose **Kaggle** under *Where it runs*, and press **Make it**.

The first run takes 10–20 minutes. Kaggle can also have a queue, and then you wait longer.

**[Google Colab](https://colab.research.google.com/github/toolod-glitch/homefield/blob/main/notebooks/homefield-colab.ipynb) (beta): nothing to install, for pictures, photo edits and 5-second videos**
1. [Open our notebook](https://colab.research.google.com/github/toolod-glitch/homefield/blob/main/notebooks/homefield-colab.ipynb) and sign in with your Google account.
2. Choose what to make and type your words.
3. Press the round **play** button. If Google says it didn't write this notebook, press **Run anyway**.
4. The result shows up under the box and downloads itself.

In our test on 27 December 2026 the first picture took 8 minutes, with everything it installs. After that, a photo edit took 2.5 minutes and a
5-second video 4 to 7. Google doesn't promise a free card every time.

## Which version?
| | Version 2 | Version 1 |
|---|---|---|
| Design | New: big pictures, one page per tool. The first design is inside it too, without the extras in the next row. | The first design only |
| Only here | | Short films from several shots, saved characters, talking videos from typed words |
| Look at it | [In your browser](https://toolod-glitch.github.io/homefield/) | [In your browser](https://toolod-glitch.github.io/homefield/v1/) |
| Download | [ZIP](https://github.com/toolod-glitch/homefield/archive/refs/tags/v2.0.2.zip) | [ZIP](https://github.com/toolod-glitch/homefield/archive/refs/tags/v1.1.0.zip) |
| With git | `git clone --depth 1 https://github.com/toolod-glitch/homefield.git` | `git clone --depth 1 --branch version-1 https://github.com/toolod-glitch/homefield.git` |

Both run the same models. The online versions are previews: they show every page, but making something needs the studio on
your own computer.

- **With the prompt above** you get version 2. For version 1, use the command from the table in step 2 of the prompt, or
  [copy the finished prompt from the preview](https://toolod-glitch.github.io/homefield/).
- **With a ZIP:** unpack it, open the unpacked folder in your AI helper and type *Read AGENTS.md and set up Homefield* (in OpenCode: `/setup`).
- **Already installed Homefield?** *Read AGENTS.md and update Homefield* (in OpenCode: `/update-homefield`) brings you to version 2. Your models, results and keys stay.

All versions are on the [releases page](https://github.com/toolod-glitch/homefield/releases).

## Why Homefield
There are other free AI studios. This is what Homefield does differently (checked 21 Dec 2026):
- **It asks what you want to make, then picks the model for your computer.** Other local studios check whether a
  package fits your GPU, but you still have to know which package you want.
- **No graphics card? Kaggle's free GPUs, not a paid cloud.** Most "no GPU" options are RunPod, Vast, Modal or a
  paid ComfyUI cloud. Homefield sends jobs to your own free Kaggle account (about 30 GPU hours a week).
- **It only offers what your computer can run.** Models that are too big, or that don't fit on your disk, are switched
  off with the reason, and the studio refuses to start or download them. It learns from your finished jobs how long a
  setting takes on your PC, and suggests a quick Draft before a very long run.
- **A generic result isn't a dead end.** Ideas and Improve write a stronger prompt before you generate, and "Not right?
  Fix it" rewrites the prompt for what went wrong and makes new versions.
- **Free means free.** The local and Kaggle models need no API key or credits. Paid models (fal.ai, Gemini) are
  optional, use your own key, and show their price before you generate.
- **An AI helper installs it and fixes it.** OpenCode with a free NVIDIA key, or the helper you already use, runs the setup,
  tests the quick-start models and explains errors in plain language.
- **Licence-aware.** Every model card shows its licence. Models that aren't licensed in your country are hidden.
- **Official, pinned workflows.** Each local model runs an official ComfyUI workflow template at a tested ComfyUI
  version, with no pile of custom nodes to break.

Other good projects: [Openjutsu](https://github.com/D3voz/openjutsu) (motion transfer and character swap),
[Freefield](https://github.com/neuregex/freefield) and [EasyComfee](https://github.com/sintetizacom/easycomfee)
(local studios), [Wan2GP](https://github.com/deepbeepmeep/Wan2GP) (video on 4-8 GB cards, for power users).

## What you need
- **Windows 10/11, macOS (Apple Silicon) or Linux**
- For video on your own PC: an **NVIDIA card with 8 GB+** (12 GB+ recommended) and **32 GB RAM**.
- Any laptop works for voice, and for everything else through Kaggle.
- Free disk space: about 40 GB for the quick start (25–30 GB of downloads plus the engine), 200–250 GB for every
  video model.
- An AI helper for the setup: [OpenCode](https://opencode.ai) with a free key from [build.nvidia.com](https://build.nvidia.com), or
  [another one](#install-paste-one-prompt).

> ⚠️ **Tested on one 12 GB card only** (RTX 5070, 32 GB RAM). On an 8 GB or 6 GB card a model may not fit, even one the studio
> shows as ready. We held our card to 8 GB and 6 GB, measured every installed model, and collected reports from people who own
> such cards: see the **[GPU memory record](docs/GPU-MEMORY.md)**.

## What Homefield picks (examples)

| Your computer | Images | Video | Voice | Everything else |
|---|---|---|---|---|
| Laptop, no graphics card | Kaggle (Z-Image Turbo) | Kaggle (Wan 2.2 5B + FastWan, beta) | Kokoro, on your CPU | Kaggle menu or paid key |
| Mac M1 8 GB | Z-Image Turbo (MLX) | Kaggle | Kokoro | Kaggle menu |
| RTX 4060 8 GB ⚠️ | Z-Image Turbo / FLUX.3 Klein / Krea 2 | Wan 2.2 5B, or MiniMax H3 (small size) where licensed | VoxCPM2 | Wan Fun Control motion, LTX lip-sync, ACE music, SeedVR2 upscaling |
| RTX 5070 12 GB | Z-Image Turbo / FLUX.3 Klein | LTX-2.5, or MiniMax H3 where licensed | VoxCPM2 | Wan Animate 2 motion, LTX lip-sync, ACE music |
| RTX 4090 24 GB | + Ming Image, H3-Image | H3 / LTX-2.5 | VoxCPM2 | + SCAIL-2, InfiniteTalk |

⚠️ = measured with our 12 GB card held to 8 GB, not on a real 8 GB card.

Run `uv run homefield recommend --preset rtx5070 --use-cases photo,video_real` to see the picks for other PCs
(`--list-presets` lists them all).

## Tools in the studio
| Tool | Free local models |
|---|---|
| **Image** | Z-Image Turbo, FLUX.3 Klein, Krea 2, Ming Image 0.2, MiniMax-H3-Image. |
| **Edit** | FLUX.3 Klein, FLUX.2 Klein 4B, Qwen-Image-Edit 2511, H3-Image (incl. Character Swap), BiRefNet (remove a background) |
| **Video** | LTX-2.5 (with sound), MiniMax H3 / Pika H3 Flex / FastH3 (with sound; text to video, image to video, first + last frame), Wan 2.2 5B (+ FastWan, 4 steps), Wan 2.1 Fun Camera (pick a camera move: pan, zoom, rotate) |
| **Motion** | Wan Animate 2, SCAIL-2 character replacement, Wan 2.2 Fun Control (8 GB / Kaggle; also restyles a video) |
| **Lip Sync** | LTX-2.3 talking avatar, InfiniteTalk (two speakers) |
| **Voice** | VoxCPM2 (30 languages incl. Hindi, cloning, voice design), Kokoro (any CPU) |
| **Music** | ACE Music V1 Flash, ACE-Step 1.5, MiniMax Music 3, Stable Audio 3 (sound effects) |
| **Upscale** | Photos: SeedVR2 3B/7B. Videos: RelayVSR 2×/4× (4× needs 12 GB), FILM frame interpolation, Real-ESRGAN |

The home page has one-click apps on top of these: photo to video, first to last frame, restyle a video, camera moves,
talking photo, new background, remove background, change outfit, new hairstyle, relight, swap or remove an object, toy
in a box, clay figure, anime, product ad, thumbnail, voice clone, full song and sound effects.

Paid (your key): fal.ai and Gemini models, always labelled with their price.

## Licences: read before you publish
Each model card shows its licence. Highlights:
- **Free for any use:** Z-Image Turbo, FLUX.2 Klein 4B, Qwen-Image-Edit 2511, Wan 2.2, Wan Animate 2, SCAIL-2,
  InfiniteTalk, VoxCPM2, Kokoro, ACE-Step 1.5, SeedVR2, RelayVSR, FILM, Ming Image.
- **Free below a revenue limit:** FLUX.3 Klein ($5M), LTX-2.5 and LTX-2.3 ($10M), ACE Music Flash ($500K),
  MiniMax Music 3 ($20M, credit MiniMax), Stable Audio 3 ($1M), Krea 2 (check its licence).
- **Gated on Hugging Face** (log in, accept the licence, add a free read token in Settings): LTX-2.5 and FLUX.3 Klein.
- **MiniMax H3 and H3-Image are not licensed in the US, EU, UK or South Korea.** Homefield hides them there.
  Elsewhere, credit "Powered by MiniMax H3".
- Label AI-generated content when you publish it. Don't make content of real people without their consent.

## Kaggle (free GPUs)
Verify your phone on kaggle.com, create an API token (Settings → API), and paste it in Homefield's **Settings**.
Homefield packs your jobs into a private Kaggle notebook (no web UI, no tunnel), runs them on a T4 GPU and downloads
the results. Everyone gets the same **Kaggle menu**, the models that run well on a T4. The first run takes 10–20
minutes. Kaggle sometimes has a queue. See [docs/FAQ.md](docs/FAQ.md).

**Kaggle is in beta beyond images:** Z-Image Turbo and Krea 2 are measured on a T4. Video (Wan 2.2 5B + FastWan),
motion (Wan Fun Control), sound effects (Stable Audio 3) and video upscaling (RelayVSR) are expected to work but
haven't been measured yet, so the studio marks them **beta**.

## Please don't add NVIDIA's free API to the studio: it doesn't work
We built it, tested it with a real key and took it out again in December 2026:
- **It makes no pictures.** 23 harmless requests (such as "a wooden chair") gave 0 pictures. NVIDIA's content filter blocks
  every prompt and sends back a black image. Other people [report the same on NVIDIA's forum](https://forums.developer.nvidia.com/t/392005).
- **It can't edit your photos or make video.** NVIDIA's free models don't offer that.
- **You don't need it for prompts.** Its text models did answer, but **Ideas**, **Improve** and **Fix it** already work
  without a key: a small text model on your PC writes them, or Homefield's own idea list does.

An `NVIDIA_API_KEY` in your `.env` does nothing, so you can delete that line. If you want to try it again in your own copy, first
make one real picture with the API, before you write any code.

This is only about the studio. The free NVIDIA key for the **setup assistant in OpenCode** (Nemotron 3.5 Super) is a
different thing, and you still use it in [step 1 of the install](#install-paste-one-prompt).

## How it works
- `homefield detect` reads your GPU, RAM and disk. `homefield recommend` scores every model in
  [`catalog/models.yaml`](catalog/models.yaml) for your hardware, use case, country and licence needs.
- ComfyUI is installed with ComfyUI's official [comfy-cli](https://github.com/Comfy-Org/comfy-cli) at a pinned,
  tested version, and each model runs its official workflow template (pinned copies in `catalog/templates/`) with
  your prompt, images and settings filled in.
- The studio is a small local web app (FastAPI + a React dashboard) that only listens on your own computer.
- Prompt presets (product ad, thumbnail, anime, camera moves…) live in [`catalog/presets.yaml`](catalog/presets.yaml)
  and fill the prompt with one click.
- Keys live in `.env` on your computer and are only sent to their own service.

Version 2 has both designs of the studio. The new one opens at `http://127.0.0.1:7860`, the first one at `http://127.0.0.1:7860/v1`.
Both use the same models, results and keys. Their source is in `webui/v2` and `webui/src`; after a change run
`npm run build:v2` or `npm run build` in `webui`. `npm run build:site` makes the online preview, which is the new design with
example data from `scripts/site_data.py` and no studio behind it.

## Known limits
- **Video on your own PC needs an NVIDIA card with 8 GB or more.** On 8-12 GB cards the big video models borrow
  system RAM (32 GB recommended), so a 5-second clip takes minutes, not seconds. On cards under 16 GB, Wan Animate 2
  runs at 368×640 (its default 482×854 runs out of memory on 12 GB).
- **Wan Animate 2 copies about the first 3 seconds of your clip**, however long the clip is: it always makes 81 frames. Cut your clip
  so the move you want is at the start. Wan 2.2 5B Fun Control copies up to 5 seconds and is quicker.
  On our 12 GB card the same 3-second clip took between 4.5 and 20 minutes: the model is bigger than the card's memory, so parts
  of it go back and forth between the card and normal memory all the time.
- **MiniMax H3 and LTX lip-sync on 8 GB cards** need 32 GB of RAM: at their busiest moment 30 GB was in use. H3 makes smaller clips
  there (up to 832×480).
- **6 GB cards:** pictures, photo edits, background removal, photo enlarging and songs are offered, plus Wan camera
  moves. VoxCPM2 voices ran out of memory at 6 GB, so those cards get Kokoro (or Kaggle).
- **MiniMax H3 on 12 GB cards** makes clips of up to 5 seconds in High, 8 in Standard and 10 in Draft. Longer ones got stuck or ran
  out of memory in our tests, so the studio switches them off.
- **Camera moves** (Wan 2.1 Fun Camera) depend on the picture. A pan to the right was clear on a photo with things close to the camera,
  and weak on a photo of a house far away.
- **Restyle a video** keeps the moves and changes the look. It is at its best with FLUX.2 or FLUX.3 Klein downloaded too: they draw the
  first picture in the new look. It is a small model, so hands and small face details can still wobble.
- **Tested on:** Windows 11 with an RTX 5070 12 GB, and Apple Silicon Macs (images and voice). Real 8 GB and 6 GB cards, cards
  with 16 GB or more, and AMD and Intel graphics cards, are not tested yet. For 16, 24 and 32 GB the home page shows times that other
  people published. What we know about small cards is in the [GPU memory record](docs/GPU-MEMORY.md).
- **Lip sync** (LTX-2.3) works best with a head-and-shoulders photo looking at the camera. With a full-body photo the
  face is small and the lips barely move. A 7-second clip takes about 3 minutes on a 12 GB card.
- **Macs** run images (MLX) and voice locally. Video, motion and lip-sync go to Kaggle or a paid key.
- **Kaggle:** about 30 GPU hours a week, the first run takes 10-20 minutes, and Kaggle sometimes queues GPU jobs for
  a long time. There is no free lip-sync on Kaggle yet. Homefield refuses adult content on Kaggle.
- **Downloads are big:** about 25–30 GB for the quick start, 200–250 GB for every video model.
- **Some models are gated or region-limited** (LTX-2.5 and FLUX.3 Klein need a Hugging Face licence click; MiniMax
  H3 is not licensed in the US, EU, UK or South Korea).
- Results are AI-generated. Label them when you publish, and don't use someone's face or voice without their consent.

Found a bug? [Open an issue](../../issues/new/choose) and paste the output of `uv run homefield doctor --json`.

## Credits
ComfyUI and comfy-cli (Comfy Org, GPL-3.0, installed as separate tools), the model makers listed above,
kokoro-onnx, VoxCPM, mflux, and the research by the open-source community. The idea of one-click prompt presets
and camera-move prompts comes from [Freefield](https://github.com/neuregex/freefield) and Fuobe (both MIT);
Homefield's preset texts are its own. The studio UI is built with React and Vite and uses the Inter, Inter Tight and
Space Grotesk fonts (SIL Open Font Licence, via Fontsource). Version 2 uses Archivo and Boldonse (SIL Open Font Licence).

The idea of offering restyle, swap and first-to-last-frame as separate one-click tools comes from
[Openjutsu](https://github.com/D3voz/openjutsu); no code was taken from it. Background removal uses
[BiRefNet](https://github.com/ZhengPeng7/BiRefNet) (MIT).

The sample pictures and clips on the studio's home page are AI-generated, most of them with Homefield's own local models
(Z-Image Turbo, Wan 2.2, FLUX.3 Klein and MiniMax H3; the H3 clips are "Powered by MiniMax H3"). Two are not: the horse
clip was made with commercial AI tools, and the motion demo starts with real footage ("A Woman Dancing" by Yan Krukau,
Pexels licence) followed by versions made with a commercial AI tool. The AI-made people are not real.
Version 2 shows only results of models that run in Homefield, and says which model made each one.

MIT licence for Homefield's own code. Models keep their own licences.
