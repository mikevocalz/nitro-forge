# @nitro-forge/media-ui

Frame-accurate video monitor for Nitro Forge on **Expo SDK 58**. The seek bar,
waveform and level controls it renders are Forge's editor controls.

## Where the components live

`NativeSeekBar`, `WaveformLane`, `LevelFader`, the timebase math and the
waveform math are in `@nitro-forge/editor-controls` (`packages/editor-controls`).
They were built in [NYC-Tron UI](https://github.com/mikevocalz/NYC-Tron-UI) and
moved to Forge on 2026-11-28. Import them from there:

```tsx
import { NativeSeekBar } from '@nitro-forge/editor-controls/NativeSeekBar';
import { WaveformLane } from '@nitro-forge/editor-controls/WaveformLane';
import { LevelFader } from '@nitro-forge/editor-controls/audio/LevelFader';
import { FRAME_RATES, framesToSeconds } from '@nitro-forge/editor-controls/timebase';
import type { WaveformPeak } from '@nitro-forge/editor-controls/waveform';
```

This package keeps only `@nitro-forge/media-ui/video`: `NativeVideoMonitor`
and its frame session (`createFrameSession`, `presentationIndex`,
`indexAtTime`), which present decoded frames from NYC-Tron's
`@nyc-tron/platform-services/media` decoder through the experimental
react-native-video build in `tooling/react-native-video-v1`. The root
re-exports of the editor controls were removed; nothing imported them.

The host owns the actual decoded media, player state and Rust document
session. No duplicate player or undo journal is created here.

### Platform contract

| Platform | Seek/slider | Waveform | Verification |
|---|---|---|---|
| iOS/iPadOS SDK 58 | SwiftUI via universal `@expo/ui` | RN native views | Source only, device NOT RUN |
| Android phone/tablet/Surface Duo | Jetpack Compose via `@expo/ui` | RN native views | Source only, device NOT RUN |
| Desktop/mobile web | `@expo/ui` web range | React Native Web views | Browser E2E NOT RUN |
| visionOS/PICO | **Not yet claimed** | **Not yet claimed** | Adapter/device QA required |

This is a **first P0 implementation slice**, not 341 completed components.
Follow-on work: native media decoder, scrubbing lifecycle and on-drag-release
events, Skia v3 GPU waveform tiles, live recording, accessible timeline
gestures, object snapping, and fold/hinge rotation + physical-device tests.
A local TS/CI test is not evidence of native function or view execution.

### Native API source reference

- Margelo `api-design`, `build-nitro-modules`, `swift`, `kotlin` skills.
- Expo `expo-ui` and `expo-module` skills.
- Expo 58 universal Slider source:
  https://github.com/expo/expo/tree/main/packages/expo-ui/src/universal/Slider

Do not import CapCraft AGPL code in this package. It is an independent
Forge component. CapCraft-derived controls, if used, stay in the explicit
AGPL module track and require their full combined-work license review.
