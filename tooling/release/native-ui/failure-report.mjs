import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { hierarchyNodes } from './ui-evidence.mjs';

// Read-only failure diagnostics for the CI log. Nothing here changes what a
// flow runs or what counts as a pass; it only explains a failure that already
// happened, from files the pinned Maestro CLI wrote:
// - JUnit report (--format junit --output report.xml): <failure> message.
// - Test output bundle (--test-output-dir): commands.json, whose entries carry
//   metadata.status, metadata.error.{message,debugMessage} and per-step
//   artifacts such as screen-hierarchy captures; logs/maestro.log.
// - Debug output (--debug-output): maestro.log and older commands-*.json.

const MAX_COMMAND = 700;
const MAX_NODES = 80;

function walk(root) {
  const found = [];
  if (!existsSync(root)) return found;
  const pending = [root];
  while (pending.length && found.length < 5000) {
    const dir = pending.pop();
    let names;
    try { names = readdirSync(dir).sort(); } catch { continue; }
    for (const name of names) {
      const path = resolve(dir, name);
      let stat;
      try { stat = lstatSync(path); } catch { continue; }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) pending.push(path);
      else if (stat.isFile()) found.push(relative(root, path).split(sep).join('/'));
    }
  }
  return found.sort();
}

function read(path) {
  try { return readFileSync(path, 'utf8'); } catch { return ''; }
}

function clip(text, limit) {
  const value = String(text ?? '');
  return value.length > limit ? value.slice(0, limit) + `… [${value.length - limit} more chars]` : value;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function unescapeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()];
    return String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10));
  });
}

