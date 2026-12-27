/**
 * Companion-phone -> headset capture transfer.
 *
 * When the capture source is `companion_phone`, the phone seals its
 * observations and must not process until the headset acknowledges receipt —
 * the native CaptureSession enforces this via the `handoff` stage and
 * `transferAcknowledged()`. This module is the transport half: it packages
 * the captured sample files plus a manifest and uploads them to a
 * host-supplied endpoint, then interprets the HTTP response as the transfer
 * acknowledgement.
 *
 * It deliberately does NOT implement or imitate any proprietary sync
 * protocol — the endpoint, auth and payload format are ours to define.
 * The headset side (receiver + processing) is a separate host concern.
 */

export interface CaptureSampleRef {
  /** Opaque step id the sample was captured for. */
  stepId: string;
  /** Filesystem path of the captured photo (no file:// prefix). */
  filePath: string;
}

export interface TransferManifest {
  version: 1;
  /** Epoch the sealed bundle belongs to (from CaptureSession.generate()). */
  epoch: number;
  /** Capture source, always 'companion_phone' for this path. */
  source: 'companion_phone';
  /** Step ids covered by the bundle, in capture order. */
  steps: string[];
  /** Per-sample entries parallel to `steps`. */
  samples: { stepId: string; fileName: string }[];
  /** Appearance edits applied at review time, if any. */
  appearance?: {
    warmth: number;
    brightness: number;
    touchUp: boolean;
    backgroundFill: string;
  };
  createdAt: string;
}

export interface TransferResult {
  ok: boolean;
  /** HTTP status when a response was received. */
  status?: number;
  /** Host-provided acknowledgement token, if any. */
  acknowledgement?: string;
  error?: string;
}

/**
 * Build the transfer manifest. Pure — unit-testable.
 * `fileName` is the basename the receiver will store the sample under.
 */
export function buildTransferManifest(
  epoch: number,
  samples: readonly CaptureSampleRef[],
  appearance?: TransferManifest['appearance'],
  now: Date = new Date(),
): TransferManifest {
  return {
    version: 1,
    epoch,
    source: 'companion_phone',
    steps: samples.map((s) => s.stepId),
    samples: samples.map((s) => ({
      stepId: s.stepId,
      fileName: s.filePath.split('/').pop() ?? s.stepId,
    })),
    ...(appearance ? { appearance } : {}),
    createdAt: now.toISOString(),
  };
}

/**
 * Upload the sealed capture bundle to `endpoint` (an https URL owned by the
 * headset/companion host). Returns the acknowledgement token on HTTP 2xx.
 *
 * Uses multipart/form-data: one `manifest` JSON field plus one file part per
 * sample named `sample_<stepId>`. No proprietary protocol is implied.
 */
export async function uploadCaptureBundle(
  endpoint: string,
  manifest: TransferManifest,
  samples: readonly CaptureSampleRef[],
  token?: string,
  signal?: AbortSignal,
): Promise<TransferResult> {
  const form = new FormData();
  form.append('manifest', JSON.stringify(manifest));
  for (const sample of samples) {
    // React Native FormData file part: { uri, name, type }.
    form.append(`sample_${sample.stepId}`, {
      uri: fileUri(sample.filePath),
      name: manifest.samples.find((m) => m.stepId === sample.stepId)?.fileName
        ?? `${sample.stepId}.jpg`,
      type: 'image/jpeg',
    } as unknown as Blob);
  }
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      body: form, redirect: 'error',
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: `HTTP ${response.status}` };
    }
    const acknowledgement = verifiedReceipt(await response.json(), manifest.epoch);
    return { ok: true, status: response.status, acknowledgement };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

export function verifiedReceipt(body: unknown, epoch: number): string {
  const receipt = body as { acknowledgement?: unknown; epoch?: unknown } | null;
  if (receipt?.epoch !== epoch || typeof receipt.acknowledgement !== 'string'
      || !/^[a-f0-9]{32}$/.test(receipt.acknowledgement)) {
    throw new Error('Receiver did not confirm this capture.');
  }
  return receipt.acknowledgement;
}

export function fileUri(path: string) {
  if (path.startsWith('file:///')) return path;
  if (path.startsWith('/')) return 'file://' + path;
  throw new Error('Expected an absolute photo file path.');
}

export function receiverOrigin(raw?: string) {
  if (!raw || !/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]+)?\/?$/.test(raw)) return null;
  try { return new URL(raw).origin; } catch { return null; }
}

export type Appearance = NonNullable<TransferManifest['appearance']>;

export async function personaRequest(
  base: string, token: string, signal: AbortSignal, action: 'status' | 'save' | 'discard',
  appearance?: Appearance,
) {
  const response = await fetch(action === 'save' ? base + '/save' : base, {
    signal, redirect: 'error',
    method: action === 'discard' ? 'DELETE' : action === 'save' ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    ...(action === 'save' ? { body: JSON.stringify(appearance) } : {}),
  });
  if (action === 'discard' && (response.ok || response.status === 404)) return 'deleted';
  if (!response.ok) throw new Error('Receiver returned HTTP ' + response.status);
  const { state } = await response.json();
  if (action === 'save' && state !== 'saved') throw new Error('Save was not confirmed.');
  if (!['processing', 'review', 'failed', 'saved'].includes(state)) throw new Error('Invalid response.');
  return state as string;
}
