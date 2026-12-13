# @nitro-forge/quill

Embed a word processor in a React Native screen or use its Rust document engine directly. The NYC Tron editor supports text selection, formatting and manuscript preview. The WordCraft kit also includes the full browser editor and an offline native WebView. The engine also supports tables, comments, revision tracking and DOCX exchange.

Quill is a v1 release candidate. For local use, build the kit below. [Release scope](../../docs/release/RELEASE_TRAIN.md) · [Release readiness](../../docs/release/v1-readiness.json)

## Install the editor in your app

Quill has a headless document API and a React Native editor. For the editor, pack a local kit from this checkout. Supply the path to a verified Ignition archive built with the Quill engine for your target platforms.

```bash
node tooling/release/pack-quill-kit.mjs \
  --out /tmp/quill-kit \
  --ignition /path/to/verified-quill-only-ignition.tgz
```

Copy the complete kit directory to `vendor/quill-kit` inside your app. From the app root run `node vendor/quill-kit/install.mjs`. Follow the included `INSTALL.md` to configure Metro and the supplied Uniwind stylesheet. The kit uses the NYC Tron v2 artifacts identified by the [Forge UI pin](../../tooling/nyc-tron.json). The native host uses `react-native-nitro-modules` and `nitro-core` at the same version, `1.0.0-alpha.nightly.138.g43e09c161101`. Rebuild the native application after installing Ignition. An Expo project needs a development build with Ignition linked.

For a JavaScript-only kit, run `node tooling/release/pack-quill-kit.mjs --out /tmp/quill-js-kit --js-only`. Use a browser transport that connects the JavaScript editor to a running engine.

## Embed the full browser editor

Build a kit with the Quill archive matching `embedding/wordcraft-build.json`. The archive command verifies all six Git parts of 0.21.0 and assembles the original ZIP offline. From the Forge checkout, run

```sh
node tooling/release/pack-quill-kit.mjs --js-only --wordcraft-zip "$(node packages/quill/embedding/wordcraft-web-assets.cjs --archive)" --out /tmp/quill-web-kit
```

Copy that kit to `vendor/quill-kit` in your web app. From the app root, stage the pinned WASM distribution and its licenses under your public directory. This step only needs Node.js and `unzip`. It uses the archived copy supplied with the kit and can run offline.

```sh
node vendor/quill-kit/wordcraft-web-assets.cjs public/engines/wordcraft
```

Any web app can embed the full ribbon using ordinary HTML. Serve the app over HTTP for local testing or HTTPS when deployed, and use a browser with WebGL2 or WebGPU. The standalone browser engine handles file picking and downloads. The Quill shell below provides local recovery. Keep the iframe mounted while the user works. If your host lives under a base path, include that prefix in the editor URL.

```html
<iframe title="WordCraft document editor" src="/engines/wordcraft/index.html"
  allow="clipboard-read 'self'; clipboard-write 'self'; fullscreen 'self'"
  style="display:block;width:100%;height:100dvh;border:0"></iframe>
```

For the responsive Quill shell in a React Native Web or Expo web host, install the kit, configure NYC-Tron and wrap the screen in the existing `StudioUIProvider` as in [the example app](../../apps/example/app/_layout.tsx). The kit exports the same component the web studios use:

```tsx
import { WordCraftFrame } from '@nitro-forge/quill/wordcraft/web';

export function DocumentScreen() {
  return <WordCraftFrame src="/engines/wordcraft/index.html" title="Quill" theme="dark" />;
}
```

The web workspace opens in Quill’s document library. Create a blank document, choose a template or open a file from your device. At 1024 CSS pixels and wider, Quill shows all 13 WordCraft tabs in their original order. The active tab and inspector share an accent color. WordCraft draws the full command groups, menus, rulers and status bar. The top row has Save, Undo, Redo, Comments and Export. Use **File** for WordCraft’s file commands or the **Quill** mark to return to the document library. The left rail opens the outline, Find and Replace, and the inspector. At 1360 pixels and wider, the inspector opens automatically. Style samples show the type hierarchy. The page shows the document’s actual formatting.

The chevron on **Home**, **Draw**, **Layout** and **Review** toggles a single row of common tools. Other tabs always show the full command groups. Selecting a table adds **Table Design** and **Table Layout**. Click **Search commands** or press **Alt+Q** to search the command directory. The **Commands** panel also provides search on phones. Unsubmitted links and comments stay in memory for each open document across tab changes.

**Compact toolbar** at the bottom of the rail shows the smaller toolbar used on narrow screens. **Ribbon** brings back the desktop layout. Both keep the same open document. The separate embed API still supports `layout="full"` at mount time for applications that supply their own shell.

