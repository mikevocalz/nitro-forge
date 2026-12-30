# Folio compared with Acrobat Pro

Reviewed December 23, 2026: web Folio on PdfCraft 0.23.2, next to Adobe Acrobat on macOS. Acrobat was read from its menus and tool list only. No Adobe code, artwork or wording is used.

- **Tested**: Forge ran it in Folio and read the resulting PDF with other software, or a browser test does.
- **Included**: PdfCraft ships it and it opens in Folio. Forge has not tested the result.
- **Partial**: it works with the limits given.
- **Missing**: Folio does not do it. No button claims it does.

## The five priorities

| Capability | State | What was checked | Limits |
| --- | --- | --- | --- |
| Edit existing text | Tested | A line changed inside the PDF and kept its font. The old text is gone after a redaction save. | PdfCraft calls this fragile on complex files: subset fonts missing a letter, right-to-left text, rotated text and lists. |
| Text recognition | Tested | A scanned page with no text gained 20 of 20 words. The scan image did not change. | Clean English scan only. PdfCraft reads unaccented Latin letters. No table reconstruction. |
| Permanent redaction | Tested | The secret is in no stream, plain or hex, and no earlier revision remains. | Version history in the browser keeps older copies until deleted. Folio says so. |
| Forms | Tested | A text field and checkbox were added, filled and read back by pdf-lib. | XFA forms are partial. Batch refuses them. |
| Certificate signatures | Tested | Two signers on plain and compressed PDFs. Poppler reports both valid. Changing one byte breaks them. | RSA IDs from a file or made in Folio. No timestamp server, revocation check, smart card or signature requests. |
| Batch | Tested | Several files at once: recognition, watermark, page numbers, flatten, clean details, combine, rename. Signed and locked files are refused by name. | Runs in the open tab. Redaction, protection and format conversion are not batch steps yet. |

PdfCraft's browser build shows certificate dialogs but cannot create or read an ID, and its Action Wizard runs only on the open file. Folio supplies both of those itself (`packages/studio-workspace/office-web/pdf`).

## Everything else

| Acrobat area | Folio | Notes |
| --- | --- | --- |
| Organize pages | Included | Insert, delete, extract, split, replace, crop, rotate, reorder, duplicate, labels, page boxes. Rotate is tested. |
| Comments and review | Included | Notes, highlights, drawing, shapes, stamps, comment list. No shared review. |
| Headers, watermarks, backgrounds, Bates numbers | Included | |
| Protect | Included | Passwords and permissions. No certificate encryption. |
| Sanitize and remove hidden information | Included | |
| Compare files | Included | No comparison of scans or page ranges. |
| Accessibility | Partial | Checker, tags, automatic tagging, alternative text. |
| Export Word, PowerPoint, HTML, RTF, text, images | Partial | PdfCraft rates Office fidelity as weak. |
| Export Excel | Missing | |
| Create from Office files | Partial | Basic. |
| PDF/A | Partial | Levels 2b and 3b. |
| PDF/X, PDF/E, PDF/UA validation, Preflight | Missing | |
| Print production | Partial | Printer marks, colour conversion, hairlines. |
| Optimize and reduce size | Included | No linearization. |
| JavaScript forms | Partial | Runs in PdfCraft's sandbox. |
| Measure, layers, attachments, bookmarks | Included | |
| PDF portfolios, search index, rich media, custom tools | Missing | |
| Request signatures, reminders, tracking | Missing | Needs a server, accounts and email. |
| Shared review and permissions | Missing | Needs a server and accounts. |
| AI: ask, summarize, compare, spaces | Missing | Needs a model provider. |
| iPhone, iPad and Android apps | Partial | The native editor still uses the Forge PDF engine. PdfCraft runs in web Folio, including Safari on iPad, which has not been tested on a device. |

For scale, PdfCraft's own checklist lists 474 Acrobat features as shipped, 132 partial and 232 planned: [acrobat-features.toml](https://github.com/storytold/pdfcraft/blob/v0.23.2/parity/acrobat-features.toml). Its gap list is [gaps.md](https://github.com/storytold/pdfcraft/blob/v0.23.2/docs/gaps.md). PdfCraft describes itself as alpha.

## Build order

1. Test editing, recognition and conversion on real files: contracts, forms, messy scans, tables.
2. More batch steps: redact a word list, protect, convert. Then PDF/A in a batch.
3. AI workspace: ask one or many PDFs, with each answer linked to its page and passage. Suggested edits stay suggestions until accepted.
4. Timestamps and revocation checks for signatures.
5. Excel export and table extraction.
6. Preflight, PDF/X and PDF/UA checks.
7. Signature requests and shared review, once there is a server for them.
8. PdfCraft on iPad and Android in place of the current native engine.

Acrobat references: [Acrobat Pro](https://www.adobe.com/acrobat/acrobat-pro.html), [plan comparison](https://www.adobe.com/acrobat/pricing/compare-versions.html), [desktop help](https://helpx.adobe.com/acrobat/desktop.html).
