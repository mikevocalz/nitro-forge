# NitroForge AI Creative Platform

Status: implementation contract / RFC. This document defines the shared AI capability boundary for the existing NitroForge AI 1.0 work. It does not claim that provider execution, billing, or editor integrations are implemented.

## Product scope

One shared AI platform powers the existing NitroForge applications. It is not a separate creative app and must not become a second document engine.

- Image: generative fill, object removal, outpainting/expansion, background removal/replacement, upscaling/restoration, text-to-image, image-to-image.
- Video: text-to-video, image-to-video, video extension, object/person removal, background segmentation/replacement, enhancement/upscaling, reframing, captions and translation.
- Audio: voice isolation, denoise/de-reverb, transcription, captions, voiceover and translation.
- Shared: prompt assistance, asset history, job progress/cancellation, provider routing, policy checks, privacy controls, credit quote/reserve/settle/refund, team/admin controls.

## Architectural boundary

The platform belongs above the document engines:

```
NitroForge studio surfaces
  ├─ Prism / Photo / Splice / Folio / Pitch integrations
  └─ shared AI client (typed task API)
          │
          ▼
AI orchestration service (async, network-capable)
  ├─ capability registry + provider adapters
  ├─ local/cloud policy router
  ├─ job queue, progress, cancellation, retries
  ├─ asset ingress/egress + safety/privacy policy
  └─ credit quote / reserve / settle / refund
          │
          ├─ local model/runtime adapters
          └─ cloud provider adapters
                  │
                  ▼
            generated media assets
                  │
                  ▼
        import into native document engines
```

**Ignition and product engines remain pure document engines.** The ratified engine contract requires synchronous, single-threaded, I/O-free state machines. Do not put HTTP, provider SDKs, queues, credentials, billing, model downloads, or long-running inference inside Rust engines or the Nitro host. The AI service produces bounded result assets; the existing Rust engines own the editable document state after import.

## Shared task contract

Every task must carry:
- `taskId`, `capability`, `inputAssetRefs`, `parameters`, `requestedQuality`, `privacyMode`, `executionPreference`, `idempotencyKey`.
- An explicit output contract: media type, dimensions/duration, encoding, alpha/transparent-background expectation, color-space metadata, and maximum byte size.
- A state machine: `queued → validating → quoted → reserved → running → finalizing → succeeded`; terminal alternatives are `failed`, `cancelled`, and `refunded`.
- Progress events with monotonic sequence numbers; cancellation is best-effort once a provider has begun non-interruptible work.
- Stable error categories and retryability. Never retry non-idempotent billable work without an idempotency key.

Provider adapters implement a common capability interface and declare supported inputs, outputs, limits, regions, data-retention behavior, cost units, cancellation semantics and health. Do not leak vendor request/response shapes into studio packages.

## Local/cloud routing

Default policy is automatic local/cloud routing, consistent with the accepted product decision:
1. Check capability and input compatibility.
2. Prefer local when a supported local model can meet the requested quality, latency, memory and device constraints.
3. Local execution is free to the user and must not reserve cloud credits.
4. Route to cloud when local capability is absent or fails the selected quality/resource policy.
5. Show a cloud credit quote before billable work is reserved. Respect a user's explicit local-only or cloud-allowed setting.
6. Never silently exceed the quoted maximum. If the provider changes price/usage materially, re-quote and obtain confirmation before continuing.

Local models are optional runtime adapters, not mandatory dependencies of every app. Evaluate ExecuTorch and platform-native runtimes per model; keep model download, licensing, device compatibility and memory requirements explicit.

## Security and privacy

- Provider credentials stay server-side; never ship secret API keys in mobile/desktop bundles.
- Signed, short-lived asset URLs; tenant-scoped authorization; encryption in transit and at rest.
- Explicit consent for sending user media to cloud providers; expose provider/data-region and retention information.
- Validate MIME type from bytes, dimensions, duration, decompression limits and archive/container boundaries.
- Malware/content scanning where appropriate; reject prompt injection embedded in untrusted metadata and never treat media metadata as instructions.
- Redact prompts and asset URLs from ordinary telemetry. Separate operational logs from content.
- Deletion and retention policies must cover originals, derived assets, temporary provider files and job records.

## Integration rules

- Prism: AI image results import as editable raster layers/masks; preserve source, provenance and undo. Do not mutate the document while a remote job is running.
- Photo: AI outputs are non-destructive versions/derivatives associated with the source asset.
- Splice: generated or processed video/audio returns as media assets that the timeline can import; AI jobs do not own timeline state.
- Folio/Pitch/Quill: expose contextual image, transcription and generation tools without embedding provider SDKs into document packages.
- All studios share the same task client, job lifecycle, asset policy and credit account.

## Delivery gates

A capability is not complete until it has: provider-independent contract; at least one real adapter; local/cloud routing behavior; quote and billing behavior where billable; cancellation/retry/idempotency tests; real media fixtures; size/duration/format validation; privacy/deletion coverage; native editor import; and platform-specific verification. Documentation or mocked adapters alone do not constitute a shipped feature.

## Related RFCs

- [Media capability and adapter matrix](AI-CREATIVE-MEDIA.md)
- [Credit wallet and ledger](AI-CREATIVE-CREDITS.md)
- [Prism and studio integration](AI-PRISM-INTEGRATION.md)
