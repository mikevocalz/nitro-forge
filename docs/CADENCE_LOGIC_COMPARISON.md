# What Cadence learned from Logic Pro and BandLab

Sources: [Logic Pro for iPad](https://apps.apple.com/us/app/logic-pro-make-music/id1615087040),
[BandLab](https://apps.apple.com/us/app/bandlab-music-maker-beats/id968585775),
[Logic Pro effects guide](https://help.apple.com/pdf/logicpromac-effects/en_US/logic-pro-mac-effects-user-guide.pdf),
[instruments guide](https://help.apple.com/pdf/logicpromac-instruments/en_US/logic-pro-mac-instruments-user-guide.pdf),
[control surfaces guide](https://help.apple.com/pdf/logicpromac-css/en_US/logic-pro-mac-control-surfaces-support-guide.pdf).
Only published descriptions were read; no code, presets, names or artwork were copied.

| Idea | In Cadence | Proof |
| --- | --- | --- |
| A few plain controls over a deep effect | Sound panel: Tone, Punch and Space edit the same settings as the detailed EQ, compressor and reverb | `cadence-fx.test.mjs` |
| Channel EQ, compressor, reverb | Five-band EQ, soft-knee compressor, convolution reverb on each track | `verify-cadence-sound.mjs`, on exported WAV files |
| Meters | Every track, bus and both output channels, with peak hold, clip light and gain reduction | same |
| Automation | Level and pan, drawn over the track | same |
| One-tap mastering | Five styles with an intensity control, a -1 dB ceiling and loudness matching to -14 LUFS (BS.1770) | same: the exported file measures -14.08 LUFS |

Choices worth knowing:

- The compressor is ours (`cadence-compressor.web.ts`). The browser's fades in from silence for about 150 ms, which removed the first beat of an export.
- Track and bus stems leave mastering out, because a master compressor reacts to the whole mix. "Include master" adds the mastered mix.
- Automation belongs to the timeline, so moving a track does not move it.

Not built: stem splitting, session players, sampler instruments, pitch correction, tempo changes inside a song, hardware control surfaces, automation of effects.
