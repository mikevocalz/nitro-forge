import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { annotation, commandSteps, flowFailureReport, hierarchySummary, junitFailures, logHighlights } from './failure-report.mjs';

const node = (attributes, children = [], extra = {}) => ({ attributes, children, ...extra });
const tree = node({}, [
  node({ text: 'Forge clean consumer', bounds: '[0,60][390,90]' }),
  node({ 'resource-id': 'f6-selected', text: 'Studio: prism · Document: open', bounds: '[20,200][370,220]' }),
  node({ 'resource-id': 'f6-save', accessibilityText: 'Save to disk', bounds: '[20,300][370,344]' }, [], { enabled: false }),
  node({ 'resource-id': 'f6-result', text: 'prism / Save to disk: FAILED — Saved NFD1 bytes did not read back unchanged' }),
]);

test('JUnit failures are read as plain text from attribute and body', () => {
  const xml = '<testsuites><testsuite><testcase name="x" status="ERROR"><failure message="Element not found: Id matching regex: f6-result &amp; text &quot;PASS&quot;"/></testcase>'
    + '<testcase><error>Body &lt;detail&gt;</error></testcase></testsuite></testsuites>';
  assert.deepEqual(junitFailures(xml), ['Element not found: Id matching regex: f6-result & text "PASS"', 'Body <detail>']);
  assert.deepEqual(junitFailures('<testsuites><testsuite><testcase status="SUCCESS"/></testsuite></testsuites>'), []);
});

test('commands.json entries keep status, evaluated command, error and artifacts', () => {
  const steps = commandSteps([
    { command: { launchAppCommand: {} }, metadata: { status: 'COMPLETED', duration: 900 } },
    { command: { assertConditionCommand: {} }, metadata: { status: 'FAILED', duration: 7000,
      evaluatedCommand: { assertConditionCommand: { condition: { visible: { idRegex: 'f6-result' } } } },
      error: { message: 'Assertion is false: id: f6-result is visible', debugMessage: 'hierarchy had 12 nodes' },
      artifacts: [{ type: 'HIERARCHY', path: 'screen-hierarchy/step-002.json' }] } },
  ]);
  assert.equal(steps.length, 2);
  assert.equal(steps[1].status, 'FAILED');
  assert.deepEqual(steps[1].command, { assertConditionCommand: { condition: { visible: { idRegex: 'f6-result' } } } });
  assert.equal(steps[1].error, 'Assertion is false: id: f6-result is visible | hierarchy had 12 nodes');
  assert.equal(steps[1].artifacts[0].path, 'screen-hierarchy/step-002.json');
  assert.deepEqual(commandSteps(undefined), []);
});

test('hierarchy summary lists labelled nodes in screen order with non-default flags', () => {
  const lines = hierarchySummary(tree);
  assert.equal(lines[0], 'text="Forge clean consumer" bounds=[0,60][390,90]');
  assert.ok(lines.includes('id="f6-save" label="Save to disk" bounds=[20,300][370,344] enabled=false'));
  assert.ok(lines.some(line => line.includes('FAILED — Saved NFD1 bytes')));
  assert.deepEqual(hierarchySummary({ nope: true }), []);
  assert.equal(hierarchySummary(tree, 1).at(-1), '… 3 more labelled nodes');
});

test('log highlights prefer error lines and fall back to the tail', () => {
  assert.deepEqual(logHighlights('a\nINFO ok\nERROR Element not found\nb'), ['ERROR Element not found']);
  assert.deepEqual(logHighlights('a\nb\nc', 2), ['b', 'c']);
});

test('flow failure report names the failing Maestro step, its error and the screen at failure', () => {
  const root = mkdtempSync(resolve(tmpdir(), 'forge-failure-report-'));
  try {
    writeFileSync(resolve(root, 'report.xml'), '<testsuites><testsuite><testcase status="ERROR"><failure message="Assertion is false"/></testcase></testsuite></testsuites>');
    const bundle = resolve(root, 'artifacts/2026-12-22_040000');
    mkdirSync(resolve(bundle, 'screen-hierarchy'), { recursive: true });
    mkdirSync(resolve(bundle, 'logs'));
    writeFileSync(resolve(bundle, 'screen-hierarchy/step-005.json'), JSON.stringify(tree));
    writeFileSync(resolve(bundle, 'logs/maestro.log'), 'INFO start\nERROR Assertion is false: f6-result\n');
    writeFileSync(resolve(bundle, 'commands.json'), JSON.stringify([1, 2, 3, 4].map(index => ({ command: { step: index }, metadata: { status: 'COMPLETED' } })).concat([
      { command: { assertConditionCommand: {} }, metadata: { status: 'FAILED', duration: 5000,
        evaluatedCommand: { assertConditionCommand: { condition: { visible: { idRegex: 'f6-result' } } } },
        error: { message: 'Assertion is false: id: f6-result is visible' },
        artifacts: [{ type: 'HIERARCHY', path: 'screen-hierarchy/step-005.json' }, { type: 'SCREENSHOT', path: '../escape.json' }] } },
    ])));
    const lines = flowFailureReport(root);
    assert.ok(lines.includes('JUnit report.xml: Assertion is false'));
    assert.ok(lines.includes('Commands artifacts/2026-12-22_040000/commands.json: 5 recorded, 4 completed, 1 failed'));
    assert.ok(lines.some(line => line.startsWith('FAILED step #5 after 5000 ms: {"assertConditionCommand"') && line.includes('f6-result')));
    assert.ok(lines.includes('  error: Assertion is false: id: f6-result is visible'));
    assert.ok(lines.includes('  before #4 [COMPLETED]: {"step":4}'));
    assert.ok(lines.includes('  hierarchy at failure:'));
    assert.ok(lines.some(line => line.includes('id="f6-result"') && line.includes('FAILED — Saved NFD1')));
    assert.ok(lines.includes('  ERROR Assertion is false: f6-result'));
    const empty = mkdtempSync(resolve(tmpdir(), 'forge-failure-report-empty-'));
    try { assert.deepEqual(flowFailureReport(empty), ['JUnit report: not written', 'Commands JSON: not written']); }
    finally { rmSync(empty, { recursive: true, force: true }); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('annotations escape workflow-command delimiters', () => {
  assert.equal(annotation('ios pass-1: failed, step', 'line 1\n100% done'), '::error title=ios pass-1%3A failed%2C step::line 1%0A100%25 done');
});
