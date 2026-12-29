# NitroForge AI — Prism and Studio Integration

Status: integration contract. Prism remains the native, editable image-document engine; AI jobs run outside the engine and return assets that Prism imports through its existing document API.

## Prism boundary

Prism's Rust engine owns document state, layers, masks, selections, pixels, undo/redo and compositing. It is synchronous, single-threaded and I/O-free under the ratified Ignition contract. Do not add provider networking, model inference, database access, billing or job queues to `prism-engine`, `ignition-core`, `nf-sys`, or the Nitro host.

The AI orchestrator receives a stable asset reference and a bounded export of the relevant image/selection/mask. It returns a derived image and optional mask/provenance manifest. The studio imports the result as a new editable layer or a non-destructive version. It must never silently replace the source.

## Image workflow

1. User selects a layer, region, object, or background in Prism.
2. Studio creates a bounded input asset and explicit mask/selection manifest.
3. Shared AI client requests a capability and obtains a local/cloud decision.
4. For cloud work, the user approves the credit quote; the job is reserved and tracked asynchronously.
5. Job returns a validated result asset, optional alpha/matte, provider/model provenance, dimensions, color-space and edit parameters.
6. Studio previews before applying. Apply imports as a new raster layer, mask, or derived version using supported Prism document operations.
7. Existing undo/redo applies to the import operation. The original pixels and source asset remain recoverable.
8. User can refine the mask and rerun without losing earlier outputs.

## Operation mapping

| AI action | Prism result |
|---|---|
| Generative fill | New raster result layer clipped/aligned to the selected region; preserve original and mask |
| Object removal | New raster result layer or explicit merged result layer; preserve original |
| Background removal | Foreground RGBA layer plus optional editable mask |
| Background replacement | Replacement composite as a new layer/group with foreground and background separated when available |
| Outpainting | New canvas/artboard dimensions plus expanded raster layer; preserve original crop/offset metadata |
| Upscale | New higher-resolution document/version; never silently resize original |
| Text-to-image | New imported image document or layer |

Do not invent new Prism operation names in the AI client. First use the existing typed Prism API and verify that it can express the intended result. If a required atomic import/resize/mask operation is missing, add it through the normal Prism Rust engine + TypeScript API + authoritative `docs/ENGINE_OPS.md` + real-engine tests workflow.

## Video and audio workflow

- Video generation, editing, background removal and enhancement return ordinary media assets with explicit container, codec, dimensions, frame rate, duration, audio and alpha/matte metadata.
- Splice owns timeline state. The AI service must not mutate a Splice document during job execution. The user imports the validated output as a new clip/track after preview.
- Captions/transcripts return timestamped data that can be imported as captions/subtitle assets or timeline annotations through supported Splice APIs.
- Voice isolation and audio enhancement return new audio assets/stems; never overwrite the source recording.
- Preserve source-to-derived lineage and allow the user to relink or delete derived assets.

## Asset and undo rules

- Originals are immutable.
- Every result records source asset refs, capability, parameters, model/provider, creation time, output checksum and user approval/credit settlement reference (no secrets or raw signed URLs).
- Imports are explicit document mutations and participate in native undo/redo.
- A failed or cancelled remote job leaves the document unchanged.
- Large assets move through the shared asset pipeline; do not serialize large media blobs through ordinary JSON commands. Use bounded binary sidecars/asset references and validate limits at the host boundary.

## UI integration

Use the existing NYC-Tron UI pin and Forge editor-controls inventory. Do not recreate general controls or add a second design system. Add contextual actions to Prism, Photo, Splice, Folio and Pitch while keeping one shared AI client and job surface. Show progress, cancel, retry, preview, quote and output provenance in consistent native UI.

## Acceptance

Verify real Rust-engine round trips, import/undo/redo, mask alignment, color-space handling, alpha preservation, oversized input rejection, interrupted job behavior, duplicate-import protection, and platform-specific native builds. AI results must remain editable and source-preserving.
