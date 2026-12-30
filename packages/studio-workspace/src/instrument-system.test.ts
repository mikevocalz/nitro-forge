import assert from 'node:assert/strict';
import test from 'node:test';
import {
  forgeInstrumentBlueprints,
  instrumentsForStudio,
  type ForgeStudio,
} from './instrument-system.ts';

const studios: ForgeStudio[] = ['prism', 'cadence', 'splice', 'quill', 'tally', 'pitch', 'folio', 'photo', 'motion', 'design', 'draft', 'board'];

test('every instrument has a unique identity and accountable release status', () => {
  assert.equal(new Set(forgeInstrumentBlueprints.map(x => x.id)).size, forgeInstrumentBlueprints.length);
  for (const instrument of forgeInstrumentBlueprints) {
    assert.ok(instrument.id.startsWith('forge.'));
    assert.ok(instrument.label.length > 3);
    assert.ok(instrument.intent.length > 20);
    assert.equal(instrument.releaseVerified, false, 'unverified native work cannot be marked release-ready');
    assert.ok(instrument.input.includes('accessibility'), `${instrument.id} lacks an accessible interaction contract`);
    assert.ok(instrument.studios === 'all' || instrument.studios.every(studio => studios.includes(studio)));
  }
  for (const studio of studios) {
    assert.ok(instrumentsForStudio(studio).length >= 3, `${studio} needs a specialist toolset`);
    assert.ok(instrumentsForStudio(studio).some(x => x.id === 'forge.precision-scrubber'));
    assert.ok(instrumentsForStudio(studio).some(x => x.id === 'forge.export-chamber'));
  }
});
