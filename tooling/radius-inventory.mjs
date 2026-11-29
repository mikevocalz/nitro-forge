// View-by-view radius inventory per studio and lab (gate F8, design/DIRECTION.md
// "Corner radius is a hard rule"): every rounded view in a studio's view tree,
// whether it is an outer or an inner view, the radius it uses, and whether that
// is `rounded-md` for outer views and `rounded-sm` for inner views.
//
//   node tooling/radius-inventory.mjs                 prints a summary per studio and lab
//   node tooling/radius-inventory.mjs --json          prints every row as JSON
//   node tooling/radius-inventory.mjs --markdown      prints the inventory document
//     [--date YYYY-MM-DD] [--notes FILE]              FILE (hand-written review notes) goes before Summary
//   node tooling/radius-inventory.mjs --check         exits 1 on any mismatch
//   node tooling/radius-inventory.mjs --root DIR      reads another tree (used by the tests)
//
// tooling/check-radius.mjs checks values (only the two tokens, listed
// exemptions). This script checks roles: that the right one of the two tokens
// sits on each view. It reads source lexically; nothing is rendered.
//
// 1. View trees. SURFACES names each studio's and lab's entry components. From
//    each entry the script follows the identifiers a declaration uses: to other
//    top-level declarations in the same file and, through imports and
//    re-exports, to declarations in other files (relative paths and
//    `@nitro-forge/*` packages, every .native/.ios/.android/.web variant).
//    A file is not taken whole; only the declarations reached count. The
//    shared shell (ForgeWorkspace and the two hosts' studio screens) is walked
//    once and stops at every studio entry, so a view the shell renders is
//    listed once, under the shell. Inside the shell, a view under a studio
//    guard (`if (studioId === 'pitch')`, `studio === 'cadence' && ...`) belongs
//    to the guarded studios only. That is how Pitch and Folio, which have no
//    surface of their own, get their document views from ForgeDocumentStage.
// 2. Views. A row is one JSX element that sets a radius (className
//    `rounded-*`, a `style` radius, `cornerRadius`), or one style entry or
//    class constant that sets one, linked to the first element that uses it.
// 3. Role, by DIRECTION.md's rule, first rule that applies:
//      exempt     a `radius-exempt:` marker excuses the value (DIRECTION.md's list)
//      hairline   the value is only `forgeHairlineRadius.*` (and 0): a named sub-4 px token
//      square     the value is only 0
//      pass-through  an adapter that forwards the caller's token (`cornerRadius === md ? md : sm`)
//      inner      nested: an enclosing JSX element in the same component is rounded
//                 ("a view inside a rounded-md view is rounded-sm or square")
//      inner      control: a button, input, switch, tab, slider and the like, or
//                 `accessibilityRole`/`role` of one ("Controls are views too")
//      outer/inner  named: the view's own name (attribute prefix, style key,
//                 variable, tag, testID, accessibility label) ends in one of
//                 DIRECTION.md's outer words (panel, card, sheet, popover, menu,
//                 dialog, toast, switcher, frame, page, paper, artboard) or inner
//                 words (section, group, row, list, well, thumbnail, cell, inset)
//                 or a control word
//      outer/inner  component name, for a component's root view
//      outer      card construction: a bordered, raised surface at a component's root
//      inner      fallback. DIRECTION.md gives no further rule, so the script
//                 uses nesting depth relative to the studio's roots: every view
//                 not decided above is rendered inside a studio panel, toolbar,
//                 popover or the document stage, so it is an inner view.
//    The first five, and a name on the view itself, are firm. The component
//    name, card construction and the fallback are inferred; a mismatch decided
//    by one of them is listed as an open question, not fixed.
// 4. Match: outer views use `md`, inner views `sm`; hairline and square parts
//    of a conditional value pass. Anything else is a mismatch.
//
// --check fails on any mismatch in a studio, lab or the shell. Exemptions are
// only DIRECTION.md's, through check-radius's marker.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { EXEMPTION_KINDS, JS_RADIUS_KEY, SCANNED_ROOTS, readValue, splitComments } from "./check-radius.mjs";
import { parseModule } from "./derive-v1-component-scope.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const toPosix = path => path.split(sep).join("/");

/** Every studio and lab, with the components that root its view tree. `[file, declaration]`. */
export const SURFACES = Object.freeze([
  { id: "shell", title: "Shared studio shell", kind: "shell",
    note: "ForgeWorkspace and the studio screens of the two hosts (apps/studio-preview, apps/example). Rendered around every studio; listed once.",
    entries: [
      ["packages/studio-workspace/src/index.tsx", "ForgeWorkspace"],
      ["apps/studio-preview/src/main.tsx", "StudioEditor"],
      ["apps/example/app/editor/[product].tsx", "StudioEditor"],
    ] },
  { id: "prism", title: "Prism (image)", kind: "studio", entries: [
    ["packages/studio-workspace/src/prism-editor.tsx", "PrismEditor"],
    ["apps/studio-preview/src/engine-studio-surfaces.tsx", "PrismSurface"],
    ["apps/example/src/persona/persona-placement-host.tsx", "PersonaDock"],
    ["apps/example/app/personas.tsx", "default"],
    ["apps/example/app/persona-composer.tsx", "default"],
  ] },
  { id: "quill", title: "Quill (rich text)", kind: "studio", entries: [
    ["packages/studio-workspace/src/text-editor.tsx", "QuillTextEditor"],
  ] },
  { id: "tally", title: "Tally (sheets)", kind: "studio", entries: [
    ["apps/studio-preview/src/engine-studio-surfaces.tsx", "TallySurface"],
  ] },
  { id: "pitch", title: "Pitch (slides)", kind: "studio", entries: [] },
  { id: "folio", title: "Folio (PDF)", kind: "studio", entries: [] },
  { id: "splice", title: "Splice (video)", kind: "studio", entries: [
    ["apps/studio-preview/src/engine-studio-surfaces.tsx", "SpliceSurface"],
  ] },
  { id: "cadence", title: "Cadence (audio)", kind: "studio", entries: [
    ["apps/studio-preview/src/engine-studio-surfaces.tsx", "CadenceSurface"],
  ] },
  { id: "audio-lab", title: "Audio Lab", kind: "lab", entries: [["apps/forge-audio-lab/App.tsx", "default"]] },
  { id: "media-lab", title: "Media Lab", kind: "lab", entries: [["apps/forge-media-lab/App.tsx", "default"]] },
  { id: "cadence-qa", title: "Cadence QA harness", kind: "harness",
    note: "examples/native-cadence, the Cadence native QA app. Not one of the two labs; listed because the radius check scans it.",
    entries: [["examples/native-cadence/App.tsx", "default"]] },
]);

const SOURCE_EXTENSIONS = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".mts"];
const PLATFORM_INFIXES = ["", ".native", ".ios", ".android", ".web"];
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "coverage", ".expo", ".turbo", "ios", "android", "generated", "tests", "__tests__", "fixtures", "tooling", "rust", "target"]);
const SKIP_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$|\.d\.ts$/;

