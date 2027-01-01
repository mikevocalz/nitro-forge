import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { classToken, inventoryRadius, jsTokens, roleOfName, scanSource, toMarkdown } from "../radius-inventory.mjs";

const script = fileURLToPath(new URL("../radius-inventory.mjs", import.meta.url));

/** Writes `files` (path -> text) into a new temp tree and returns its path. */
function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "radius-inventory-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const FIXTURE = {
  "packages/studio-layout/src/index.ts": 'export const STUDIOS = ["alpha", "beta", "gamma"] as const;\n',
  "packages/ui/package.json": JSON.stringify({ name: "@nitro-forge/ui", exports: { "./card": "./src/card.tsx" } }),
  "packages/ui/src/card.tsx": [
    "export function ToolCard() {",
    "  return <View className=\"rounded-card border bg-surface-raised\">",
    "    <Pressable className=\"rounded-control\" />",
    "    <View className=\"rounded-card p-2\" />",
    "  </View>;",
    "}",
    "export function Unused() { return <View className=\"rounded-card\" />; }",
    "",
  ].join("\n"),
  "packages/shell/src/index.tsx": [
    "import { scale } from './theme';",
    "export function Shell({ studioId }) {",
    "  function renderPanel() { return <View style={{ borderRadius: scale.radius.control }} />; }",
    "  const dock = <View style={{ borderRadius: scale.radius.panel }}>{renderPanel()}</View>;",
    "  if (studioId === 'alpha') {",
    "    return <View testID=\"alpha-page\" style={{ backgroundColor: c.paper, borderRadius: scale.radius.paper }} />;",
    "  } else {",
    "    return <View style={{ borderRadius: scale.radius.control }}>{studioId === 'beta' && <Button cornerRadius={scale.radius.control} />}</View>;",
    "  }",
    "}",
    "",
  ].join("\n"),
  "apps/lab/App.tsx": [
    "import { ToolCard } from '@nitro-forge/ui/card';",
    "export default function App() {",
    "  return <ScrollView><ToolCard /><View role=\"dialog\" className=\"rounded-control\" />",
    "    {/* radius-exempt: knob */}",
    "    <View style={{ borderRadius: size / 2 }} />",
    "    <View style={{ borderRadius: forgeHairlineRadius.tick }} /></ScrollView>;",
    "}",
    "",
  ].join("\n"),
};

const SURFACES = [
  { id: "shell", title: "Shell", kind: "shell", entries: [["packages/shell/src/index.tsx", "Shell"]] },
  { id: "alpha", title: "Alpha", kind: "studio", entries: [] },
  { id: "beta", title: "Beta", kind: "studio", entries: [] },
  { id: "lab", title: "Lab", kind: "lab", entries: [["apps/lab/App.tsx", "default"]] },
];

const brief = rows => rows.map(r => `${r.file}:${r.line} ${r.role} ${r.status}`);

test("class names and values map to the two tokens", () => {
  assert.equal(classToken("sm"), "sm");
  assert.equal(classToken("control"), "sm");
  assert.equal(classToken("t-card"), "md");
  assert.equal(classToken("none"), "square");
  assert.equal(classToken("xl"), "large");
  assert.equal(classToken(undefined), "untokenised");
  assert.deepEqual(jsTokens("scale.radius.panel").tokens, ["md"]);
  assert.deepEqual(jsTokens("workspaceScale.radius.control").tokens, ["sm"]);
  assert.deepEqual(jsTokens("on ? forgeRadius.sm : forgeHairlineRadius.tick").tokens, ["sm", "hairline"]);
  assert.deepEqual(jsTokens("0").tokens, ["square"]);
  assert.deepEqual(jsTokens("size / 2").tokens, ["computed"]);
});

test("a name's head noun decides its role; construction words are skipped", () => {
  assert.deepEqual(roleOfName("SourceCard"), { role: "outer", word: "card" });
  assert.deepEqual(roleOfName("renderPanel"), { role: "outer", word: "panel" });
  assert.deepEqual(roleOfName("PanelRow"), { role: "inner", word: "row" });
  assert.deepEqual(roleOfName("splitButton"), { role: "inner", word: "button" });
  assert.equal(roleOfName("MaskThumbnailEditorBody"), null);
  assert.equal(roleOfName("chromeSurface"), null);
});

