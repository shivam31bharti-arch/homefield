# Homefield

**Your own AI studio. Free, on your computer.**

Images, photo edits, video, motion transfer, lip-sync, voiceovers, music and upscaling, all in one dashboard.
Homefield checks your computer, asks what you want to make, and installs the **best free open model that actually runs
on your hardware**. Then it **tests each one on your PC**. No credits, no subscription.

No strong graphics card? Jobs can run on **Kaggle's free GPUs** (about 30 hours a week). Want premium models anyway?
Paste your own **fal.ai** or **Google Gemini** key. Paid options are always labelled with their price.

> Homefield is an independent open-source project. It is not affiliated with Higgsfield or any model maker.
> Every free model runs an **official ComfyUI workflow template**, maintained by the ComfyUI team.

---

## What you need
- **Windows 10/11, macOS (Apple Silicon) or Linux**
- For video on your own PC: an **NVIDIA card with 8 GB+** (12 GB+ recommended) and **32 GB RAM**. AMD (ROCm) works for most models.
- Any laptop works for voice, and for everything else through Kaggle.
- Free disk space: 20 GB (light) to 120+ GB (all the video models).
- [OpenCode](https://opencode.ai) (free) and a free NVIDIA API key from [build.nvidia.com](https://build.nvidia.com). OpenCode is the AI that installs everything for you.

## Install (about 15 minutes, plus model downloads)
1. **Download** this repo: green **Code** button → **Download ZIP**, then unzip it somewhere short like `C:\homefield`.
   (Or `git clone` it.)
2. **Open the folder in OpenCode.** The first time, type `/connect`, choose **Nvidia** and paste your free key from build.nvidia.com.
3. Type **`/setup`** and answer the questions. The agent will:
   - check your PC (graphics card, memory, disk),
   - ask what you want to make (photos, anime, video, voice, music…) and your country (for licences),
   - show which models fit your PC and how big they are,
   - install ComfyUI, download the models, and **test each one**.
4. Open the studio: double-click **Start Homefield** (`Start Homefield.bat` on Windows, `Start Homefield.command` on Mac),
   or type `/start` in OpenCode. It opens at http://127.0.0.1:7860.

Other commands in OpenCode: `/fix` (something broke), `/kaggle` (connect free GPUs), `/test`, `/add-model`, `/update`.
If NVIDIA's free model is slow, press **Tab** to switch to the `homefield-backup` agent (a free OpenCode model).

<details><summary>Manual install (without OpenCode)</summary>

```bash
# Windows (PowerShell):  powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1
# macOS / Linux:         sh scripts/bootstrap.sh
uv run homefield recommend --use-cases photo,video_real,voice --country IN --priority balanced
uv run homefield install
uv run homefield download
uv run homefield test
uv run homefield start
```
</details>

## What Homefield picks (examples)

| Your computer | Images | Video | Voice | Everything else |
|---|---|---|---|---|
| Laptop, no graphics card | Kaggle (Z-Image Turbo) | Kaggle (Wan 2.2 5B) | Kokoro, on your CPU | Kaggle or paid key |
| Mac M1 8 GB | Z-Image Turbo (MLX) | Kaggle | Kokoro | Kaggle |
| RTX 4060 8 GB | Z-Image Turbo | Wan 2.2 5B | VoxCPM2 | FLUX.2 Klein edits, SeedVR2 upscaling |
| RTX 5070 12 GB | Z-Image Turbo / FLUX.3 Klein | LTX-2.5, or MiniMax H3 where licensed | VoxCPM2 | Wan Animate 2 motion, LTX lip-sync, ACE music |
| RTX 4090 24 GB | + Ming Image, H3-Image | H3 / LTX-2.5 | VoxCPM2 | + SCAIL-2, InfiniteTalk |

Run `uv run homefield recommend --preset rtx5070 --use-cases photo,video_real` to see the picks for other PCs
(`--list-presets` lists them all).

## Tools in the studio
| Tool | Free local models |
|---|---|
| **Image** | Z-Image Turbo, FLUX.3 Klein, Krea 2, Ming Image 0.2, MiniMax-H3-Image |
| **Edit** | FLUX.3 Klein, FLUX.2 Klein 4B, Qwen-Image-Edit 2511, H3-Image (incl. Character Swap) |
| **Video** | LTX-2.5 (with sound), MiniMax H3 / Pika H3 Flex / FastH3 (with sound), Wan 2.2 5B |
| **Motion** | Wan Animate 2, SCAIL-2 character replacement |
| **Lip Sync** | LTX-2.3 talking avatar, InfiniteTalk (two speakers) |
| **Voice** | VoxCPM2 (30 languages incl. Hindi, cloning, voice design), Kokoro (any CPU) |
| **Music** | ACE Music V1 Flash, ACE-Step 1.5, MiniMax Music 3, Stable Audio 3 (sound effects) |
| **Upscale** | SeedVR2 3B/7B, RelayVSR 2×/4×, FILM frame interpolation, Real-ESRGAN |

Paid (your key): fal.ai (Z-Image, Muse, Nano Banana 3, GPT Image 2.6, Wan, H3 Max Turbo, Muse Video 2, HappyWan,
HeyGen avatar, LatentSync, ElevenLabs, SeedVR2, FlashVSR) and Gemini (Nano Banana 3, Omni Flash video, Gemini TTS).

## Licences: read before you publish
Each model card shows its licence. Highlights:
- **Free for any use:** Z-Image Turbo, FLUX.2 Klein 4B, Qwen-Image-Edit 2511, Wan 2.2, Wan Animate 2, SCAIL-2,
  InfiniteTalk, VoxCPM2, Kokoro, ACE-Step 1.5, SeedVR2, RelayVSR, FILM, Ming Image.
- **Free below a revenue limit:** FLUX.3 Klein ($5M), LTX-2.5 and LTX-2.3 ($10M), ACE Music Flash ($500K),
  MiniMax Music 3 ($20M, credit MiniMax), Stable Audio 3 ($1M), Krea 2 (check its licence).
- **MiniMax H3 and H3-Image are not licensed in the US, EU, UK or South Korea.** Homefield hides them there.
  Elsewhere, credit "Powered by MiniMax H3".
- Label AI-generated content when you publish it. Don't make content of real people without their consent.

## Kaggle (free GPUs)
Verify your phone on kaggle.com, create an API token (Settings → API), and paste it in Homefield's **Settings**.
Homefield packs your jobs into a private Kaggle notebook (no web UI, no tunnel), runs them on a T4 GPU and downloads
the results. The first run takes 10–20 minutes. Kaggle sometimes has a queue. See [docs/FAQ.md](docs/FAQ.md).

## How it works
- `homefield detect` reads your GPU, RAM and disk. `homefield recommend` scores every model in
  [`catalog/models.yaml`](catalog/models.yaml) for your hardware, use case, country and licence needs.
- ComfyUI is installed with ComfyUI's official [comfy-cli](https://github.com/Comfy-Org/comfy-cli), and each model runs
  its official workflow template with your prompt, images and settings filled in.
- The studio is a small local web app (FastAPI + plain JavaScript) that only listens on your own computer.
- Keys live in `.env` on your computer and are only sent to their own service.

## Credits
ComfyUI and comfy-cli (Comfy Org, GPL-3.0, installed as separate tools), the model makers listed above,
kokoro-onnx, VoxCPM, mflux, and the research by the open-source community.

MIT licence for Homefield's own code. Models keep their own licences.
