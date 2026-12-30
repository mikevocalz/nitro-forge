import assert from 'node:assert/strict';

export async function verifyTempo(tempo) {
  const original = await tempo.inputValue();
  await tempo.fill('147');
  await tempo.press('Escape');
  assert.equal(await tempo.inputValue(), original);
  await tempo.fill('+132');
  await tempo.press('Enter');
  assert.equal(await tempo.inputValue(), '132');
}
