import { expect, it } from 'vitest';
import { WordCraftSession, type WordCraftWrite } from '../embedding/wordcraft-session';

function fixture(write: (file: WordCraftWrite) => Promise<void> = async () => {}) {
  const sent: Record<string, unknown>[] = [];
  const errors: string[] = [];
  const session = new WordCraftSession(message => { sent.push(message); }, () => ({
    onWriteFile: write, onError: error => errors.push(error.message),
  }));
  const receive = (event: Record<string, unknown>) => session.receive(JSON.stringify(event));
  const file = (id: string) => receive({ type: 'file', id, name: id + '.docx', saveAs: false, base64: 'AQI=' });
  receive({ type: 'ready', appVersion: '0.20.2' });
  return { session, sent, errors, receive, file };
}

it('opens original bytes and distinguishes dispatch from a persisted save', async () => {
  const { session, sent, receive } = fixture();
  const open = session.open({ name: 'Notes.docx', bytes: Uint8Array.of(1, 2) });
  expect(sent[0]).toMatchObject({ type: 'open', base64: 'AQI=' });
  receive({ type: 'opened', id: sent[0]!.id });
  await open;
  const save = session.requestSave();
  receive({ type: 'dispatched', id: sent[1]!.id });
  await save;
  receive({ type: 'dirty', dirty: true });
  await expect(session.open({ name: 'Other.docx', bytes: new Uint8Array() })).rejects.toThrow('Save');
});

it('retains failed files, retries in order and acknowledges only durable writes', async () => {
  const writes: string[] = [];
  let fail = true;
  const { session, sent, errors, file, receive } = fixture(async output => {
    if (fail) throw new Error('Disk is full');
    expect(output.bytes).toEqual(Uint8Array.of(1, 2));
    writes.push(output.name);
  });
  file('one'); file('two');
  await Promise.resolve();
  expect(errors).toEqual(['Disk is full']);
  expect(sent).toEqual([]);
  expect(session.isDirty()).toBe(true);
  fail = false;
  session.retrySave();
  await Promise.resolve();
  expect(writes).toEqual(['one.docx']);
  expect(sent).toEqual([{ type: 'ack', id: 'one' }]);
  receive({ type: 'acknowledged', id: 'one' });
  await Promise.resolve();
  expect(writes).toEqual(['one.docx', 'two.docx']);
  receive({ type: 'acknowledged', id: 'two' });
  expect(session.isDirty()).toBe(false);
});

it('rejects a pending command on teardown and refuses path-bearing file names', async () => {
  const { session, sent, errors, receive } = fixture();
  receive({ type: 'file', id: 'x', name: '../x.docx', saveAs: true, base64: 'AQI=' });
  expect(errors).toHaveLength(1);
  expect(sent).toEqual([]);
  const pending = session.requestSave();
  session.close();
  await expect(pending).rejects.toThrow('closed');
});
