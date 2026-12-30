# Splice compared with Adobe Premiere for iPhone and iPad

Reviewed December 23, 2026. Premiere was read from its App Store page only: <https://apps.apple.com/us/app/adobe-premiere-video-editor/id6742757464>. Nobody opened the app. No Adobe code, artwork, names or wording is used.

## What the listing shows

- Captions are a headline feature: made from speech, styled from presets, previewed in motion.
- One edit is delivered in several shapes, so fit, fill and cropping sit close to the timeline.
- The December update added keyframe easing presets and hiding a clip. Both are small controls that save repeated work.
- Reviewers complain about the playhead jumping to the start, sound drifting from picture, lag on long projects, and accessibility. Splice's exports share one clock for picture, captions and sound, and every new control works from the keyboard.

## What Splice does now

"Tested" means `apps/studio-preview/verify-splice-captions.mjs` does it in Chromium and checks the pixels, sound or bytes that come out, or a unit test covers it.

| Feature | State | Notes |
| --- | --- | --- |
| Captions track | Tested | Add, type, drag, trim, split, merge, delete, by pointer or keyboard. Captions stay with their shot, or with the soundtrack, through trims, splits, moves, hiding and versions. |
| SRT and WebVTT | Tested | Import and export. Styling and positions inside imported files are dropped. |
| Caption styles | Tested | Six presets, then size, weight, position, background, colours and a marked word. Word timing is estimated from word length. |
| Burn-in switch | Tested | Monitor, stills, offline render and real-time render draw the same captions. |
| Timing a script to the audio | Tested | Spreads a pasted script over the parts louder than the background. It does not listen to the words. Music under a voice reads as one long stretch. |
| Hold to scrub | Tested | Hold the monitor, then drag by whole frames. Slow movement or Shift is finer. |
| Safe areas | Tested | Title and action safe, 9:16, 1:1, 4:5. Never exported. The 9:16 margins are a general allowance, not one app's published numbers. |
| Frame shapes | Tested | 16:9, 9:16, 1:1 and 4:5, with fit, fill and crop position for each shot. |
| Hide a shot | Tested | Out of playback, length and export until shown again. |
| Beats | Tested | Tempo from Cadence or estimated from the audio, marks, snapping, and trimming every cut to a beat in one undo step. One steady tempo for the whole track. |
| Easing | Tested | Ten curves, including strong, anticipate, overshoot, rebound and hold. One curve per layer. |
| Clip sound | Tested | Fade in, fade out and volume keys, in the monitor and both exports. |

## What it does not do

- **Speech to text.** Some versions of Chrome can recognise speech from an audio track on the device after a separate language download. That route was not tested, so Splice offers no automatic captions rather than ones that may not appear.
- Several video tracks, picture in picture, transitions, chroma key and track mattes.
- Speed changes, reverse, freeze frames and stabilisation.
- Background removal, generated media, stock libraries and templates.
- Trimming a shot by dragging its edge on the timeline. In and Out are sliders in the inspector.
- Tempo that changes during a song.
- 4K output. The largest frame is 1080 on its short side. Offline render makes WebM only, up to 5 minutes.
