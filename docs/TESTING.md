# Testing Homefield before the shoot

Two test runs: the **RTX 5070 PC** (the full local path) and the **M1 8 GB Mac** (the light local path + Kaggle).
If anything fails, copy the error text, or the output of `uv run homefield doctor`, and send it over.

## A. RTX 5070 PC (Windows)

Start this early: the video models are big downloads.

1. Copy the `homefield` folder to `C:\homefield` (a short path avoids Windows path-length problems).
2. Open PowerShell in that folder and run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1
   ```
   You should see "Homefield hardware check … RTX 5070 … Tier 2".
3. Pick the models (India, balanced). This list covers everything the video shows:
   ```powershell
   uv run homefield recommend --use-cases photo,art,edit,video_real,motion,lipsync,voice,music,upscale --country IN
   ```
4. Hugging Face (needed for LTX-2.5 and FLUX.3 Klein): log in at huggingface.co and accept the licences at
   https://huggingface.co/Lightricks/LTX-2.5 and https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy.
   Create a Read token, then add this line to a new file called `.env` in the homefield folder:
   ```
   HF_TOKEN=hf_xxxxxxxx
   ```
5. Install and download. Downloads resume if they stop; just run the command again.
   ```powershell
   uv run homefield install
   uv run homefield download
   ```
6. Test every model:
   ```powershell
   uv run homefield test
   ```
7. Open the studio and try each tab:
   ```powershell
   uv run homefield start
   ```

**Faster test:** download only the small models first (`uv run homefield download z-image-turbo voxcpm2 seedvr2-7b frame-interp`)
and test those, then let the video models download while you shoot other parts.

**What to send back:** the output of `uv run homefield test` and `uv run homefield doctor`.

## B. Mac M1 8 GB

1. Open Terminal in the homefield folder and run:
   ```sh
   sh scripts/bootstrap.sh
   ```
   Expected: "Apple M1 … Mac tier 1 (8 GB)".
2. Pick the models:
   ```sh
   uv run homefield recommend --use-cases photo,voice,upscale,video_real --country IN
   ```
   Expected: Z-Image Turbo on this Mac, Kokoro voice on this Mac, frame smoothing on this Mac, video on Kaggle.
3. Install and test:
   ```sh
   uv run homefield install
   uv run homefield download
   uv run homefield test
   ```
   On 8 GB the first image downloads Z-Image Turbo (several GB) and can take a few minutes. Close other apps.
4. Studio: `uv run homefield start`, or double-click `Start Homefield.command`.
   (The first time, macOS may say it can't verify the script: right-click → Open.)

## C. Kaggle (either computer)

1. On kaggle.com: verify your phone (Settings), then Settings → API → **Create New Token**.
2. In the studio: Settings → paste the Kaggle API token and your Kaggle username → Save → **Check Kaggle**.
3. Video tab → pick **Wan 2.2 5B** → switch to **Kaggle** → type a prompt → Generate.
   The first run takes 10–20 minutes: it installs ComfyUI and downloads models on Kaggle. You can watch it at
   kaggle.com → Your Work → `homefield-worker`.

## D. OpenCode flow (what viewers will do)
1. Open the homefield folder in OpenCode → `/connect` → Nvidia → paste the key from build.nvidia.com.
2. Type `/setup` and follow the questions.
3. If the NVIDIA model is slow, press Tab and pick `homefield-backup`.
