# QA report: launch-short (en)

- File: `.studio/build/launch-short/final/en/launch-short.en.mp4`
- Checked: 2026-12-05T18:21:05.926Z
- Result: **all automatic checks passed**

|     | Check                                                 | Detail                                                                                        |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| ✅  | resolution                                            | 1080×1920 (manifest 1080×1920)                                                                |
| ✅  | frame rate                                            | 30.00 fps (manifest 30)                                                                       |
| ✅  | duration                                              | 34.700 s (manifest 34.668 s, ±0.1)                                                            |
| ✅  | audio present                                         | aac, 48000 Hz, 2 ch                                                                           |
| ✅  | everything generated                                  | narration, media and takes present                                                            |
| ✅  | loudness                                              | -14.1 LUFS integrated (target -14 ±1 LU), LRA 4.5 LU                                          |
| ✅  | true peak                                             | -1 dBFS (limit -1.5 dBTP)                                                                     |
| ✅  | scene hook: captions = script                         | identical                                                                                     |
| ✅  | scene hook: not shorter than its voice                | the voice ends 0.35 s before the cut                                                          |
| ✅  | scene meet: captions = script                         | identical                                                                                     |
| ✅  | scene meet: not shorter than its voice                | the voice ends 0.35 s before the cut                                                          |
| ✅  | scene quotas: captions = script                       | identical                                                                                     |
| ✅  | scene quotas: not shorter than its voice              | the voice ends 0.35 s before the cut                                                          |
| ✅  | scene quotas: focus region exists                     | rect:40,441,1026,368                                                                          |
| ✅  | scene context: captions = script                      | identical                                                                                     |
| ✅  | scene context: not shorter than its voice             | the voice ends 0.35 s before the cut                                                          |
| ✅  | scene context: focus region exists                    | rect:40,114,1026,286                                                                          |
| ✅  | scene costs: captions = script                        | identical                                                                                     |
| ✅  | scene costs: not shorter than its voice               | the voice ends 0.71 s before the cut                                                          |
| ✅  | scene costs: focus region exists                      | card:Summary                                                                                  |
| ✅  | scene customize: captions = script                    | identical                                                                                     |
| ✅  | scene customize: not shorter than its voice           | the voice ends 1.30 s before the cut                                                          |
| ✅  | scene end: captions = script                          | identical                                                                                     |
| ✅  | scene end: not shorter than its voice                 | the voice ends 0.35 s before the cut                                                          |
| ✅  | scene meet: held frame is finished                    | screen still for 0.5 s before the hold                                                        |
| ✅  | scene quotas: held frame is finished                  | screen still for 0.5 s before the hold                                                        |
| ✅  | scene context: held frame is finished                 | screen still for 0.5 s before the hold                                                        |
| ✅  | scene costs: held frame is finished                   | screen still for 0.5 s before the hold                                                        |
| ✅  | scene hook: captions inside safe zone                 | 4 captions, 0 outside                                                                         |
| ✅  | scene hook: caption contrast                          | worst 13.0:1 at 0.51 s (fails below 3:1, warns below 4.5:1)                                   |
| ✅  | scene meet: captions inside safe zone                 | 4 captions, 0 outside                                                                         |
| ✅  | scene meet: caption contrast                          | worst 13.1:1 at 6.11 s (fails below 3:1, warns below 4.5:1)                                   |
| ✅  | scene quotas: captions inside safe zone               | 5 captions, 0 outside                                                                         |
| ✅  | scene quotas: caption contrast                        | worst 13.4:1 at 10.73 s (fails below 3:1, warns below 4.5:1)                                  |
| ✅  | scene quotas: captions clear of rect:40,441,1026,368  | 0 of 5 would overlap the spotlight                                                            |
| ✅  | scene context: captions inside safe zone              | 3 captions, 0 outside                                                                         |
| ✅  | scene context: caption contrast                       | worst 13.4:1 at 17.24 s (fails below 3:1, warns below 4.5:1)                                  |
| ✅  | scene context: captions clear of rect:40,114,1026,286 | 0 of 3 would overlap the spotlight                                                            |
| ✅  | scene costs: captions inside safe zone                | 2 captions, 0 outside                                                                         |
| ✅  | scene costs: caption contrast                         | worst 13.3:1 at 20.38 s (fails below 3:1, warns below 4.5:1)                                  |
| ✅  | scene costs: captions clear of card:Summary           | 0 of 2 would overlap the spotlight                                                            |
| ✅  | scene customize: captions inside safe zone            | 2 captions, 0 outside                                                                         |
| ✅  | scene customize: caption contrast                     | worst 13.2:1 at 25.81 s (fails below 3:1, warns below 4.5:1)                                  |
| ✅  | contact sheet                                         | .studio/build/launch-short/en/qa/contact-sheet.png (LOOK AT IT before calling the video done) |
| ✅  | end-of-scene sheet                                    | .studio/build/launch-short/en/qa/contact-sheet-end.png (every command finished printing?)     |
| ✅  | storyboard                                            | .studio/build/launch-short/en/qa/storyboard.png (one frame a second: look at every frame)     |

## Look at the contact sheet

![contact sheet](contact-sheet.png)

- Does each spotlight frame its box exactly?
- Do captions stay off what's being described?
- Is anything cut at the frame edges?
- Is the end card readable?

## Look at the end of each scene

![end-of-scene contact sheet](contact-sheet-end.png)

- Each frame is the last moment before a cut. Has every command finished printing (no half-drawn screen)? If not, raise that scene's `liveSeconds`.
- Single frames: `NN-<scene>.png` (middle) and `NN-<scene>-end.png` (end) in this folder.

## Listen for

- The voice: pace, tone, no clipped words at scene cuts.
- Pronunciation of "npx" (sent as "N P X"), "7d" (sent as "seven day"), "14d" (sent as "fourteen day"), "agy-powerline" (sent as "A. G. Y. powerline"), "agy" (sent as "A. G. Y.").
- Effect levels against the voice (sfxVolume 0.55).
- The cuts between scenes: no doubled or missing breaths.