### Browser AutoSave and recovery

AutoSave is on by default in the Quill web workspace. Use the title bar switch or **Export → AutoSave in this browser** to change it. After editing pauses, Quill requests a DOCX copy from the same-origin editor and stores up to five versions per open document in IndexedDB. **Saved in browser** appears after the write commits. Encrypted documents require manual saving. Wait for the saved status before reloading. A sudden close can lose changes still in progress.

Choose **Quill → Saved drafts** to restore the latest version or expand **Previous versions**. Restoring opens a separate copy. **Delete** removes that draft and its history after confirmation. Turning off AutoSave keeps existing drafts. Anyone using this browser profile can access them. Clearing site data or running out of browser storage can remove drafts or prevent new saves.

Use **Save** or **Export** for a file outside the browser. Local drafts do not overwrite your source file or sync across devices. If the file picker is cancelled or writing fails, **Export → Retry save** keeps the original bytes available for the rest of this session.

Give the parent a height (for example a full-height flex screen). The responsive shell accesses the editor's commands through its same-origin frame. Serve both from the same origin. Keep the native `@nitro-forge/quill/wordcraft` entry for iOS and Android. A Node build script can also call `prepareWordCraftWeb(destination, archive)` from `@nitro-forge/quill/wordcraft/web-assets`.

## Launch WordCraft in the branded Forge app

The branded Quill app opens the full WordCraft editor on iOS, Android and web. On a narrow native screen, **Ribbon tab** follows the canvas selection and opens the built-in tabs, including Insert, Layout, References, Mailings and Review. **Document tools** opens WordCraft dialogs for tables, fonts, page setup, cross-references and other frequently used actions. **Forge editor** opens a separate manuscript. **Open** sends the selected file directly to WordCraft. **Save copy** writes WordCraft's output bytes to a new file in the folder you choose.

From the repository root:

```sh
cd apps/example
export FORGE_BRAND=quill
corepack pnpm exec expo prebuild
```

Native prebuild verifies the pinned Quill archive and embeds its offline page in the application. Keep `FORGE_BRAND=quill` set when bundling JavaScript and build the resulting native project with the Forge Quill engine archives. Prebuild reads the archive from the checkout. Set `WORDCRAFT_WEB_ZIP` to use another local copy with the same checksum. To reuse an already prepared native bundle, set `FORGE_WORDCRAFT_ASSETS` to its directory instead. A missing or invalid release fails the build. When switching brands, regenerate from a clean native project to exclude resources belonging to the previous brand.

## Embed the NYC Tron editor

The host opens and owns a `QuillDocument`. Pass it into the editor and flush pending text and formatting edits before an external save, export or undo. The editor observes changes from the document handle and supplies its own NYC Tron controls. A host with its own Studio UI bindings can pass the optional `components` prop.

```tsx
import { useRef } from "react";
import { View } from "react-native";
import { Button } from "@nyc-tron/ui/components/Button";
import type { QuillDocument } from "@nitro-forge/quill";
import { QuillEditor, type QuillEditorHandle } from "@nitro-forge/quill/editor";

type Props = {
  doc: QuillDocument;
  writeWordFile: (bytes: Uint8Array) => Promise<void>;
  onError: (error: unknown) => void;
};

export function WritingScreen({ doc, writeWordFile, onError }: Props) {
  const editor = useRef<QuillEditorHandle>(null);

  async function exportWord() {
    if (!editor.current) return;
    await editor.current.flush();
    await writeWordFile(await doc.exportDocx());
  }

  return (
    <View style={{ flex: 1 }}>
      <Button title="Export Word" onPress={() => void exportWord().catch(onError)} />
      <QuillEditor ref={editor} document={doc} />
    </View>
  );
}
```

`writeWordFile` sends the bytes to the host’s file destination. `doc.save()` returns an editable Forge snapshot. Close the document when the host finishes using it. See the document lifecycle below and the [native file integration](../../apps/example/src/quill-native-files.ts).

## Embed the offline WordCraft editor

