# Homefield handoff: put the version 1 preview online

29 December 2026. The work is finished and tested. What is left is one push to the public repo, `toolod-glitch/homefield`, from a computer that is signed in to GitHub as `toolod-glitch`.

## What goes online

Homefield is a free, open-source AI studio that runs on your own computer. It has two designs:

| Branch in `toolod-glitch/homefield` | What it holds |
|---|---|
| `main` | Version 2 (the current design) and the README |
| `version-1` | Version 1 (the first design) |
| `gh-pages` | The website: version 2's preview at the root, version 1's preview in the folder `v1/` |

Version 2 already has an online preview at https://toolod-glitch.github.io/homefield/. Version 1 has none yet. This handoff adds it at https://toolod-glitch.github.io/homefield/v1/ and links to it from the README, from version 2's download window and from the foot of version 2's home page.

## The three commits

They are in this repo (`shivam31bharti-arch/homefield`), one per branch. Each one sits directly on top of what `toolod-glitch/homefield` has today.

| Branch here | Commit | Goes to branch | That branch must be at |
|---|---|---|---|
| `handoff-main` | `f2b9d0cf407c86a4172918645fc82d36c4a11814` | `main` | `217922e51df317c86801ec55f16fc5ff74fa96b8` |
| `handoff-version-1` | `9b5f740b6559b50053cb172eea8f162298ad8c24` | `version-1` | `9ad4069097e469dc36ce249619acff4c7f2439b0` |
| `handoff-gh-pages` | `c8a0fa99a2b033e9101a55884172d7a37ebdbce5` | `gh-pages` | `3f2f59f1ad8ec47f8d437792d649cfe7825d798e` |

Nothing needs to be built or installed. The commits already contain the finished pages.

## Steps

The commands work in a Mac or Linux terminal and in PowerShell. Run them one at a time.

1. Make a fresh copy in a new folder, so no existing copy is touched:

   ```
   git clone https://github.com/toolod-glitch/homefield.git homefield-publish
   cd homefield-publish
   ```

2. Get the three commits:

   ```
   git remote add handoff https://github.com/shivam31bharti-arch/homefield.git
   git fetch --no-tags handoff handoff-main handoff-version-1 handoff-gh-pages
   ```

3. Check that the public repo has not moved. The three ids must match the last column of the table above:

   ```
   git ls-remote --heads origin main version-1 gh-pages
   ```

   If one is different, stop and tell the owner. Don't merge or rebase.

4. Look at what changes, if you like:

   ```
   git log --oneline origin/main..handoff/handoff-main
   git log --oneline origin/version-1..handoff/handoff-version-1
   git log --oneline origin/gh-pages..handoff/handoff-gh-pages
   ```

   Each one shows exactly one commit.

5. Publish all three together. Either all of them go up or none does:

   ```
   git push --atomic origin f2b9d0cf407c86a4172918645fc82d36c4a11814:refs/heads/main 9b5f740b6559b50053cb172eea8f162298ad8c24:refs/heads/version-1 c8a0fa99a2b033e9101a55884172d7a37ebdbce5:refs/heads/gh-pages
   ```

6. GitHub needs a few minutes to rebuild the website. Then check:

   - https://toolod-glitch.github.io/homefield/v1/ opens version 1, with pictures.
   - https://toolod-glitch.github.io/homefield/ still opens version 2, and "See version 1" at the foot of the page goes to version 1.
   - The README at https://github.com/toolod-glitch/homefield links to both previews.

## Rules

- Never force a push and never rewrite the history of `toolod-glitch/homefield`. A notebook for viewers uses commit `55cc5d2`, which has to stay.
- Push only these three commits. Don't make tags or releases, and don't change repo settings.
- Don't push anything to `shivam31bharti-arch/homefield`.
- If GitHub answers "403" or "Permission denied", this computer is signed in to a different account. Stop and tell the owner. Never ask for a password or token in the chat.

## For later updates

Version 1's preview lives in the folder `v1/` of `gh-pages`. Whoever updates version 2's preview there must keep that folder.
