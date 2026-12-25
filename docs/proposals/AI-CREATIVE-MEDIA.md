# NitroForge AI Media Capabilities

Status: implementation contract / capability matrix. Provider selection remains adapter-based; the examples below are candidates, not exclusive dependencies or a claim of completed integration.

## Image capabilities

| Capability ID | User operation | Required behavior | Output |
|---|---|---|---|
| `image.generate` | Text-to-image | Prompt, aspect ratio, quality, optional seed/style | Raster image |
| `image.edit` | Image-to-image | Preserve input identity where requested; explicit strength/mask | Raster image |
| `image.fill` | Generative fill | Masked region only; preserve unmasked pixels within documented tolerance | Full image + edit provenance |
| `image.erase` | Object/person removal | Mask-guided removal and inpainting; retain dimensions | Full image |
| `image.expand` | Outpainting / generative expand | Expand canvas in selected directions; retain original region | Expanded image + crop/offset metadata |
| `image.background.remove` | Transparent background | Alpha output, edge refinement, hair/fine-detail quality metadata | RGBA image |
| `image.background.replace` | Replace background | Segmentation plus generated or supplied replacement; preserve foreground | Composite + foreground mask |
| `image.upscale` | Upscale / restore | Declared scale, detail policy, no silent crop | Raster image |
| `image.product.enhance` | Product photo cleanup | Background, lighting and cleanup as separable operations | Raster image |

Candidate adapters to evaluate: FLUX Fill Pro for fill, FLUX Erase for removal, FLUX Outpainting for expansion, ComfyUI for user-controlled/local workflows, and specialized segmentation/background-removal models. Each candidate must pass quality, licensing, latency, privacy, cost and output-contract tests before admission.

## Video capabilities

| Capability ID | User operation | Required behavior | Output |
|---|---|---|---|
| `video.generate.text` | Text-to-video | Prompt, duration, aspect ratio, frame rate and quality limits | Video asset |
| `video.generate.image` | Image-to-video | Animate source while preserving subject identity within model limits | Video asset |
| `video.extend` | Extend a clip | Continuity metadata and explicit extension duration | Video asset |
| `video.background.remove` | Remove background | Per-frame segmentation, temporal smoothing, alpha-capable output where supported | Video + optional alpha matte |
| `video.background.replace` | Replace background | Foreground matte + replacement plate/generation + temporal consistency | Composite video |
| `video.object.remove` | Remove object/person | Track mask over time, inpaint frames, temporal consistency checks | Video asset |
| `video.enhance` | Enhance/upscale | Frame-rate/resolution limits, preserve duration/audio policy | Video asset |
| `video.reframe` | Smart crop | Subject tracking, target aspect ratio, safe areas | Reframed video |
| `video.captions` | Captions/subtitles | Timestamped transcript, language, speaker labels where supported | Subtitle track + optional burned-in render |
| `video.translate` | Translate/dub | Transcript alignment, voice consent and timing controls | Audio/subtitle tracks |

Video generation, video editing, and video background removal are distinct capabilities with distinct adapter contracts and cost units. Do not pretend a generation model provides frame-accurate editing or alpha mattes unless verified.

## Audio capabilities

| Capability ID | User operation | Required behavior | Output |
|---|---|---|---|
| `audio.isolate` | Voice isolation | Separate voice and accompaniment/noise where supported | Audio stems |
| `audio.denoise` | Noise/echo removal | Preserve speech intelligibility; declare processing profile | Audio asset |
| `audio.transcribe` | Transcription | Word/segment timestamps, language and confidence | Transcript |
| `audio.voiceover` | Text-to-speech | Voice, language, pronunciation and consent policy | Audio asset |
| `audio.translate` | Speech translation | Preserve alignment and source transcript | Audio + transcript |

## Adapter contract requirements

Every adapter advertises:
- capability IDs and supported operations;
- accepted MIME/container/codec, dimensions, duration, frame rate, channels and size limits;
- output formats and alpha/matte support;
- unit-cost estimator and final usage report (image, frame, second, token, or model-specific unit);
- region, retention, training-use and deletion declarations;
- async job creation, polling/webhook progress, cancellation and idempotency support;
- error mapping, retry classification and provider health.

The orchestrator normalizes results into a NitroForge asset manifest. Never expose provider SDK types in studio APIs. Provider model names and prices are runtime configuration, not constants in editor code.

## Background removal quality gates

- Transparent PNG/WebP image output must include a valid alpha channel, not a checkerboard baked into pixels.
- Video alpha output must be explicit; if a provider only returns a flattened composite, label it accordingly.
- Test hair, fur, motion blur, translucent objects, fine edges, low contrast, shadows and complex backgrounds.
- Video tests must measure temporal flicker, edge chatter, subject leakage and audio preservation.
- Support user refinement through masks/brushes and allow re-run without destroying the original.
- Keep original asset and derived outputs separate; never overwrite the source.

## Cost and safety

Quote cloud work using current provider pricing and actual request parameters. A quote must include maximum expected usage and expiry. Reconcile final provider usage; refund unused reservations. Local processing is free to the user. Apply provider-specific rate limits, content policies and size limits centrally.

## Acceptance

A capability is only marked available after real provider adapter tests with fixtures, output validation, cost reconciliation, failure/cancellation tests, privacy/deletion verification, and at least one consuming studio integration. Keep unsupported platforms and provider limitations explicit.