The optional mobile component hosts Quill’s source build of WordCraft v0.21.0. The web and native renderers share Quill’s avatar shape and bundled-font picker. WordCraft owns the open office document and emits the original saved or exported file bytes. This path preserves WordCraft’s own format handling, ribbon and rendering. The separate NYC Tron editor above operates on `QuillDocument`. [Upstream release and notices](https://github.com/storytold/wordcraft/releases/tag/v0.21.0)

1. Use the source-built archive in `tooling/vendor/quill`. Add `--wordcraft-zip "$(node packages/quill/embedding/wordcraft-web-assets.cjs --archive)"` to the kit build command. To use WordCraft by itself, pass `--js-only` in place of the native Ignition archive. The packer checks the pinned release digest.
2. Copy the kit into your app, then run `node vendor/quill-kit/install.mjs --wordcraft` from the app root. This installs `react-native-webview@14.0.1` and prepares `vendor/quill-kit/offline` with the editor and its notices. The installed app reads its packaged files offline.
3. In an Expo app, add the following plugin entry to `expo.plugins`, run prebuild and rebuild the native app.

```json
["@nitro-forge/quill/wordcraft/plugin", { "assets": "./vendor/quill-kit/offline" }]
```

For a bare React Native app, copy the offline directory into `android/app/src/main/assets/ForgeWordCraft`. On iOS, copy it as `ForgeWordCraft.bundle` and add that bundle to the app target’s **Copy Bundle Resources** phase. Keep the complete directory including its licenses. Rebuild both targets after changing the assets.

```tsx
import { useRef } from "react";
import {
  WordCraftEditor, type WordCraftEditorHandle,
  type WordCraftFile, type WordCraftWrite,
} from "@nitro-forge/quill/wordcraft";

type OfficeProps = {
  initialFile: WordCraftFile;
  persist: (output: WordCraftWrite) => Promise<void>;
  setUnsaved: (unsaved: boolean) => void;
  report: (error: Error) => void;
};

export function OfficeScreen({ initialFile, persist, setUnsaved, report }: OfficeProps) {
  const editor = useRef<WordCraftEditorHandle>(null);
  return <WordCraftEditor ref={editor}
    onReady={() => { void editor.current?.open(initialFile).catch(report); }}
    onWriteFile={persist} onDirtyChange={setUnsaved} onError={report} />;
}
```

Open a file with its original filename and bytes. `open()` resolves when WordCraft queues those bytes for intake. Use the editor’s File menu to save or export. A host toolbar can call `requestSave()`, which resolves when the editor dispatches Save. The host must resolve `onWriteFile` only after it has stored the output. `saveAs: true` establishes a new document filename. With `saveAs: false`, save to the opened file when names match and treat other filenames as export copies. Present write failures through `onError` and call `retrySave()` when storage is available again. Keep the editor mounted while `isDirty()` returns true or `onDirtyChange` reports pending changes.

## Use the headless API

<!-- readme-example -->
```ts
import { createNitroHost } from "@nitro-forge/ignition";
import { QuillDocument } from "@nitro-forge/quill";

const host = createNitroHost();
const doc = await QuillDocument.open(host);
await doc.insertText({ block: 0, offset: 0 }, "Hello world");
await doc.applyStyle({ block: 0, offset: 0 }, { block: 0, offset: 5 }, { bold: true });

const bytes = await doc.save(); // NFD1 snapshot
await doc.close();

const reopened = await QuillDocument.openSnapshot(host, bytes);
const text = async () => (await reopened.text()).data.text;
console.log(await text()); // Hello world
await reopened.insertText({ block: 0, offset: 11 }, "!");
await reopened.undo();
console.log(await text()); // Hello world
await reopened.redo();
console.log(await text()); // Hello world!

const docx = await reopened.exportDocx(); // .docx bytes
const imported = await QuillDocument.openDocx(host, docx);
console.log((await imported.text()).data.text); // Hello world!
await imported.close();
await reopened.close();
await host.dispose();
```

Document commands such as `insertText` return `{ data, events }`. The file helpers `save()` and `exportDocx()` return bytes. An edit position is `{ block, offset }`, where the offset counts Unicode scalar values. Inserting `\n` splits a block.

The [example test](tests/readme-example.e2e.test.ts) runs the same operations against the Rust engine through `nf-cli`, substituting `CliHost` for the native host.

## Entry points

| Import | Use it for |
| --- | --- |
| `@nitro-forge/quill` | `QuillDocument`, the `OPS` name table and the document types. |
| `@nitro-forge/quill/office-cluster` | Callbacks for the rich-text ribbon, list editor, navigation outline and read-aloud. Operations the engine lacks are listed in `QUILL_DEFERRED_OPS` and get no callback. |
| `@nitro-forge/quill/transfer` | DOCX import and export formats for the file import/export sheet. |
| `@nitro-forge/quill/editor` | `QuillEditor`, its props and its ref type. React Native applications can mount it without the Forge studio shell. |

The root, office-cluster and transfer entry points remain headless. Kits built with the WordCraft archive also export `@nitro-forge/quill/wordcraft` and its Expo asset plugin.

## WordCraft comparison

This matrix compares the NYC Tron Quill editor and Rust SDK with the WordCraft v0.17.0 workflows linked by the Craft launcher. The optional v0.21.0 WebView above embeds WordCraft itself. The iPad project distributes its own wrapper and Home Screen app. The native acceptance checks below require a physical device. [WordCraft feature tour](https://github.com/storytold/wordcraft/blob/v0.17.0/README.md#what-works-today) · [Craft launcher](https://craftapp.org/) · [iPad releases](https://github.com/Milanista86/craft-ipad-apps/releases)

| Workflow | Quill today | Gap to the reference |
| --- | --- | --- |
| Write and format | Edit text, count words, select across paragraphs, toggle bold, italic, underline or strike, and inspect the formatted preview. The paragraph selector applies headings, quotes and lists. The outline jumps to headings. [Editor](../studio-workspace/src/text-editor.tsx) | In-place rich editing, a visible font and styles gallery, and a find/replace panel. The engine already supports named styles and text search. |
| Open and save | The native example opens DOCX and NFD, saves editable NFD copies and exports DOCX to a chosen folder. The web preview supports downloads. [Native host](../../apps/example/src/use-quill-files.ts) · [Transfer test](tests/transfer.e2e.test.ts) | Verify the picker and files on physical iPad and Android. Quill exchanges rectangular unmerged text tables, including multiple paragraphs per cell and supported inline formatting. Merged tables, TOC and bibliography fields still reject on export. Table appearance and column widths are not retained. DOCX import omits Word comments, revisions, notes and section settings. Keep NFD for an editable source. |
| Page layout and navigation | The engine paginates with section settings and renders pages to RGBA. The editor shows a flowing manuscript preview. [Section rendering tests](tests/render-page-sections.e2e.test.ts) | Connect print-layout pages, rulers, zoom and print/PDF export to the writing surface. |
| Tables, lists and objects | The SDK can edit table cells, merge cells and configure lists. [Engine integration tests](tests/e2e.test.ts) · [List tests](tests/list-markers.test.ts) | Provide in-document table editing, multilevel list settings, picture placement and text wrapping. |
| Review, references and mailings | SDK commands support comments, revision acceptance/rejection, footnotes, citations and merge records. [Review and reference tests](tests/e2e.test.ts) · [Merge tests](tests/mail-merge.test.ts) | Expose review and reference panes and a mail merge workflow in the editor. |
| Start a document and exchange files | The Quill app opens an untitled document. Its transfer formats are NFD and DOCX. [Formats](src/transfer.ts) | Add recent documents, templates and the broader file formats users can open in WordCraft, including ODT and RTF. |

Prioritize preserving complex Word documents on import/export, then connect the page renderer and editing controls to the same document session. Native device acceptance should cover a hardware keyboard, touch selection, VoiceOver, Split View and reopening an exported file in an independent word processor.

### Run the checks

Run these commands from the Forge repository root after installing workspace dependencies.

```bash
cargo test -p quill-engine
cargo build -p nf-cli
pnpm --filter @nitro-forge/quill test
node --experimental-strip-types --test packages/studio-workspace/src/quill-selection.test.ts apps/example/src/quill-file-names.test.ts
```

To check the optional WordCraft runtime, pass the prepared file to the browser test. It launches Chromium offline, edits a document, saves and reopens the emitted DOCX bytes, and detects HTTP requests.

```bash
node packages/quill/tests/wordcraft-offline-browser.mjs /path/to/vendor/quill-kit/offline/index.html
```

The Rust and TypeScript suites exercise the engine, adapters and file-model behavior. The [native Quill brand](../../apps/example/brands/quill.json) selects the standalone app with `FORGE_BRAND=quill`. Its on-device save/open check should include writing a draft, exporting DOCX, reopening the file and comparing the text and supported styles.

## Upstream updates

Forge's ArtCraft observer tracks changes on WordCraft's main branch. The separate [embedded release workflow](../../.github/workflows/wordcraft-embedded-release.yml) checks the official stable web distribution daily. The workflow rebuilds Quill’s renderer changes against the new upstream source. The archive must pass a checksum check and an offline DOCX save/reopen in a fresh browser session before the workflow produces the update kit and proposes a change to [the shipped build](embedding/wordcraft-build.json). If GitHub blocks automatic PR creation, the run retains the verified pin and kit for review.

Apps adopt the tested kit by updating their bundled resources and rebuilding. Native Quill uses its own Rust document model. An upstream WordCraft feature reaches that engine through a separate implementation and compatibility tests.

## Reference

- Ops and payloads: [ENGINE_OPS.md, quill-engine](../../docs/ENGINE_OPS.md#quill-engine--quillenginenew)
- Threading, undo, snapshot envelope and error codes: [ARCHITECTURE.md](../../docs/ARCHITECTURE.md)
- Third-party code: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
