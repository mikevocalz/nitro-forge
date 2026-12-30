# Quill, Tally, Pitch and Folio on iPad: what other apps teach

Read on 2026-12-23. The store pages show a handful of reviews each, so these are
prompts for work, not measurements. Ideas only: no code, art, names or icons were taken.

| Source | What it says | What we did |
| --- | --- | --- |
| [Microsoft Word](https://apps.apple.com/us/app/microsoft-word/id586447913?platform=ipad) | Someone lost two hours of work with autosave on. | AutoSave runs after a pause, at the latest about five seconds into an edit, and once more when the page is hidden or its app is left. The next visit offers the work: Open or Discard. A failed save stays on screen until one succeeds. |
| [Microsoft Word](https://apps.apple.com/us/app/microsoft-word/id586447913?platform=ipad) | Read Aloud is loved, and its play button should be simpler. | One button in the title bar of Quill, Folio and Pitch plays and pauses. The sentence is marked in the document. |
| [Microsoft PowerPoint](https://apps.apple.com/us/app/microsoft-powerpoint/id586449534) | Copy and paste moved and became hard to find. | A bar with Cut, Copy, Paste, Duplicate, Delete and Select all stays at the bottom of the screen on tablets. The ribbon stays too. |
| [Microsoft PowerPoint](https://apps.apple.com/us/app/microsoft-powerpoint/id586449534) | Turning a deck full of pictures into a PDF failed. Presenter Coach comments on pace. | PDF pages are drawn one at a time, tested with a 40-page file of photos. Rehearse times each slide and works out words a minute from the notes. It does not listen or judge. |
| [Microsoft Excel](https://apps.apple.com/us/app/microsoft-excel/id586683407?platform=ipad) | Templates for budgets and task lists lead the page, as they do for Word and PowerPoint. | 15 starter files, made as real DOCX, XLSX and PPTX. Their pictures are drawn by the editors that open them. |
| [Concepts](https://apps.apple.com/us/app/concepts/id560586497?platform=mac) | PDF import lets you pick pages and lay them out. Popups resize and remember their place. | Folio's Import pages and Pitch's Slides from PDF choose, order, turn and lay out pages. Tool windows move, resize and come back where they were left. |

## Limits

- Drafts live in this browser. Clearing its data removes them. Save downloads a file.
- Reading aloud uses the device's voices. Without one the button is off and says why.
- Folio cannot copy selected text: PdfCraft 0.23.2 does not hand it over in a browser. The edit bar works on pages and comments.
- Tally cannot copy or duplicate a chart or picture: GridCraft 0.20.0 copies cells only.
- DeckCraft's web build draws every deck in one built-in typeface. The file keeps the font names, so PowerPoint shows them.
- Pages brought into Pitch are pictures. Their text can go to the speaker notes.
- Pitch's task pane is 299 px wide on an iPad. The engine goes no narrower.

## Keeping it working

- `apps/studio-preview/verify-office-*.mjs` holds the browser checks.
- After changing a template, build the preview app and run `apps/studio-preview/render-office-templates.mjs`. A test fails while a picture is out of date.
- PDF.js 6.5.438 (Apache-2.0) reads PDFs outside the engine. It loads on first use.