const OUTER_WORDS = new Set(["panel", "panels", "dock", "card", "cards", "sheet", "popover", "popup", "menu", "dialog", "modal", "toast", "switcher", "frame", "page", "paper", "artboard"]);
const INNER_WORDS = new Set(["section", "group", "row", "rows", "list", "item", "well", "thumbnail", "cell", "cells", "inset",
  // controls (DIRECTION.md: controls follow the inner rule)
  "sunken", "button", "btn", "toggle", "switch", "input", "field", "chip", "badge", "tab", "tabs", "segment", "slider", "thumb", "handle", "swatch", "tile", "option", "key", "pill", "stepper", "checkbox"]);
/** Suffixes that name the construction, not the role; skipped when reading a name's head noun. */
const GENERIC_WORDS = new Set(["body", "view", "views", "root", "container", "content", "contents", "wrap", "wrapper", "inner", "outer", "impl", "base", "host", "shell", "surface", "style", "styles", "class", "classes", "el", "node", "box"]);
const CONTROL_TAGS = /^(?:Button|IconButton|Pressable|TouchableOpacity|TouchableHighlight|TextInput|Switch|TabBar|SegmentedControl|Slider|Checkbox|Chip|Toggle|MenuItem|[\w.]*(?:Button|Input|Toggle|Chip|Switch|Slider|Stepper|Checkbox))$/;
const CONTROL_ROLES = /^(?:button|switch|checkbox|tab|slider|adjustable|radio|link|menuitem|combobox|spinbutton|togglebutton|imagebutton)$/;
const CLASS_HINT = /(?<![\w-])(?:border|bg-|p[xytrblse]?-\d|m[xytrblse]?-\d|flex|gap-|w-|h-|overflow|items-|justify-)/;
const ROUNDED_CLASS = /(?<![\w-])rounded(?:-([\w[\].\/-]+))?(?![\w-])/g;
const SIDE = /^(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee)-/;

// ---------------------------------------------------------------------------
// Lexical JSX scan.

/**
 * Scans comment-blanked source for JSX elements and string literals.
 * Elements: `{ tag, start, attrsStart, attrsEnd, parent, attrs: [{ name, start, valueStart, valueEnd, quoted }] }`.
 * A JSX element nested in an attribute value has the element as its parent.
 * A `<` that does not parse as JSX is read as an operator.
 */
export function scanSource(code, jsx) {
  const elements = [], strings = [];
  const n = code.length;
  let i = 0;
  const fail = () => { throw new SyntaxError("not jsx"); };
  const prevSig = pos => { let j = pos - 1; while (j >= 0 && /\s/.test(code[j])) j--; return j; };
  const keywordBefore = j => /(?:^|[^\w$.])(?:return|default|case|yield|await|in|of|else|do)$/.test(code.slice(Math.max(0, j - 8), j + 1));
  const canStartJsx = pos => {
    if (!jsx) return false;
    const next = code[pos + 1];
    if (!(next === ">" || /[A-Za-z]/.test(next ?? ""))) return false;
    const j = prevSig(pos);
    if (j < 0) return true;
    const c = code[j];
    if ("(,:?&|{}[;!".includes(c)) return true;
    if (c === "=") return code[j - 1] !== "=" && code[j - 1] !== "!";
    if (c === ">") return code[j - 1] === "=";
    return keywordBefore(j);
  };
  const regexAllowed = pos => {
    const j = prevSig(pos);
    if (j < 0) return true;
    return "(,=:[!&|?{};+-*%<>~^".includes(code[j]) || keywordBefore(j);
  };
  const readQuoted = (quote, record, allowNewline) => {
    const start = i;
    i++;
    while (i < n && code[i] !== quote) {
      if (code[i] === "\n" && !allowNewline) break;
      if (code[i] === "\\" && !allowNewline) i++;
      i++;
    }
    i++;
    if (record) strings.push([start + 1, Math.min(i - 1, n)]);
  };
  const readTemplate = owner => {
    i++;
    let from = i;
    while (i < n && code[i] !== "`") {
      if (code[i] === "\\") { i += 2; continue; }
      if (code[i] === "$" && code[i + 1] === "{") {
        strings.push([from, i]);
        i += 2;
        scanCode("}", owner);
        i++;
        from = i;
        continue;
      }
      i++;
    }
    strings.push([from, i]);
    i++;
  };
  const readRegex = () => {
    i++;
    let cls = false;
    while (i < n && code[i] !== "\n") {
      const c = code[i];
      if (c === "\\") { i += 2; continue; }
      if (cls) { if (c === "]") cls = false; }
      else if (c === "[") cls = true;
      else if (c === "/") break;
      i++;
    }
    i++;
    while (/[a-z]/.test(code[i] ?? "")) i++;
  };
  function scanCode(stop, owner) {
    let depth = 0;
    while (i < n) {
      const c = code[i];
      if (c === "'" || c === "\"") { readQuoted(c, true, false); continue; }
      if (c === "`") { readTemplate(owner); continue; }
      if (c === "/" && code[i + 1] !== "/" && code[i + 1] !== "*" && regexAllowed(i)) { readRegex(); continue; }
      if (c === "<" && canStartJsx(i)) {
        const save = i, count = elements.length, stringCount = strings.length;
        try { parseElement(owner); continue; } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          i = save + 1; elements.length = count; strings.length = stringCount; continue;
        }
      }
      if (c === "{" || c === "(" || c === "[") depth++;
      else if (c === "}" || c === ")" || c === "]") {
        if (depth === 0) { if (c === stop) return; if (stop) fail(); }
        else depth--;
      }
      i++;
    }
    if (stop) fail();
  }
  function parseElement(parent) {
    const start = i;
    i++;
    if (code[i] === ">") { i++; parseChildren(parent); return; }
    const tag = /^[\w$.:-]+/.exec(code.slice(i, i + 80))?.[0];
    if (!tag) fail();
    i += tag.length;
    const el = { tag, start, attrsStart: i, attrsEnd: i, end: i, parent, attrs: [] };
    elements.push(el);
    for (;;) {
      while (i < n && /\s/.test(code[i])) i++;
      const c = code[i];
      if (i >= n) fail();
      if (c === "/" && code[i + 1] === ">") { i += 2; el.attrsEnd = i; el.end = i; return; }
      if (c === ">") { i++; el.attrsEnd = i; parseChildren(el); el.end = i; return; }
      if (c === "{") {
        const attrStart = i;
        i++;
        scanCode("}", el);
        el.attrs.push({ name: "...", start: attrStart, valueStart: attrStart + 1, valueEnd: i, quoted: false });
        i++;
        continue;
      }
      const name = /^[\w$:.-]+/.exec(code.slice(i, i + 80))?.[0];
      if (!name) fail();
      const attrStart = i;
      i += name.length;
      while (i < n && /\s/.test(code[i])) i++;
      if (code[i] !== "=") { el.attrs.push({ name, start: attrStart, valueStart: i, valueEnd: i, quoted: false }); continue; }
      i++;
      while (i < n && /\s/.test(code[i])) i++;
      if (code[i] === "\"" || code[i] === "'") {
        const valueStart = i + 1;
        readQuoted(code[i], true, true);
        el.attrs.push({ name, start: attrStart, valueStart, valueEnd: i - 1, quoted: true });
      } else if (code[i] === "{") {
        i++;
        const valueStart = i;
        scanCode("}", el);
        el.attrs.push({ name, start: attrStart, valueStart, valueEnd: i, quoted: false });
        i++;
      } else if (code[i] === "<") {
        const valueStart = i;
        parseElement(el);
        el.attrs.push({ name, start: attrStart, valueStart, valueEnd: i, quoted: false });
      } else fail();
    }
  }
  function parseChildren(el) {
    while (i < n) {
      const c = code[i];
      if (c === "<" && code[i + 1] === "/") {
        const end = code.indexOf(">", i);
        if (end === -1) fail();
        i = end + 1;
        return;
      }
      if (c === "<" && (code[i + 1] === ">" || /[A-Za-z]/.test(code[i + 1] ?? ""))) { parseElement(el); continue; }
      if (c === "{") { i++; scanCode("}", el); i++; continue; }
      i++;
    }
    fail();
  }
  let parsed = true;
  try { scanCode(null, null); } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    parsed = false;
  }
  return { elements, strings, parsed };
}

