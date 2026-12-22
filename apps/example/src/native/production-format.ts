export type ProductionId = 'cadence' | 'splice' | 'folio';

// Provider URIs can hide both the filename and its extension.
export function productionFormat(studio: ProductionId | 'motion', bytes: Uint8Array) {
  const prefix = String.fromCharCode(...bytes.subarray(0, 5));
  if (prefix.startsWith('NFD1')) return 'nfd';
  if (studio === 'folio' && prefix === '%PDF-') return 'pdf';
  throw new Error(studio === 'folio' ? 'Choose a PDF or a Forge project.' : 'Choose a Forge project (.nfd).');
}
