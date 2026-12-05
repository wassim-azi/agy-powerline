# agy-powerline launch Short

A 35-second vertical video (1080×1920, 30 fps, H.264 + AAC, -14 LUFS) for YouTube Shorts, TikTok and Reels.

- **Video:** [agy-powerline-short.mp4](agy-powerline-short.mp4)
- **Thumbnail:** [thumbnail.png](thumbnail.png)
- **Preview:** [one frame a second](preview/storyboard.png), and each scene's [middle](preview/contact-sheet-mid.png) and [last frame](preview/contact-sheet-end.png)
- **Title, description and upload notes:** [metadata.md](metadata.md)
- **Automatic QA:** [qa-report.md](qa-report.md), and the narration as Gemini heard it, with IPA: [narration-check.md](narration-check.md)

This folder holds the deliverables and every source the video is made from. Nothing in it is part of the npm package (`package.json` `files`), and no product code was changed.

## Script

| Time    | Scene     | Picture                                                                                 | Headline                        | Narration                                                                   |
| ------- | --------- | --------------------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------- |
| 0–5 s   | hook      | AI-generated clip: a developer watching their agent work at night                       | Building with AI?               | Your AI coding agent is working. But who's keeping track of your limits?    |
| 5–10 s  | meet      | `npx agy-powerline render --demo`, typed and run                                        | Meet agy-powerline.             | Meet agy-powerline: your AI coding status line, right in your terminal.     |
| 10–15 s | quotas    | Spotlight on the 5h, 7d, Claude and run-out forecast rows                               | Monitor your AI quotas.         | Monitor your Gemini and Claude quotas, your pace, and when they'll run out. |
| 15–20 s | context   | Spotlight on agent, model, context, cache, project and Git                              | Keep context and Git in sight.  | Keep your context window, agent activity and Git branch in view.            |
| 20–24 s | costs     | `npx agy-powerline usage 7d`, spotlight on the Summary card                             | Track tokens & estimated costs. | Track tokens and estimated costs, day by day.                               |
| 24–29 s | customize | `npx agy-powerline`, Themes tab, live preview from Mocha to Dracula                     | Your terminal. Your style.      | Customize everything to fit the way you work.                               |
| 29–35 s | end       | End card: logo, "Less guessing. More building.", `npx agy-powerline`, agy-powerline.com |                                 | Less guessing. More building. Get started with agy-powerline today.         |

Every claim was checked against agy-powerline v2.1.1 (commit 9cc2da6): README sections "Why agy-powerline", "Customize" and "Usage dashboard", and `docs/configuration.md` (widgets, run-out forecast, labels). Costs are shown as estimates, as the tool labels them.

## What is real, what is generated

- **Terminal scenes are real recordings** of agy-powerline 2.1.1 (packed from this repository at 9cc2da6) in PowerShell 7, recorded with VHS. They use the tool's demo mode and a demo usage history, so the numbers are sample data; a "Demo data" label is on screen and the description says so.
- **The opening clip is AI-generated** (Google Gemini Omni, 6 s at 720p, upscaled). The person is invented. It carries Google's invisible SynthID watermark.
- **The narrator's voice is AI-generated** (Google Gemini text-to-speech, voice "Charon").
- **Sound effects are synthesized** by [source/sfx/make-sfx.py](source/sfx/make-sfx.py) (numpy and ffmpeg, no samples). There is no music.
- When uploading, turn on YouTube's "Altered or synthetic content" setting and TikTok's "AI-generated content" label ([metadata.md](metadata.md)).

## Sources

| Path                                                               | What                                                                                            |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| [source/video.json](source/video.json)                             | The full spec: scenes, narration, headlines, camera, actions, effects, clip prompt              |
| [source/project.json](source/project.json)                         | The studio's agy-powerline project: links, sources, disclosures, brand, pronunciation           |
| [source/statusline.config.json](source/statusline.config.json)     | The agy-powerline configuration used in the recordings                                          |
| [source/terminals/](source/terminals/)                             | VHS tapes and the raw takes (`bar`, `usage`, `editor`), and the usage dashboard's probed layout |
| [source/narration/](source/narration/)                             | The seven narration lines as voiced                                                             |
| [source/media/agent-at-night.mp4](source/media/agent-at-night.mp4) | The generated opening clip, as returned                                                         |
| [source/sfx/](source/sfx/)                                         | The effect files and the script that makes them                                                 |
| [source/manifest.en.json](source/manifest.en.json)                 | The rendered timeline: every scene, word timing, caption, camera and effect                     |

## How it was made

Everything ran in a hosted Linux environment, not on a personal computer, with the private `wassim-azi/agy-powerline-studio` repository at commit `64168cb1681f541ae9ad26bfb855d5a5547d6ab777151aa6cfaa33f652512d2f` (branch `develop`), which holds the pipeline and the Remotion composition.

Installed for the run: Node.js 22 and the studio's npm dependencies (Remotion 4, Zod, tsx), VHS 0.12.2 (`go install`), ttyd 1.7.7, PowerShell 7.5.4, ffmpeg, Chromium (headless shell, for Remotion and VHS), JetBrains Mono and the Symbols Nerd Font.

```bash
# In agy-powerline-studio, with GEMINI_API_KEY in .env
npm run studio -- plan launch-short                      # spec check, script, cost
npm run studio -- media launch-short --yes               # the opening clip (Gemini)
npm run studio -- record launch-short                    # the three VHS takes (packs agy-powerline from the local clone)
npm run studio -- probe launch-short                     # card boxes in the usage dashboard
python3 videos/launch-short/sfx/make-sfx.py              # sound effects
npm run studio -- audio launch-short --yes               # narration (Gemini TTS)
npm run studio -- hear launch-short                      # transcript and IPA of every line
npm run studio -- render launch-short                    # Remotion render, loudness to -14 LUFS, thumbnail
npm run studio -- meta launch-short                      # title, description, upload notes
npm run studio -- check launch-short                     # automatic QA
```

QA, beyond the automatic checks: each narration line was transcribed back to confirm the words, and "agy" was checked phonetically to be spelled A-G-Y (one line was re-voiced until it was); caption timing was compared with a transcription's word times (within about 0.2 s); every second of the final video and the scene sheets were reviewed for spelling, framing, sharpness and branding.

## Lessons for the next video

These are written into the studio's `AGENTS.md`, `README.md` and `make-short` skill; in short:

- A hosted session may block ElevenLabs: use the Gemini narrator and synthesized effect files.
- Gemini TTS reads any style direction aloud, so it gets the line alone; and its answer can be a whole WAV file, not raw samples.
- Check narration with `hear` and read the IPA: a plain transcript writes "AGY" or "AGI" whatever was said.
- Review the one-frame-a-second storyboard, not only the per-scene sheets: it is what showed headlines over the terminal, a spotlight on an empty box and a lower third over the output.
- Keep effects within the video's length (it changes the file's duration) and lay a quiet room tone under holds, so no cut drops to dead silence.

## Cost

| Item                                         | Cost (estimated from Google's published rates) |
| -------------------------------------------- | ---------------------------------------------- |
| Opening clip, Gemini Omni, 6 s at 720p       | $0.42                                          |
| Narration, Gemini TTS, all takes and retakes | about $0.05                                    |
| Transcription checks (Gemini Flash)          | under $0.02                                    |
| ElevenLabs, music, stock                     | $0                                             |
| **Total**                                    | **about $0.49**                                |