/** Every <failure>/<error> of a JUnit report, as plain text. */
export function junitFailures(xml) {
  const failures = [];
  for (const match of String(xml ?? '').matchAll(/<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
    const message = /\bmessage=(["'])([\s\S]*?)\1/.exec(match[2])?.[2];
    const body = match[3]?.replace(/^<!\[CDATA\[|\]\]>$/g, '');
    const text = [message, body].filter(Boolean).map(value => unescapeXml(value).trim()).filter(Boolean);
    failures.push([...new Set(text)].join('\n') || match[1]);
  }
  return failures;
}

/** Maestro commands.json entries, normalized across CLI bundle layouts. */
export function commandSteps(value) {
  const list = Array.isArray(value) ? value : Array.isArray(value?.commands) ? value.commands : [];
  return list.map((entry, index) => {
    const metadata = entry?.metadata ?? entry ?? {};
    const command = metadata.evaluatedCommand ?? entry?.command ?? metadata.command ?? null;
    const error = metadata.error;
    const message = error && typeof error === 'object'
      ? [error.message, error.debugMessage].filter(Boolean).join(' | ') || JSON.stringify(error)
      : error ?? null;
    return { index, status: String(metadata.status ?? 'UNKNOWN'), duration: metadata.duration ?? null,
      command, error: message, artifacts: Array.isArray(metadata.artifacts) ? metadata.artifacts : [] };
  });
}

/** One line per labelled accessibility node: what the device actually showed. */
export function hierarchySummary(tree, limit = MAX_NODES) {
  try { hierarchyNodes(tree); } catch { return []; }
  // Document (pre-order) order: roughly top-of-screen first.
  const nodes = [], pending = [tree];
  while (pending.length) {
    const node = pending.pop();
    nodes.push(node);
    for (let index = node.children.length - 1; index >= 0; index--) pending.push(node.children[index]);
  }
  const lines = [], seen = new Set();
  for (const node of nodes) {
    const attributes = node.attributes;
    const id = attributes['resource-id'], text = attributes.text, label = attributes.accessibilityText;
    if (!id && !text && !label) continue;
    const parts = [];
    if (id) parts.push(`id=${JSON.stringify(id)}`);
    if (text) parts.push(`text=${JSON.stringify(clip(text, 160))}`);
    if (label && label !== text) parts.push(`label=${JSON.stringify(clip(label, 160))}`);
    if (attributes.bounds) parts.push(`bounds=${attributes.bounds}`);
    for (const flag of ['enabled', 'selected', 'focused']) {
      const value = node[flag] ?? attributes[flag];
      if (value !== undefined && String(value) !== (flag === 'enabled' ? 'true' : 'false')) parts.push(`${flag}=${value}`);
    }
    const line = parts.join(' ');
    if (seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines.slice(0, limit).concat(lines.length > limit ? [`… ${lines.length - limit} more labelled nodes`] : []);
}

/** The lines of a Maestro log most likely to name the failure. */
export function logHighlights(text, limit = 40) {
  const lines = String(text ?? '').split(/\r?\n/).filter(Boolean);
  const flagged = lines.filter(line => /\b(ERROR|SEVERE|FAILED|Exception|crash(?:ed)?|not found|timed? ?out|assert|No visible element|Element not)\b/i.test(line));
  return (flagged.length ? flagged : lines).slice(-limit).map(line => clip(line, 600));
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}

/** Human-readable account of a failed `maestro test` run in `directory`. */
export function flowFailureReport(directory) {
  const out = [], all = walk(directory);
  const reports = all.filter(file => file.endsWith('report.xml'));
  for (const file of reports) {
    for (const failure of junitFailures(read(resolve(directory, file)))) out.push(`JUnit ${file}: ${clip(failure, 2000)}`);
  }
  if (!reports.length) out.push('JUnit report: not written');

  const commandFiles = all.filter(file => /(^|\/)commands[^/]*\.json$/.test(file));
  let failedStep = false;
  for (const file of commandFiles) {
    const steps = commandSteps(parseJson(read(resolve(directory, file))));
    if (!steps.length) continue;
    const bad = steps.filter(step => /FAIL|ERROR/i.test(step.status));
    const completed = steps.filter(step => /COMPLETED|WARNED/i.test(step.status)).length;
    out.push(`Commands ${file}: ${steps.length} recorded, ${completed} completed, ${bad.length} failed`);
    for (const step of bad) {
      failedStep = true;
      out.push(`FAILED step #${step.index + 1}${step.duration == null ? '' : ` after ${step.duration} ms`}: ${clip(JSON.stringify(step.command), MAX_COMMAND)}`);
      if (step.error) out.push(`  error: ${clip(step.error, 2000)}`);
      // The steps just before the failure show where in the flow it happened.
      for (const previous of steps.slice(Math.max(0, step.index - 4), step.index)) {
        out.push(`  before #${previous.index + 1} [${previous.status}]: ${clip(JSON.stringify(previous.command), 300)}`);
      }
      for (const artifact of step.artifacts) {
        const path = typeof artifact?.path === 'string' ? artifact.path : '';
        out.push(`  artifact ${artifact?.type ?? '?'}: ${path}`);
        const base = resolve(directory, file, '..');
        if (/hierarch/i.test(`${artifact?.type} ${path}`) && path.endsWith('.json') && !path.includes('..')) {
          const summary = hierarchySummary(parseJson(read(resolve(base, path))));
          if (summary.length) out.push('  hierarchy at failure:', ...summary.map(line => `    ${line}`));
        }
      }
    }
  }
  if (!commandFiles.length) out.push('Commands JSON: not written');
  else if (!failedStep) out.push('Commands JSON: no step recorded as FAILED');

  for (const file of all.filter(file => /crash/i.test(file) && !file.endsWith('.png'))) {
    out.push(`Crash report ${file}:`, ...read(resolve(directory, file)).split(/\r?\n/).slice(0, 60).map(line => `  ${clip(line, 300)}`));
  }
  for (const file of all.filter(file => file.endsWith('maestro.log'))) {
    out.push(`Maestro log ${file} (highlights):`, ...logHighlights(read(resolve(directory, file))).map(line => `  ${line}`));
  }
  const images = all.filter(file => file.endsWith('.png'));
  if (images.length) out.push(`Screenshots retained in the runtime artifact: ${images.slice(-6).join(', ')}`);
  return out;
}

/** Escape a GitHub Actions workflow command value (one annotation line). */
export function annotation(title, message) {
  const escape = value => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return `::error title=${escape(title).replace(/:/g, '%3A').replace(/,/g, '%2C')}::${escape(message)}`;
}
