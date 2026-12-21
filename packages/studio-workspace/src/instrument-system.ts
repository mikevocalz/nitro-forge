/** Forge 2046 instrument contracts.
 * UI components live in the studio-workspace native/web adapters; the Rust
 * document session remains authoritative for every committed edit.
 * Precision scrubbing math comes from NYC-Tron UI
 * (`@nyc-tron/ui/components/shell/precision`).
 * No library images or proprietary editor code are embedded in this package.
 */

export type ForgeStudio = 'prism' | 'cadence' | 'splice' | 'quill' | 'tally' | 'pitch' | 'folio' | 'photo' | 'motion' | 'design' | 'draft' | 'board';
export type InputModality = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'accessibility' | 'controller' | 'gaze';
export type InstrumentFamily = 'spatial' | 'color' | 'temporal' | 'audio' | 'ink' | 'type' | 'data' | 'layers' | 'export';
export type EditBoundary = 'engine-transaction' | 'read-only-signal' | 'workspace-local';

export type InstrumentBlueprint = Readonly<{
  id: string;
  label: string;
  family: InstrumentFamily;
  studios: readonly ForgeStudio[] | 'all';
  input: readonly InputModality[];
  boundary: EditBoundary;
  intent: string;
  /**
   * Must be true only after real native/web source, connected engine data,
   * accessibility and physical-device evidence have been reviewed.
   */
  releaseVerified: boolean;
}>;

/** A design catalog and type contract, NOT a false claim that these views ship. */
export const forgeInstrumentBlueprints: readonly InstrumentBlueprint[] = [
  { id: 'forge.precision-scrubber', label: 'Precision Scrubber', family: 'spatial', studios: 'all', input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility', 'controller'], boundary: 'engine-transaction', intent: 'Fine, normal and coarse unit-aware value edits with detents and one commit', releaseVerified: false },
  { id: 'forge.command-orbit', label: 'Command Orbit', family: 'spatial', studios: 'all', input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility', 'controller', 'gaze'], boundary: 'workspace-local', intent: 'Contextual commands with fully visible and accessible alternatives', releaseVerified: false },
  { id: 'forge.layer-constellation', label: 'Layer Constellation', family: 'layers', studios: ['prism', 'splice', 'pitch', 'board'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Nested object tree, selection, reordering and reversible drop preview', releaseVerified: false },
  { id: 'forge.revision-atlas', label: 'Revision Atlas', family: 'layers', studios: 'all', input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Engine-backed revisions and safe comparisons only when capability exists', releaseVerified: false },
  { id: 'forge.chroma-space', label: 'Chroma Space', family: 'color', studios: ['prism', 'splice', 'pitch', 'board'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Color/profile-aware multi-plane picking, gradients and alpha', releaseVerified: false },
  { id: 'forge.color-wheels', label: 'Color Wheels', family: 'color', studios: ['prism', 'splice'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Tonal-band wheel and channel precision with real pipeline values', releaseVerified: false },
  { id: 'forge.curve-lab', label: 'Curve Lab', family: 'color', studios: ['prism', 'splice', 'pitch'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Tangent-aware curves, channel keys and exact sampled data', releaseVerified: false },
  { id: 'forge.scope-array', label: 'Scope Array', family: 'color', studios: ['prism', 'splice'], input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'read-only-signal', intent: 'True histograms, vectorscopes and parade signals from source frames', releaseVerified: false },
  { id: 'forge.ink-deck', label: 'Infinite Ink Deck', family: 'ink', studios: ['prism', 'board', 'folio', 'quill'], input: ['touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Pressure, tilt, texture and responsive brush dynamics when hardware supports them', releaseVerified: false },
  { id: 'forge.temporal-canvas', label: 'Temporal Canvas', family: 'temporal', studios: ['splice', 'cadence', 'pitch'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Zoomable frame/beat timeline, multi-track selection and exact transport', releaseVerified: false },
  { id: 'forge.motion-curve', label: 'Motion Curve', family: 'temporal', studios: ['splice', 'pitch', 'cadence'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Bezier keyframe and automation editing with stable engine timebase', releaseVerified: false },
  { id: 'forge.spectral-wave', label: 'Spectral Wave', family: 'audio', studios: ['splice', 'cadence'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'read-only-signal', intent: 'Waveform/RMS/spectrum with real playback and sample metadata', releaseVerified: false },
  { id: 'forge.harmonic-mixer', label: 'Harmonic Mixer', family: 'audio', studios: ['cadence', 'splice'], input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Faders, buses, sends, metering and automation from active sessions', releaseVerified: false },
  { id: 'forge.piano-roll', label: 'Piano Roll', family: 'audio', studios: ['cadence'], input: ['pointer', 'touch', 'pen', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Beat-quantized note lanes and velocity articulation', releaseVerified: false },
  { id: 'forge.type-laboratory', label: 'Type Laboratory', family: 'type', studios: ['quill', 'pitch', 'folio'], input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Variable font axes, paragraph rhythm and exact text structure', releaseVerified: false },
  { id: 'forge.formula-lens', label: 'Formula Lens', family: 'data', studios: ['tally'], input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Workbook dependencies and provenance with precise range edits', releaseVerified: false },
  { id: 'forge.export-chamber', label: 'Export Chamber', family: 'export', studios: 'all', input: ['pointer', 'touch', 'keyboard', 'accessibility'], boundary: 'engine-transaction', intent: 'Real format-specific preflight, restrictions, metadata and validation', releaseVerified: false },
  { id: 'forge.spatial-portal', label: 'Spatial Portal', family: 'spatial', studios: ['board', 'prism', 'pitch'], input: ['controller', 'gaze', 'pointer', 'accessibility'], boundary: 'workspace-local', intent: 'Occlusion-aware scene surface and spatial focus semantics', releaseVerified: false },
] as const;

export function instrumentsForStudio(studio: ForgeStudio): readonly InstrumentBlueprint[] {
  return forgeInstrumentBlueprints.filter(instrument =>
    instrument.studios === 'all' || instrument.studios.includes(studio));
}