// ---------------------------------------------------------------------------
// Files, declarations and the symbol walk.

function variants(base) {
  const hits = [];
  if (existsSync(base) && statSync(base).isFile()) hits.push(base);
  const stem = base.replace(/\.(?:[cm]?[jt]sx?)$/, "");
  for (const candidate of [stem, join(stem, "index")]) {
    for (const infix of PLATFORM_INFIXES) for (const ext of SOURCE_EXTENSIONS) {
      const path = candidate + infix + ext;
      if (existsSync(path) && statSync(path).isFile() && !hits.includes(path)) hits.push(path);
    }
    if (hits.length) break;
  }
  return hits;
}

function exportTargets(value) {
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  if ("@nitro-forge/source" in value) return exportTargets(value["@nitro-forge/source"]);
  const entries = Object.entries(value), runtime = entries.filter(([key]) => key !== "types");
  return (runtime.length ? runtime : entries).flatMap(([, target]) => exportTargets(target));
}

const DECL = /^(export\s+)?(default\s+)?(?:declare\s+)?(?:async\s+)?(?:(function\*?)\s*([\w$]*)|(const|let|var|class|enum)\s+([\w$]+)|(type|interface)\s+([\w$]+)|([\w$]+)\s*;?\s*$)?/;
const DELIMITER = /^(?:export|import|function|const|let|var|class|type|interface|enum|async|declare)\b/;

class Project {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.cache = new Map();
    this.packages = new Map();
    for (const top of ["packages", "apps"]) {
      const dir = join(rootDir, top);
      if (!existsSync(dir)) continue;
      for (const name of readdirSync(dir).sort()) {
        const manifest = join(dir, name, "package.json");
        if (!existsSync(manifest)) continue;
        try {
          const json = JSON.parse(readFileSync(manifest, "utf8"));
          if (json.name) this.packages.set(json.name, { dir: join(dir, name), json });
        } catch { /* not a package */ }
      }
    }
  }
  rel(abs) { return toPosix(relative(this.rootDir, abs)); }
  /** Parsed file, or null when it is not a readable source file. */
  file(rel) {
    if (this.cache.has(rel)) return this.cache.get(rel);
    const abs = join(this.rootDir, rel);
    let file = null;
    if (existsSync(abs) && statSync(abs).isFile() && SOURCE_EXTENSIONS.some(ext => rel.endsWith(ext))) {
      const text = readFileSync(abs, "utf8");
      const { code, comments } = splitComments(text, "js");
      const scan = scanSource(code, /\.[jt]sx$|\.js$/.test(rel));
      const lineStarts = [0];
      for (let k = 0; k < code.length; k++) if (code[k] === "\n") lineStarts.push(k + 1);
      file = { rel, text, code, comments, ...scan, lineStarts, module: parseModule(text) };
      file.blank = blankStrings(code, scan.strings);
      file.decls = declarations(file);
    }
    this.cache.set(rel, file);
    return file;
  }
  /** Files a module specifier names from `fromRel`, or [] for an external module. */
  resolve(fromRel, spec) {
    if (spec.startsWith(".")) return variants(join(this.rootDir, dirname(fromRel), spec)).map(abs => this.rel(abs));
    const match = /^(@nitro-forge\/[\w.-]+)(?:\/(.+))?$/.exec(spec);
    if (!match) return [];
    const pkg = this.packages.get(match[1]);
    if (!pkg) return [];
    const sub = match[2] ? `./${match[2]}` : ".";
    const exports = pkg.json.exports;
    let targets = [];
    if (exports && typeof exports === "object" && !Array.isArray(exports) && Object.keys(exports).some(key => key.startsWith("."))) {
      if (sub in exports) targets = exportTargets(exports[sub]);
      else {
        for (const [key, value] of Object.entries(exports)) {
          if (!key.includes("*")) continue;
          const [head, tail] = key.split("*");
          if (sub.startsWith(head) && sub.endsWith(tail)) {
            const star = sub.slice(head.length, sub.length - tail.length);
            targets = exportTargets(value).map(target => target.replace("*", star));
          }
        }
      }
    } else if (sub === ".") targets = [pkg.json.main ?? "src/index"];
    else targets = [`src/${match[2]}`];
    const out = [];
    for (const target of targets) for (const abs of variants(join(pkg.dir, target))) {
      const rel = this.rel(abs);
      if (!out.includes(rel)) out.push(rel);
    }
    return out;
  }
}

/** The code with string contents blanked, keeping template expressions. */
function blankStrings(code, strings) {
  const chars = code.split("");
  for (const [start, end] of strings) for (let k = start; k < end; k++) if (chars[k] !== "\n") chars[k] = " ";
  return chars.join("");
}

/** Top-level declarations: `{ names, start, end, exported }`, ranges cut at the next top-level statement. */
function declarations(file) {
  const out = [];
  const starts = [];
  file.lineStarts.forEach((offset, index) => {
    const end = index + 1 < file.lineStarts.length ? file.lineStarts[index + 1] - 1 : file.code.length;
    const line = file.code.slice(offset, end);
    if (DELIMITER.test(line)) starts.push({ offset, line });
  });
  starts.forEach(({ offset, line }, index) => {
    const end = index + 1 < starts.length ? starts[index + 1].offset : file.code.length;
    const m = DECL.exec(line);
    const names = [];
    let exported = false;
    if (m) {
      exported = Boolean(m[1]);
      const name = m[4] || m[6];
      if (name) names.push(name);
      if (m[2] && m[3] && !name) names.push("default");
      if (m[2] && (m[3] || m[5]) && name) names.push("default");
      if (m[2] && m[9]) names.push(`default=${m[9]}`);
      if (m[7]) names.push(`type:${m[8]}`);
    }
    out.push({ names, start: offset, end, exported });
  });
  return out;
}

const IDENT = /(?<![\w$.])[A-Za-z_$][\w$]*/g;