test("the JSX scan records nesting, attributes and ignores generics and comparisons", () => {
  const code = "const r = useRef<Foo>(null); if (a < b) x(); const v = <A x={<B/>}><C>{d && <D/>}</C></A>;";
  const { elements, parsed } = scanSource(code, true);
  assert.equal(parsed, true);
  assert.deepEqual(elements.map(e => `${e.tag}<${e.parent?.tag ?? ""}`), ["A<", "B<A", "C<A", "D<C"]);
});

test("roles follow nesting, controls, names and the card construction", () => {
  const dir = tree(FIXTURE);
  try {
    const result = inventoryRadius({ rootDir: dir, surfaces: SURFACES });
    assert.deepEqual(brief(result.rows.shell), [
      "packages/shell/src/index.tsx:3 inner match",
      "packages/shell/src/index.tsx:4 outer match",
    ]);
    // Guards: the `if` branch and the inline `studioId === 'beta' &&`.
    assert.deepEqual(brief(result.rows.alpha), ["packages/shell/src/index.tsx:6 outer match"]);
    assert.deepEqual(brief(result.rows.beta), [
      "packages/shell/src/index.tsx:8 inner match",
      "packages/shell/src/index.tsx:8 inner match",
    ]);
    // The else branch covers beta and gamma; gamma is not a surface here, so only beta lists it.
    assert.deepEqual(result.outOfScope, []);
    const lab = result.rows.lab;
    assert.deepEqual(brief(lab), [
      "apps/lab/App.tsx:3 outer mismatch",
      "apps/lab/App.tsx:5 exempt pass",
      "apps/lab/App.tsx:6 hairline pass",
      "packages/ui/src/card.tsx:2 outer match",
      "packages/ui/src/card.tsx:3 inner match",
      "packages/ui/src/card.tsx:4 inner mismatch",
    ]);
    const nested = lab.find(r => r.file === "packages/ui/src/card.tsx" && r.line === 4);
    assert.equal(nested.firm, true);
    assert.match(nested.basis, /nested in rounded <View> \(line 2\)/);
    const dialog = lab.find(r => r.line === 3 && r.file === "apps/lab/App.tsx");
    assert.match(dialog.basis, /named "dialog"/);
    // Declarations no entry reaches are not attributed.
    assert.equal(result.unattributed["packages/ui"].views, 1);
    const summary = Object.fromEntries(result.summary.map(s => [s.id, s]));
    assert.equal(summary.lab.mismatches, 2);
    assert.equal(summary.lab.firmMismatches, 2);
    const markdown = toMarkdown(result, { date: "2026-01-01" });
    assert.match(markdown, /^# Radius inventory by view, 2026-01-01/);
    assert.match(markdown, /\| Lab \| 6 \| 2 \| 2 \| 2 \| 0 \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the same tree gives the same inventory twice", () => {
  const dir = tree(FIXTURE);
  try {
    const a = JSON.stringify(inventoryRadius({ rootDir: dir, surfaces: SURFACES }));
    const b = JSON.stringify(inventoryRadius({ rootDir: dir, surfaces: SURFACES }));
    assert.equal(a, b);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--check exits 1 on a mismatch and 0 once it is fixed", () => {
  // The CLI reads the repository's SURFACES; the Audio Lab entry is enough here.
  const page = (cls) => `export default function App() { return <ScrollView><View role="dialog" className="${cls}" /></ScrollView>; }\n`;
  const dir = tree({ "apps/forge-audio-lab/App.tsx": page("rounded-control") });
  try {
    const bad = spawnSync(process.execPath, [script, "--check", "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stderr);
    assert.match(bad.stderr, /apps\/forge-audio-lab\/App\.tsx:1: <View> uses sm, expected md/);
    writeFileSync(join(dir, "apps/forge-audio-lab/App.tsx"), page("rounded-card"));
    const good = spawnSync(process.execPath, [script, "--check", "--root", dir], { encoding: "utf8" });
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stderr, /radius-inventory: 0 mismatch\(es\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
