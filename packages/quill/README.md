# @nitro-forge/quill

Embed a word processor in a React Native screen or use its Rust document engine directly. The editor supports text selection, formatting and manuscript preview. The engine also supports tables, comments, revision tracking and DOCX exchange.

Quill is a v1 release candidate. For local use, build the kit below. [Release scope](../../docs/release/RELEASE_TRAIN.md) · [Release readiness](../../docs/release/v1-readiness.json)

## Install the editor in your app

Quill has a headless document API and a React Native editor. For the editor, pack a local kit from this checkout. Supply the path to a verified Ignition archive built with the Quill engine for your target platforms.

```bash
node tooling/release/pack-quill-kit.mjs \
  --out /tmp/quill-kit \
  --ignition /path/to/verified-quill-only-ignition.tgz
```

Follow `INSTALL.md` in the output directory to install the matching local archives and peer dependencies in your app. The kit uses the NYC Tron v2 artifacts identified by the [Forge UI pin](../../tooling/nyc-tron.json). The native host uses `react-native-nitro-modules` and `nitro-core` at the same version, `1.0.0-alpha.nightly.138.g43e09c161101`. Rebuild the native application after installing Ignition. An Expo project needs a development build with Ignition linked.

For a JavaScript-only kit, run `node tooling/release/pack-quill-kit.mjs --out /tmp/quill-js-kit --js-only`. Use a browser transport that connects the JavaScript editor to a running engine.

## Embed the editor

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

The root, office-cluster and transfer entry points remain headless.

## WordCraft comparison

The comparison uses WordCraft v0.17.0’s documented workflows. The iPad project distributes its own wrapper and Home Screen app. The native acceptance checks below require a physical device. [WordCraft feature tour](https://github.com/storytold/wordcraft/blob/v0.17.0/README.md#what-works-today) · [Craft launcher](https://craftapp.org/) · [iPad releases](https://github.com/Milanista86/craft-ipad-apps/releases)

| Workflow | Quill today | Gap to the reference |
| --- | --- | --- |
| Write and format | Edit text, count words, select across paragraphs, toggle bold, italic, underline or strike, and inspect the formatted preview. The outline can jump to existing headings. [Editor](../studio-workspace/src/text-editor.tsx) | In-place rich editing, a visible font and styles gallery, and a find/replace panel. The engine already supports named styles and text search. |
| Open and save | The native example opens DOCX and NFD, saves editable NFD copies and exports DOCX to a chosen folder. The web preview supports downloads. [Native host](../../apps/example/src/use-quill-files.ts) · [Transfer test](tests/transfer.e2e.test.ts) | Verify the picker and files on physical iPad and Android. Quill’s DOCX writer rejects table, TOC and bibliography blocks. DOCX import omits Word comments, revisions, notes and section settings. Keep NFD for an editable source. |
| Page layout and navigation | The engine paginates with section settings and renders pages to RGBA. The editor shows a flowing manuscript preview. [Section rendering tests](tests/render-page-sections.e2e.test.ts) | Connect print-layout pages, rulers, zoom and print/PDF export to the writing surface. |
| Tables, lists and objects | The SDK can edit table cells, merge cells and configure lists. [Engine integration tests](tests/e2e.test.ts) · [List tests](tests/list-markers.test.ts) | Provide in-document table and list controls, picture placement and text wrapping. |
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

The Rust and TypeScript suites exercise the engine, adapters and file-model behavior. The [native Quill brand](../../apps/example/brands/quill.json) selects the standalone app with `FORGE_BRAND=quill`. Its on-device save/open check should include writing a draft, exporting DOCX, reopening the file and comparing the text and supported styles.

## Reference

- Ops and payloads: [ENGINE_OPS.md, quill-engine](../../docs/ENGINE_OPS.md#quill-engine--quillenginenew)
- Threading, undo, snapshot envelope and error codes: [ARCHITECTURE.md](../../docs/ARCHITECTURE.md)
- Third-party code: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