/** Walks declarations from `entries`, stopping at `boundaries` (keys `file#name`). Returns file -> reached ranges. */
function walkSymbols(project, entries, boundaries = new Set()) {
  const reached = new Map();
  const seen = new Set();
  const queue = entries.map(([file, name]) => ({ file, name }));
  const mark = (file, decl) => {
    const list = reached.get(file) ?? [];
    if (!list.some(r => r.start === decl.start)) list.push({ start: decl.start, end: decl.end });
    reached.set(file, list);
  };
  const exportOf = (rel, name, depth = 0) => {
    const file = project.file(rel);
    if (!file || depth > 12) return [];
    if (file.decls.some(d => d.names.includes(name))) return [{ file: rel, name }];
    if (name === "default") {
      const alias = file.decls.flatMap(d => d.names).find(n => n.startsWith("default="));
      if (alias) return [{ file: rel, name: alias.slice(8) }];
    }
    const local = file.module.localExports.find(e => e.exported === name);
    if (local) return [{ file: rel, name: local.local }];
    for (const re of file.module.reexports) {
      const named = re.names.find(item => item.exported === name);
      if (named) return project.resolve(rel, re.spec).flatMap(target => named.imported === "*" ? [{ file: target, name: "*" }] : exportOf(target, named.imported, depth + 1));
    }
    for (const re of file.module.reexports.filter(r => r.star)) {
      const found = project.resolve(rel, re.spec).flatMap(target => exportOf(target, name, depth + 1));
      if (found.length) return found;
    }
    return [];
  };
  while (queue.length) {
    const { file: rel, name } = queue.shift();
    const key = `${rel}#${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (boundaries.has(key)) continue;
    const file = project.file(rel);
    if (!file) continue;
    const decls = name === "*" ? file.decls.filter(d => d.exported) : file.decls.filter(d => d.names.includes(name));
    for (const decl of decls) {
      mark(rel, decl);
      const body = file.blank.slice(decl.start, decl.end);
      const used = new Set(body.match(IDENT) ?? []);
      for (const id of [...used].sort()) {
        if (file.decls.some(d => d !== decl && d.names.includes(id))) queue.push({ file: rel, name: id });
        for (const record of file.module.imports) {
          for (const binding of record.bindings) {
            if (binding.typeOnly || binding.local !== id) continue;
            const targets = project.resolve(rel, record.spec);
            if (binding.imported === "*") {
              const members = new Set([...body.matchAll(new RegExp(`(?<![\\w$.])${id.replace(/\$/g, "\\$")}\\.([\\w$]+)`, "g"))].map(m => m[1]));
              for (const target of targets) for (const member of [...members].sort()) for (const hit of exportOf(target, member)) queue.push(hit);
            } else for (const target of targets) for (const hit of exportOf(target, binding.imported)) queue.push(hit);
          }
        }
      }
    }
  }
  for (const list of reached.values()) list.sort((a, b) => a.start - b.start);
  return reached;
}

const inRanges = (ranges, pos) => (ranges ?? []).some(r => pos >= r.start && pos < r.end);

// ---------------------------------------------------------------------------
// Studio guards inside the shell.

function readStudioIds(rootDir) {
  const path = join(rootDir, "packages/studio-layout/src/index.ts");
  if (!existsSync(path)) return [];
  const m = /export const STUDIOS\s*=\s*\[([^\]]*)\]/.exec(readFileSync(path, "utf8"));
  return m ? [...m[1].matchAll(/["']([\w-]+)["']/g)].map(x => x[1]) : [];
}

const GUARD = /(?<![\w$])(?:props\.)?(?:studio|studioId)\s*===\s*['"]([\w-]+)['"]/g;

/** Per line (1-based): the studios an `if (studioId === ...)` chain limits it to, or null.
 * Only conditions made of studio comparisons alone (`a === 'x' || a === 'y'`) start or continue a chain. */
function chainGuards(file, studioIds) {
  const lines = file.code.split("\n"), blanks = file.blank.split("\n");
  const out = new Array(lines.length + 1).fill(null);
  const pure = new RegExp(`^\\s*${GUARD.source}(?:\\s*\\|\\|\\s*${GUARD.source})*\\s*$`);
  const guardIds = condition => pure.test(condition) ? [...condition.matchAll(GUARD)].map(m => m[1]) : null;
  file.chains = [];
  let depth = 0, chain = null;
  lines.forEach((line, index) => {
    const lineNo = index + 1;
    const opens = (blanks[index].match(/\{/g) ?? []).length, closes = (blanks[index].match(/\}/g) ?? []).length;
    const ifMatch = /^\s*(\}\s*else\s+)?if\s*\((.*)\)\s*\{\s*$/.exec(line);
    const ids = ifMatch ? guardIds(ifMatch[2]) : null;
    if (ids && (!ifMatch[1] || !chain)) {
      chain = { base: depth, listed: [...ids], branches: [{ ids, from: lineNo, to: lineNo }] };
      file.chains.push(chain);
      out[lineNo] = ids;
    } else if (chain && ids && ifMatch[1]) {
      chain.listed.push(...ids);
      chain.branches.push({ ids, from: lineNo, to: lineNo });
      out[lineNo] = ids;
    } else if (chain && /^\s*\}\s*else\s*\{\s*$/.test(line) && depth - 1 === chain.base) {
      const rest = studioIds.filter(id => !chain.listed.includes(id));
      chain.branches.push({ ids: rest, from: lineNo, to: lineNo });
      out[lineNo] = rest;
    } else if (chain) {
      const after = depth + opens - closes;
      chain.branches.at(-1).to = lineNo;
      out[lineNo] = chain.branches.at(-1).ids;
      if (after <= chain.base) chain = null;
    }
    depth += opens - closes;
  });
  return out;
}

/** The studios a site is limited to by guards, or null when it is not guarded. */
function guardFor(file, pos, studioIds, element) {
  file.guardLines ??= chainGuards(file, studioIds);
  const line = lineOf(file, pos);
  let ids = file.guardLines[line];
  // A helper declared before the chain (`const paper = ...`) belongs to the branches that call it.
  if (!ids && file.chains?.length) {
    const text = lineText(file, line);
    const helper = /^\s*const\s+([\w$]+)\s*=/.exec(text)?.[1];
    const chain = file.chains.find(c => c.branches[0].from > line);
    if (helper && chain) {
      const lines = file.code.split("\n");
      const users = chain.branches.filter(b => lines.slice(b.from - 1, b.to).some(l => new RegExp(`(?<![\\w$.])${helper}\\(`).test(l)));
      if (users.length) ids = [...new Set(users.flatMap(b => b.ids))];
    }
  }
  // `studio === 'cadence' && <Button ...>`: the guard must open the element the site belongs to.
  if (element) {
    const elLine = lineOf(file, element.start);
    const before = lineText(file, elLine).slice(0, element.start - file.lineStarts[elLine - 1]);
    const inline = new RegExp(`${GUARD.source}(?:\\s*\\|\\|\\s*${GUARD.source})*\\s*&&\\s*\\(?\\s*$`).exec(before);
    if (inline) {
      const listed = [...inline[0].matchAll(GUARD)].map(m => m[1]);
      ids = ids ? ids.filter(id => listed.includes(id)) : listed;
    }
  }
  return ids;
}

const lineOf = (file, pos) => {
  let lo = 0, hi = file.lineStarts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (file.lineStarts[mid] <= pos) lo = mid; else hi = mid - 1; }
  return lo + 1;
};
const lineText = (file, line) => {
  const start = file.lineStarts[line - 1];
  const end = line < file.lineStarts.length ? file.lineStarts[line] - 1 : file.code.length;
  return file.code.slice(start, end);
};

// ---------------------------------------------------------------------------
// Radius sites and their values.

/** Token parts of a JS radius value: sm, md, hairline, square, full, computed. */
export function jsTokens(value) {
  let v = value.trim();
  while (/^\(.*\)$/s.test(v)) v = v.slice(1, -1).trim();
  v = v.replace(/\s+as\s+[\w.]+$/, "").replace(/\s*\/\*.*\*\/\s*$/, "").trim();
  const t = ternaryParts(v);
  if (t) return { tokens: [...new Set([...jsTokens(t[1]).tokens, ...jsTokens(t[2]).tokens])], condition: t[0] };
  if (/^0(?:\.0+)?$/.test(v)) return { tokens: ["square"] };
  if (/^forgeRadius\.sm$|(?:^|\.)radius\.control$/.test(v)) return { tokens: ["sm"] };
  if (/^forgeRadius\.md$|(?:^|\.)radius\.(?:panel|paper)$/.test(v)) return { tokens: ["md"] };
  if (/^forgeHairlineRadius\.\w+$/.test(v)) return { tokens: ["hairline"] };
  if (/^(['"])(.*)\1$/s.test(v)) return { tokens: cssTokens(v.slice(1, -1)) };
  if (v === "9999") return { tokens: ["full"] };
  return { tokens: ["computed"] };
}

function ternaryParts(v) {
  let depth = 0, question = -1, nested = 0;
  for (let k = 0; k < v.length; k++) {
    const c = v[k];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (depth === 0 && c === "?" && v[k + 1] !== "." && v[k + 1] !== "?" && v[k - 1] !== "?") {
      if (question === -1) question = k; else nested++;
    } else if (depth === 0 && c === ":" && question !== -1) {
      if (nested) nested--;
      else return [v.slice(0, question).trim(), v.slice(question + 1, k).trim(), v.slice(k + 1).trim()];
    }
  }
  return null;
}

function cssTokens(text) {
  const v = text.trim();
  if (/^0(?:px|%)?$/.test(v)) return ["square"];
  if (/^var\(--radius-(?:sm|control|forge-control)\)$/.test(v)) return ["sm"];
  if (/^var\(--radius-(?:md|card)\)$/.test(v)) return ["md"];
  if (/^50%$/.test(v)) return ["full"];
  return ["computed"];
}

/** The token a `rounded-*` class means: sm, md, square, full, large, untokenised. */
export function classToken(suffix) {
  if (suffix === undefined) return "untokenised";
  const s = suffix.replace(SIDE, "");
  if (["sm", "control", "forge-control"].includes(s)) return "sm";
  if (["md", "card"].includes(s)) return "md";
  if (s === "none") return "square";
  if (s === "full") return "full";
  if (/^(?:xs|lg|xl|[2-9]xl)$/.test(s) || s.startsWith("[")) return "large";
  return "untokenised";
}

/** Every radius site in a file: `{ pos, kind, source, tokens, condition, attr, element }`. */
function sitesOf(file) {
  const sites = [];
  const inString = pos => file.strings.find(([s, e]) => pos >= s && pos < e);
  const ownerAt = pos => {
    let best = null;
    for (const el of file.elements) {
      if (pos >= el.attrsStart && pos < el.attrsEnd && (!best || el.attrsStart >= best.attrsStart)) best = el;
    }
    if (!best) return { element: null, attr: null };
    const attr = best.attrs.find(a => pos >= a.start && pos <= a.valueEnd) ?? null;
    return { element: best, attr };
  };
  for (const [start, end] of file.strings) {
    const text = file.code.slice(start, end);
    for (const m of text.matchAll(ROUNDED_CLASS)) {
      if (m[1] === undefined && !CLASS_HINT.test(text)) continue;
      const pos = start + m.index;
      sites.push({ pos, kind: "class", source: m[0], tokens: [classToken(m[1])], ...ownerAt(pos) });
    }
  }
  for (const m of file.code.matchAll(JS_RADIUS_KEY)) {
    const keyPos = m.index + m[1].length;
    if (!m[1] && inString(keyPos)) continue;
    let valueStart = m.index + m[0].length;
    const braced = m[3] === "=" && file.code[valueStart] === "{";
    if (braced) valueStart++;
    const value = readValue(file.code, valueStart, braced);
    if (!value || /^(?:number|string|undefined|null|DimensionValue|AnimatableNumericValue|ForgeRadiusValue)$/.test(value)) continue;
    const { tokens, condition } = jsTokens(value);
    sites.push({ pos: m.index, kind: m[2], source: `${m[2]}: ${value.replace(/\s+/g, " ")}`, tokens, condition, ...ownerAt(m.index) });
  }
  sites.sort((a, b) => a.pos - b.pos);
  return sites;
}

/** Comment markers `radius-exempt: kind` on a line or the line above. */
function exemptionFor(file, line) {
  const lines = file.comments.split("\n");
  for (const l of [line, line - 1]) {
    const m = /radius-exempt:\s*([\w-]+)/.exec(lines[l - 1] ?? "");
    if (m) return m[1];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Naming and roles.

const words = name => String(name ?? "")
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
  .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** The role a name gives: its head noun (last word, skipping construction words) if that is an outer or inner word. */
export function roleOfName(name) {
  const list = words(name).filter(w => !GENERIC_WORDS.has(w));
  const head = list.at(-1);
  if (OUTER_WORDS.has(head)) return { role: "outer", word: head };
  if (INNER_WORDS.has(head)) return { role: "inner", word: head };
  return null;
}

const staticAttr = (file, el, names) => {
  for (const attr of el?.attrs ?? []) {
    if (!names.includes(attr.name)) continue;
    const raw = file.text.slice(attr.valueStart, attr.valueEnd).trim();
    const m = attr.quoted ? [null, raw] : /^(['"`])([^'"`$]*)\1$/.exec(raw);
    if (m) return m[attr.quoted ? 1 : 2];
  }
  return null;
};

/** End of the function body that starts at or after `from` (the first `{`, or an expression body). */
function bodyEnd(code, from, arrow) {
  let k = arrow ? from : code.indexOf("{", from);
  if (k === -1) return from;
  while (/\s/.test(code[k] ?? "")) k++;
  const open = code[k];
  if (open !== "{" && open !== "(") { const stop = code.slice(k).search(/[;\n]/); return stop === -1 ? code.length : k + stop; }
  let depth = 0;
  for (; k < code.length; k++) {
    if (code[k] === "{" || code[k] === "(" || code[k] === "[") depth++;
    else if (code[k] === "}" || code[k] === ")" || code[k] === "]") { depth--; if (depth === 0) return k + 1; }
  }
  return code.length;
}

/** The component a position is in: the top-level declaration and the nearest enclosing inner function. */
function componentAt(file, pos) {
  const decl = [...file.decls].reverse().find(d => d.start <= pos && pos < d.end);
  const top = decl?.names.find(n => !n.startsWith("default=") && !n.startsWith("type:") && n !== "default") ?? decl?.names[0] ?? "(module)";
  if (!decl) return { top, inner: null, name: top };
  const inner = /^[ \t]+(?:function\s+([\w$]+)\s*\(|(?:const|let)\s+([\w$]+)\s*=\s*(?:\([^)]*\)|[\w$]+)\s*=>)/gm;
  const region = file.blank.slice(decl.start, pos);
  let best = null;
  for (const m of region.matchAll(inner)) {
    const at = decl.start + m.index;
    if (at === decl.start) continue;
    if (bodyEnd(file.blank, at + m[0].length, !m[0].endsWith("(")) > pos) best = m[1] ?? m[2];
  }
  return best ? { top, inner: best, name: `${top} › ${best}` } : { top, inner: null, name: top };
}

/** For a site outside JSX: the style path or variable it sits in (`styles.thumb`, `controlClass`). */
function holderOf(file, pos) {
  const code = file.blank;
  const path = [];
  let depth = 0;
  for (let k = pos - 1; k >= 0 && path.length < 3; k--) {
    const c = code[k];
    if (c === "}" || c === ")" || c === "]") depth++;
    else if (c === "{" || c === "(" || c === "[") {
      if (depth > 0) { depth--; continue; }
      if (c !== "{") continue;
      const before = code.slice(Math.max(0, k - 120), k);
      const key = /([\w$]+)\s*:\s*$/.exec(before)?.[1];
      const assigned = /(?:const|let|var)\s+([\w$]+)(?:\s*:\s*[^=]+)?\s*=\s*(?:[\w$.]+\()?\s*$/.exec(before)?.[1];
      if (key) path.unshift(key);
      else if (assigned) { path.unshift(assigned); break; }
    }
  }
  const line = lineText(file, lineOf(file, pos));
  const variable = /(?:const|let|var)\s+([\w$]+)\s*=/.exec(line)?.[1];
  if (!path.length && variable) path.push(variable);
  return path.length ? path.join(".") : null;
}

/** Elements whose attributes reference `name` (a style path or variable). */
function usersOf(file, holder) {
  if (!holder) return [];
  const parts = holder.split(".");
  const probes = [holder, parts[0]].filter((v, k, a) => a.indexOf(v) === k);
  for (const probe of probes) {
    const re = new RegExp(`(?<![\\w$])${probe.replace(/[.$]/g, "\\$&")}(?![\\w$])`);
    const found = file.elements.filter(el => el.attrs.some(a => re.test(file.blank.slice(a.valueStart, a.valueEnd))));
    if (found.length) return found;
  }
  return [];
}

/** Decides a row's role. Returns `{ role, basis, firm }`. */
function decideRole(row, file, rounded) {
  const tokens = row.tokens;
  const shaped = tokens.filter(t => t !== "square" && t !== "hairline");
  if (row.exemption) return { role: "exempt", basis: `radius-exempt: ${row.exemption}`, firm: true };
  if (!shaped.length) return tokens.includes("hairline")
    ? { role: "hairline", basis: "named hairline token (sub-4 px)", firm: true }
    : { role: "square", basis: "square (0)", firm: true };
  if (row.condition && shaped.includes("sm") && shaped.includes("md") && /radius/i.test(row.condition) && /cornerRadius|radius/i.test(row.holder ?? row.kind))
    return { role: "pass-through", basis: `forwards the caller's token (${row.condition})`, firm: true };
  const el = row.element;
  let ancestor = el?.parent ?? null;
  while (ancestor && !rounded.has(ancestor)) ancestor = ancestor.parent;
  const named = [];
  if (row.attr && !["className", "style", "cornerRadius", "..."].includes(row.attr.name)) named.push(["attribute", row.attr.name.replace(/(?:ClassName|Style)$/, "")]);
  if (row.holder) for (const part of [...row.holder.split(".")].reverse()) named.push(["style", part]);
  if (!row.element) {
    // A class handed to a helper: `line("thumb", ..., "rounded-control")`.
    const before = lineText(file, row.line).slice(0, row.pos - file.lineStarts[row.line - 1]);
    const call = [...before.matchAll(/([\w$]+)\(\s*["'`]([\w-]+)["'`]/g)].at(-1);
    if (call) named.push(["argument", call[2]]);
  }
  if (el) {
    const lead = file.blank.slice(file.lineStarts[lineOf(file, el.start) - 1], el.start);
    const assigned = /(?:const|let|var)\s+([\w$]+)\s*=\s*\(?\s*$/.exec(lead)?.[1];
    if (assigned) named.push(["variable", assigned]);
    named.push(["tag", el.tag]);
    for (const attrName of ["role", "accessibilityRole", "testID", "nativeID", "accessibilityLabel", "aria-label"]) {
      const value = staticAttr(file, el, [attrName]);
      if (value) named.push([attrName, value]);
    }
    // A view that directly renders `renderPanel()` is that panel's frame; only outer words count here.
    let children = file.blank.slice(el.attrsEnd, el.end);
    for (const child of file.elements) if (child.parent === el && child.start >= el.attrsEnd) {
      const a = child.start - el.attrsEnd, b = child.end - el.attrsEnd;
      children = children.slice(0, a) + " ".repeat(Math.max(0, b - a)) + children.slice(b);
    }
    for (const m of children.matchAll(/\{\s*([\w$]+)\(/g)) named.push(["renders", `${m[1]}()`]);
  }
  const byName = named.map(([source, value]) => ({ source, value, hit: roleOfName(value) }))
    .find(x => x.hit && (!["renders", "role", "accessibilityRole"].includes(x.source) || x.hit.role === "outer"));
  const roleAttr = el && staticAttr(file, el, ["accessibilityRole", "role"]);
  const control = el && (CONTROL_TAGS.test(el.tag) || (roleAttr && CONTROL_ROLES.test(roleAttr)) || row.kind === "cornerRadius");
  // Same-file nesting through a call: views of `renderPanel` sit inside the rounded view that renders `{renderPanel(...)}`.
  if (!ancestor) {
    for (const name of [row.component.inner, row.component.top].filter(Boolean)) {
      const id = name.replace(/\$/g, "\\$");
      const call = new RegExp(`(?<![\\w$.])${id}\\(|<${id}[\\s/>]|[(,]\\s*${id}\\s*[),]`);
      const host = [...rounded].find(other => other !== el && !(el && el.start >= other.start && el.start < other.end) && call.test(file.blank.slice(other.attrsEnd, other.end)));
      if (host) { ancestor = host; break; }
    }
  }
  if (ancestor) {
    const line = lineOf(file, ancestor.start);
    if (byName?.hit.role === "outer") return { role: "inner", basis: `nested in rounded <${ancestor.tag}> (line ${line}), but named as outer (${byName.source} "${byName.value}")`, firm: false, conflict: true };
    return { role: "inner", basis: `nested in rounded <${ancestor.tag}> (line ${line})`, firm: true };
  }
  if (control) return { role: "inner", basis: roleAttr && CONTROL_ROLES.test(roleAttr) ? `control (role "${roleAttr}")` : row.kind === "cornerRadius" ? "control (cornerRadius prop)" : `control (<${el.tag}>)`, firm: true };
  if (byName) return { role: byName.hit.role, basis: `named "${byName.hit.word}" (${byName.source} ${byName.value})`, firm: true };
  // From here on the view has no rounded ancestor in its component: it is the component's outermost rounded view.
  const comp = roleOfName(row.component.inner ?? row.component.top);
  if (comp) return { role: comp.role, basis: `outermost rounded view of a component named "${comp.word}" (${row.component.name})`, firm: false };
  if (!el) return { role: "inner", basis: "fallback: a value with no view of its own, nested under a studio root", firm: false };
  const attrsText = file.text.slice(el.attrsStart, el.attrsEnd);
  const surface = /backgroundColor:\s*([\w$.]+)|(?<![\w-])bg-([\w-]+)/.exec(attrsText);
  const paint = surface && roleOfName((surface[1] ?? surface[2]).split(".").at(-1));
  if (paint) return { role: paint.role, basis: `painted with a "${paint.word}" surface colour (${surface[0]})`, firm: false };
  if (/border/.test(attrsText) && /bg-surface-raised|(?:colors|theme|palette|c)\.raised\b/.test(attrsText))
    return { role: "outer", basis: "bordered raised surface, outermost rounded view of its component (card)", firm: false };
  if (file.pageRoot && row.component.top === file.pageRoot)
    return { role: "outer", basis: "fallback: outermost rounded view on the app page (nesting depth 0)", firm: false };
  return { role: "inner", basis: "fallback: nested under a studio panel, toolbar, popover or the document stage", firm: false };
}

/** `match`, `mismatch` or `pass` for a row with a decided role. */
function judge(row) {
  if (["exempt", "hairline", "square", "pass-through"].includes(row.role)) return { status: "pass", expected: null };
  const expected = row.role === "outer" ? "md" : "sm";
  const shaped = row.tokens.filter(t => t !== "square" && t !== "hairline");
  return { status: shaped.every(t => t === expected) ? "match" : "mismatch", expected };
}

// ---------------------------------------------------------------------------
// Inventory.

function* scannedFiles(rootDir) {
  for (const top of SCANNED_ROOTS) {
    const dir = join(rootDir, top);
    if (!existsSync(dir)) continue;
    const stack = [dir];
    const out = [];
    while (stack.length) {
      const current = stack.pop();
      for (const name of readdirSync(current).sort()) {
        if (name.startsWith(".")) continue;
        const full = join(current, name);
        if (statSync(full).isDirectory()) { if (!SKIP_DIRS.has(name)) stack.push(full); }
        else if (/\.(?:tsx?|mts|cts|jsx?|mjs|cjs)$/.test(name) && !SKIP_FILE.test(name)) out.push(toPosix(relative(rootDir, full)));
      }
    }
    yield* out.sort();
  }
}

/** Rows for one file: sites grouped into views, with role and match. */
function rowsOf(file) {
  if (file.rows) return file.rows;
  const sites = sitesOf(file);
  const groups = new Map();
  for (const site of sites) {
    const line = lineOf(file, site.pos);
    let element = site.element, holder = null, users = [];
    if (!element) {
      holder = holderOf(file, site.pos);
      const found = usersOf(file, holder);
      element = found[0] ?? null;
      users = found;
    }
    const ownProp = site.attr && !["className", "style", "cornerRadius", "..."].includes(site.attr.name) ? site.attr.name : "";
    const key = site.element ? `el:${site.element.start}:${ownProp}` : `hold:${holder ?? line}:${line}`;
    const group = groups.get(key) ?? { line, pos: site.pos, kind: site.kind, sources: [], tokens: [], condition: site.condition ?? null, attr: site.attr, element, holder, users: users || [], sitesAt: [] };
    group.sources.push(site.source);
    for (const t of site.tokens) if (!group.tokens.includes(t)) group.tokens.push(t);
    group.sitesAt.push(site.pos);
    if (site.condition && !group.condition) group.condition = site.condition;
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort((a, b) => a.pos - b.pos);
  const rounded = new Set(rows.filter(r => r.element && r.tokens.some(t => t !== "square" && t !== "hairline")).flatMap(r => r.holder ? r.users : [r.element]));
  for (const row of rows) {
    row.component = componentAt(file, row.pos);
    const shaped = row.tokens.filter(t => t !== "square" && t !== "hairline" && t !== "sm" && t !== "md");
    const marker = exemptionFor(file, row.line);
    row.exemption = shaped.length && marker && EXEMPTION_KINDS.includes(marker) ? marker : null;
    Object.assign(row, decideRole(row, file, rounded));
    Object.assign(row, judge(row));
  }
  file.rows = rows;
  return rows;
}

const publicRow = (file, row, surface) => ({
  surface,
  file: file.rel,
  line: row.line,
  component: row.component.name,
  view: row.element ? `<${row.element.tag}>` : row.holder ?? "(value)",
  holder: row.holder,
  radius: row.sources.join("; "),
  tokens: row.tokens,
  role: row.role,
  basis: row.basis,
  firm: row.firm,
  status: row.status,
  expected: row.expected,
  ...(row.users.length > 1 ? { usedBy: row.users.length } : {}),
});

/** Builds the inventory: rows per surface, unattributed counts, totals. */
export function inventoryRadius({ rootDir = repoRoot, surfaces = SURFACES } = {}) {
  const project = new Project(rootDir);
  const studioIds = readStudioIds(rootDir);
  const surfaceIds = new Set(surfaces.map(s => s.id));
  const shell = surfaces.find(s => s.kind === "shell");
  const boundaries = new Set(surfaces.filter(s => s !== shell).flatMap(s => s.entries.map(([f, n]) => `${f}#${n}`)));
  for (const surface of surfaces) if (surface.kind === "lab" || surface.kind === "harness") {
    for (const [file, name] of surface.entries) {
      const parsed = project.file(file);
      if (parsed) parsed.pageRoot = parsed.decls.find(d => d.names.includes(name))?.names.find(n => n !== "default" && !n.startsWith("default=")) ?? name;
    }
  }
  const reachedBy = new Map();
  for (const surface of surfaces) reachedBy.set(surface.id, walkSymbols(project, surface.entries, surface === shell ? boundaries : new Set()));
  const rows = Object.fromEntries(surfaces.map(s => [s.id, []]));
  const outOfScope = [];
  const attributed = new Set();
  const files = new Set();
  for (const map of reachedBy.values()) for (const rel of map.keys()) files.add(rel);
  for (const rel of [...files].sort()) {
    const file = project.file(rel);
    if (!file) continue;
    for (const row of rowsOf(file)) {
      const owners = [];
      const shellRanges = shell ? reachedBy.get(shell.id).get(rel) : null;
      if (shell && inRanges(shellRanges, row.pos)) {
        const guard = guardFor(file, row.pos, studioIds, row.element);
        if (guard) {
          for (const id of guard) if (surfaceIds.has(id)) owners.push(id);
          if (!guard.some(id => surfaceIds.has(id))) outOfScope.push({ ...publicRow(file, row, guard.join("|")) });
        } else owners.push(shell.id);
      } else {
        for (const surface of surfaces) if (surface !== shell && inRanges(reachedBy.get(surface.id).get(rel), row.pos)) owners.push(surface.id);
      }
      for (const id of owners) rows[id].push(publicRow(file, row, id));
      if (owners.length || outOfScope.some(o => o.file === rel && o.line === row.line)) attributed.add(`${rel}:${row.pos}`);
    }
  }
  const unattributed = {};
  for (const rel of scannedFiles(rootDir)) {
    const file = project.file(rel);
    if (!file) continue;
    const list = rowsOf(file).filter(row => !attributed.has(`${rel}:${row.pos}`));
    if (!list.length) continue;
    const pkg = rel.split("/").slice(0, 2).join("/");
    const entry = unattributed[pkg] ??= { files: 0, views: 0, mismatches: 0 };
    entry.files++;
    (entry.list ??= []).push(rel);
    entry.views += list.length;
    entry.mismatches += list.filter(r => r.status === "mismatch").length;
  }
  const summary = surfaces.map(surface => {
    const list = rows[surface.id];
    return {
      id: surface.id, title: surface.title, kind: surface.kind,
      views: list.length,
      matches: list.filter(r => r.status === "match").length,
      passes: list.filter(r => r.status === "pass").length,
      mismatches: list.filter(r => r.status === "mismatch").length,
      firmMismatches: list.filter(r => r.status === "mismatch" && r.firm).length,
      openQuestions: list.filter(r => (r.status === "mismatch" && !r.firm) || r.conflict).length,
    };
  });
  const unparsed = [...files].filter(rel => project.file(rel) && !project.file(rel).parsed).sort();
  return { surfaces: surfaces.map(({ id, title, kind, note, entries }) => ({ id, title, kind, note: note ?? null, entries })), rows, summary, outOfScope, unattributed, unparsed };
}

// ---------------------------------------------------------------------------
// Output.

const cell = text => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const short = (text, max = 90) => { const t = String(text); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

/** The inventory document as Markdown. */
export function toMarkdown(result, { date = null, notes = null, notesPath = null } = {}) {
  const out = [];
  out.push(`# Radius inventory by view${date ? `, ${date}` : ""}`, "");
  out.push(notes
    ? `The review notes below are written by hand${notesPath ? `, kept in \`${notesPath}\`` : ""} and passed in with \`--notes\`; everything from Summary on is generated by \`node tooling/radius-inventory.mjs --markdown\`, so regenerate it rather than editing it.`
    : "Generated by `node tooling/radius-inventory.mjs --markdown`; do not edit by hand.",
    "Rule: [DIRECTION.md](DIRECTION.md), \"Corner radius is a hard rule\": outer views",
    "`rounded-md` (6 px), inner views `rounded-sm` (4 px). Method: the header of",
    "`tooling/radius-inventory.mjs`. Source is read lexically; nothing was rendered or",
    "captured, and no view here has been checked on a device.", "");
  if (notes) out.push(notes.trim(), "");
  out.push("## Summary", "");
  out.push("| Surface | Views | Match | Pass (hairline, square, exempt, pass-through) | Mismatch | Open questions |", "| --- | --- | --- | --- | --- | --- |");
  for (const s of result.summary) out.push(`| ${s.title} | ${s.views} | ${s.matches} | ${s.passes} | ${s.mismatches} | ${s.openQuestions} |`);
  out.push("");
  out.push("A view rendered by more than one studio is listed under each of them. The shell's views are listed once, under the shell, and are rendered in all seven studios.", "");
  const mismatches = Object.values(result.rows).flat().filter(r => r.status === "mismatch" || r.conflict);
  out.push("## Mismatches and open questions", "");
  if (!mismatches.length) out.push("None. Every studio, lab and shell view uses `md` where it is outer and `sm` where it is inner.", "");
  else {
    out.push("| Surface | File:line | View | Radius | Role (basis) | Firm |", "| --- | --- | --- | --- | --- | --- |");
    for (const r of mismatches) out.push(`| ${r.surface} | \`${r.file}:${r.line}\` | ${cell(r.view)} | ${cell(short(r.radius))} | ${r.role} (${cell(r.basis)}) | ${r.firm ? "yes" : "no"} |`);
    out.push("");
  }
  for (const surface of result.surfaces) {
    const list = result.rows[surface.id];
    out.push(`## ${surface.title}`, "");
    if (surface.note) out.push(surface.note, "");
    out.push(surface.entries.length ? `Entries: ${surface.entries.map(([f, n]) => `\`${f}\` ${n}`).join(", ")}.` : "No surface of its own; its views come from the shell's ForgeDocumentStage branch for this studio.", "");
    if (!list.length) { out.push("No rounded views.", ""); continue; }
    const byComponent = new Map();
    for (const r of list) {
      const key = `${r.file} ${r.component.split(" › ")[0]}`;
      if (!byComponent.has(key)) byComponent.set(key, []);
      byComponent.get(key).push(r);
    }
    for (const [key, group] of [...byComponent.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const [file, component] = key.split(" ");
      out.push(`### ${component} (\`${file}\`)`, "");
      out.push("| Line | View | Radius | Role | Basis | Result |", "| --- | --- | --- | --- | --- | --- |");
      for (const r of group) {
        const sub = r.component.includes(" › ") ? ` in ${r.component.split(" › ")[1]}` : "";
        const result = r.status === "match" ? `match (${r.expected})` : r.status === "pass" ? "pass" : `**mismatch**, expected ${r.expected}`;
        out.push(`| ${r.line} | ${cell(r.view + sub)} | ${cell(short(r.radius))} | ${r.role} | ${cell(r.basis)}${r.usedBy ? `; used by ${r.usedBy} elements` : ""} | ${result} |`);
      }
      out.push("");
    }
  }
  out.push("## Not attributed to a studio or lab", "");
  out.push("Rounded views in the radius check's roots that no studio, lab or shell entry reaches: previews, the launcher, About and capture screens, and editor controls no studio renders yet. check-radius still checks their values; their roles are not judged here.", "");
  out.push("| Package | Files | Views | Role mismatches if judged as above |", "| --- | --- | --- | --- |");
  for (const [pkg, e] of Object.entries(result.unattributed).sort()) out.push(`| \`${pkg}\` | ${e.files} | ${e.views} | ${e.mismatches} |`);
  out.push("");
  if (result.outOfScope.length) {
    out.push("Shell views guarded to studios outside F8 (photo, motion, design, draft):", "");
    for (const r of result.outOfScope) out.push(`- \`${r.file}:${r.line}\` (${r.surface}): ${cell(short(r.radius))}, ${r.role}, ${r.status}`);
    out.push("");
  }
  if (result.unparsed.length) out.push(`Files the lexical JSX scan could not finish (rows there have no element): ${result.unparsed.map(f => `\`${f}\``).join(", ")}.`, "");
  return out.join("\n").replace(/\n+$/, "\n");
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  let rootDir = repoRoot, mode = "summary", check = false, date = null, notes = null, notesPath = null;
  for (let k = 0; k < args.length; k++) {
    if (args[k] === "--json") mode = "json";
    else if (args[k] === "--markdown") mode = "markdown";
    else if (args[k] === "--check") check = true;
    else if (args[k] === "--date" && args[k + 1]) date = args[++k];
    else if (args[k] === "--notes" && args[k + 1]) { notesPath = args[++k]; notes = readFileSync(resolve(notesPath), "utf8"); }
    else if (args[k] === "--root" && args[k + 1]) rootDir = resolve(args[++k]);
    else { console.error("usage: node tooling/radius-inventory.mjs [--json | --markdown [--date YYYY-MM-DD] [--notes <file>]] [--check] [--root <dir>]"); process.exit(2); }
  }
  const result = inventoryRadius({ rootDir });
  if (mode === "json") console.log(JSON.stringify(result, null, 2));
  else if (mode === "markdown") process.stdout.write(toMarkdown(result, { date, notes, notesPath }));
  else {
    for (const s of result.summary) console.log(`${s.id}: ${s.views} views, ${s.matches} match, ${s.passes} pass, ${s.mismatches} mismatch (${s.firmMismatches} firm), ${s.openQuestions} open`);
  }
  const bad = Object.values(result.rows).flat().filter(r => r.status === "mismatch");
  if (check) {
    for (const r of bad) console.error(`${r.file}:${r.line}: ${r.view} uses ${r.tokens.join("/")}, expected ${r.expected} (${r.role}: ${r.basis})`);
    console.error(`radius-inventory: ${bad.length} mismatch(es)`);
    if (bad.length) process.exitCode = 1;
  }
}
