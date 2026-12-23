/// <reference lib="dom" />
import { ChromeButton, Icon, type IconName } from '../../quill/embedding/quill-chrome.web';
import type { OfficeState } from './contract';

// Drawn here because no other studio needs them. 24 px, 1.6 stroke, like the shared set.
const art: Record<string, string> = {
  select: 'M6 3.5l12.5 7.2-5.6 1.5-2.6 5.3z',
  hand: 'M8 12.5V6.2a1.4 1.4 0 0 1 2.8 0V11V4.7a1.4 1.4 0 0 1 2.8 0V11V6a1.4 1.4 0 0 1 2.8 0v5.8V8.6a1.4 1.4 0 0 1 2.7 0v6.2c0 3.6-2.2 6-5.7 6-2.7 0-4.200-1.100-5.500-3.300L5 13.600c-.900-1.500.900-2.700 2-1.600z',
  editText: 'M4 8V5h11v3M9.500 5v13M7 18h5M17 11h4M19 11v8M17 19h4',
  note: 'M4.500 4.500h15v10.500l-4.500 4.500H4.500zM19.500 15H15v4.500M8 9h8M8 12.500h5',
  highlight: 'M14.500 4l5 5-8 8H7l-1-1v-4zM5 20.500h14',
  draw: 'M4 19.500l1-4.500L15.500 4.500l4 4L9 19zM13 7l4 4',
  sign: 'M4 16c3-7 6-11 7.500-10S9 15 7.500 16.500s3-3.500 4.500-3-1 3 1 3 2-1.500 3.500-1.500 1 1 2.500 1M4 20h16',
  redact: 'M4 5h16v14H4zM7.500 10h9v4h-9zM8 10.500h8M8 12h8M8 13.500h8',
  crop: 'M7 3v14h14M3 7h14v14',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  strike: 'M4 12h16M16.500 7.500C15.500 5.500 14 5 12 5c-2.500 0-4.200 1.200-4.200 3.200M7.500 16c.700 2 2.300 3 4.500 3 2.700 0 4.500-1.300 4.500-3.500',
  line: 'M5 19L19 5', arrow: 'M5 19L19 5M11 5h8v8', square: 'M4.500 6h15v12h-15z', oval: 'M12 5.500c4.500 0 8 2.900 8 6.500s-3.500 6.500-8 6.500-8-2.900-8-6.500 3.500-6.500 8-6.500z',
  cloud: 'M7 18a4 4 0 0 1-.500-7.900 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 18z',
  stamp: 'M5 20h14M6 16.500h12v-2.500c0-1.200-1-1.700-2.500-1.700-1.500 0-2-.800-1.500-2.300.600-1.700.800-2.800.800-3.500a2.800 2.800 0 0 0-5.600 0c0 .700.200 1.800.800 3.500.500 1.500 0 2.300-1.500 2.300S6 12.800 6 14z',
  eraser: 'M9 19.500L3.500 14l9.500-9.500 7 7-8 8zM8 9.500l7 7M9 19.500h11',
  header: 'M5 3h14v18H5zM8 6.500h8M8 17.500h8', watermark: 'M5 3h14v18H5zM8 15l8-6M9.500 17.500l6.500-5',
  background: 'M5 3h14v18H5zM5 14l5-4 9 7', number: 'M5 3h14v18H5zM10.500 16.500L12 15.500v4',
  attach: 'M8 12.500l6-6a3 3 0 0 1 4.300 4.300l-8 8A4.700 4.700 0 0 1 3.600 12l7.400-7.400',
  rotateLeft: 'M5 9a8 8 0 1 1-1 5M5 4v5h5', rotateRight: 'M19 9a8 8 0 1 0 1 5M19 4v5h-5',
  insert: 'M6 3h8l4 4v14H6zM12 10v7M8.500 13.500h7', extract: 'M12 3H5v18h14v-9M13 11l7-7M14.500 4H20v5.500',
  replace: 'M4 8h13l-3-3M20 16H7l3 3', reverse: 'M8 4v16l-4-4M16 20V4l4 4',
  initials: 'M4 18L8 6l4 12M5.300 14h5.400M15 18V6h3a3 3 0 0 1 0 6h-3', cross: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
  shield: 'M12 3l7.500 2.500V11c0 5-3 8-7.500 10-4.500-2-7.500-5-7.500-10V5.500zM9 12l2.200 2.200L15 10',
  lock: 'M6 10.500h12V20H6zM8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500', unlock: 'M6 10.500h12V20H6zM8.500 10.500V8a3.500 3.500 0 0 1 6.800-1.200',
  form: 'M4 5h16v5H4zM4 14h9v5H4zM17 14v5M14.500 16.500h5', checkbox: 'M5 5h14v14H5zM8.500 12l2.500 2.500 4.500-5', radio: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  dropdown: 'M4 7h16v10H4zM13.500 10.500L16 13l2.500-2.500', list: 'M5 5h14v14H5zM8 9h8M8 12h8M8 15h8', button: 'M4 8h16v8H4zM9 12h6',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16', enhance: 'M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM18.500 16.500v4M16.500 18.500h4',
  search: 'M10.500 4.500a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5', eyeOff: 'M4 4l16 16M9.500 6A9 9 0 0 1 21 12a12 12 0 0 1-2.200 3M6.500 7.500A12 12 0 0 0 3 12c2 4 5.500 6 9 6 1.400 0 2.700-.300 4-.900',
  word: 'M6 3h8l4 4v14H6zM8.500 11l1.500 6 2-5 2 5 1.500-6', slides: 'M4 5h16v11H4zM12 16v4M8.500 20h7', web: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  compress: 'M12 3v6M9 6.500l3 3 3-3M12 21v-6M9 17.500l3-3 3 3M5 12h14', archive: 'M5 8h14v12H5zM4 4h16v4H4zM10 12h4',
  single: 'M7 3h10v18H7z', twoUp: 'M3.500 5h8v14h-8zM12.500 5h8v14h-8z', continuous: 'M7 3v5h10V3M7 21v-5h10v5M7 12h10', actual: 'M4 5h16v14H4zM8 9.500l1.500-1V15M15 9.500l1.500-1V15M12 10.500v.010M12 13.500v.010',
  ruler: 'M3 8h18v8H3zM6.500 8v3M10 8v4M13.500 8v3M17 8v4', compare: 'M4 5h7v14H4zM13 5h7v14h-7M7.500 9v6', access: 'M12 4.500v.010M5 8l7 1.500L19 8M12 9.500V14M12 14l-3.500 6M12 14l3.500 6',
  color: 'M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.500-2-.700-1.500.200-2.500 1.700-2.500H17a3.500 3.500 0 0 0 3.500-3.700C20.300 7.500 16.700 3.500 12 3.500zM8 11h.010M11 7.500h.010M15.500 8.500h.010',
};
function Art({ name }: { name: string }) {
  return art[name] ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={art[name]} /></svg>
    : <Icon name={name as IconName} />;
}

/** PdfCraft command, label, icon, and the tool it leaves active. */
type Tool = readonly [id: string, label: string, icon: string, tool?: string];
const split = null;

const rail: readonly (Tool | null)[] = [
  ['view.select_tool', 'Select', 'select', 'select'], ['view.hand_tool', 'Move the page', 'hand', 'hand'], split,
  ['edit.edit_text', 'Edit text', 'editText', 'edit-text'], ['comment.freetext', 'Text box', 'textBox', 'freetext'], split,
  ['comment.note', 'Note', 'note', 'note'], ['comment.highlight', 'Highlight', 'highlight', 'highlight'], ['comment.ink', 'Draw', 'draw', 'ink'],
  split,
  ['sign.fill.signature', 'Signature', 'sign', 'fill-signature'], ['redact.mark', 'Mark for redaction', 'redact', 'redact'],
];

/** What each tab offers, most used first. */
const bands: Record<string, readonly (Tool | null)[]> = {
  Edit: [['edit.edit_text', 'Edit text', 'editText', 'edit-text'], ['edit.text', 'Add text', 'textBox', 'add-text'], ['edit.image', 'Add image', 'picture'], ['edit.link', 'Link', 'link', 'link'], split,
    ['edit.header_footer', 'Header and footer', 'header'], ['edit.watermark', 'Watermark', 'watermark'], ['edit.background', 'Background', 'background'], ['edit.bates', 'Page numbers', 'number'], split,
    ['page.crop', 'Crop', 'crop', 'crop'], ['edit.attach', 'Attach file', 'attach']],
  Comment: [['comment.note', 'Note', 'note', 'note'], ['comment.highlight', 'Highlight', 'highlight', 'highlight'], ['comment.underline', 'Underline', 'underline', 'underline'], ['comment.strikeout', 'Strike out', 'strike', 'strikeout'], ['comment.freetext', 'Text box', 'textBox', 'freetext'], split,
    ['comment.ink', 'Draw', 'draw', 'ink'], ['comment.line', 'Line', 'line', 'line'], ['comment.arrow', 'Arrow', 'arrow', 'arrow'], ['comment.square', 'Rectangle', 'square', 'square'], ['comment.circle', 'Oval', 'oval', 'circle'], ['comment.cloud', 'Cloud', 'cloud', 'cloud'], ['comment.stamp', 'Stamp', 'stamp', 'stamp'], split,
    ['panel.comments', 'Comments', 'comment', 'panel:Comments']],
  Organize: [['page.organize', 'Page grid', 'docs', 'organize'], split, ['page.rotate_ccw', 'Rotate left', 'rotateLeft'], ['page.rotate', 'Rotate right', 'rotateRight'], ['page.insert_blank', 'Blank page', 'plus'], ['page.insert', 'Insert file', 'insert'], ['page.duplicate', 'Duplicate', 'duplicate'], ['page.delete', 'Delete', 'trash'], split,
    ['page.extract', 'Extract', 'extract'], ['page.replace', 'Replace', 'replace'], ['page.split', 'Split', 'split'], ['page.reverse', 'Reverse order', 'reverse'], ['page.combine', 'Combine files', 'copy']],
  Sign: [['sign.fill.signature', 'Signature', 'sign', 'fill-signature'], ['sign.fill.initials', 'Initials', 'initials', 'fill-initials'], split,
    ['sign.fill.text', 'Text', 'textBox', 'fill-text'], ['sign.fill.date', 'Date', 'date', 'fill-date'], ['sign.fill.check', 'Check', 'check', 'fill-check'], ['sign.fill.cross', 'Cross', 'cross', 'fill-cross'], split,
    ['sign.validate', 'Check signatures', 'shield']],
  Forms: [['form.prepare', 'Prepare form', 'form'], ['form.detect', 'Find fields', 'enhance'], split, ['form.add.text', 'Text field', 'textBox', 'field-text'], ['form.add.checkbox', 'Checkbox', 'checkbox', 'field-checkbox'], ['form.add.radio', 'Choice', 'radio', 'field-radio'], ['form.add.combo', 'Dropdown', 'dropdown', 'field-combo'], ['form.add.list', 'List', 'list', 'field-list'], ['form.add.date', 'Date', 'date', 'field-date'], ['form.add.signature', 'Signature', 'sign', 'field-signature'], ['form.add.button', 'Button', 'button', 'field-button'], split,
    ['form.clear', 'Clear form', 'eraser'], ['form.flatten', 'Flatten', 'compress']],
  'Scan & OCR': [['ocr.recognize', 'Recognize text', 'scan'], ['ocr.correct', 'Correct text', 'editText'], ['ocr.enhance', 'Clean up scan', 'enhance'], ['ocr.enhance_camera', 'Clean up photo', 'picture']],
  Protect: [['protect.password', 'Password', 'lock'], ['protect.remove', 'Remove password', 'unlock'], split, ['protect.remove_hidden', 'Remove hidden info', 'eyeOff'], ['protect.properties', 'Security details', 'shield']],
  Redact: [['redact.mark', 'Mark', 'redact', 'redact'], ['redact.pages', 'Mark pages', 'docs'], ['redact.search', 'Find and mark', 'search'], split, ['redact.apply', 'Apply', 'check'], ['redact.clear', 'Clear marks', 'eraser'], split, ['redact.sanitize', 'Remove hidden info', 'eyeOff'], ['redact.properties', 'Mark style', 'options']],
  Convert: [['export.docx', 'Word', 'word'], ['export.pptx', 'PowerPoint', 'slides'], ['export.image', 'Images', 'picture'], ['export.html', 'Web page', 'web'], ['export.text', 'Plain text', 'type'], split, ['optimize.reduce', 'Smaller file', 'compress'], ['standards.pdfa', 'Archive (PDF/A)', 'archive'], split, ['create.images', 'PDF from images', 'insert']],
  View: [['view.layout.single', 'Single page', 'single'], ['view.layout.two_up', 'Two pages', 'twoUp'], ['view.continuous', 'Scroll', 'continuous'], split, ['view.fit_one_page', 'Whole page', 'page'], ['view.zoom.fit_width', 'Fit width', 'fitWidth'], ['view.zoom.actual_size', 'Actual size', 'actual'], split,
    ['view.rotate.cw', 'Rotate view', 'rotateRight'], ['view.rulers', 'Rulers', 'ruler'], split, ['panel.pages', 'Thumbnails', 'docs', 'panel:Pages'], ['panel.bookmarks', 'Bookmarks', 'review', 'panel:Bookmarks'], ['panel.comments', 'Comments', 'comment', 'panel:Comments'], ['panel.attachments', 'Attachments', 'attach', 'panel:Attachments'], split, ['edit.find', 'Find', 'search'], ['doc.compare', 'Compare', 'compare'], ['a11y.check', 'Accessibility', 'access']],
};

type Props = { state: OfficeState; busy: boolean; run(id: string): void };
const active = (state: OfficeState, tool?: string) => !!tool && (tool.startsWith('panel:') ? state.pdf?.side === tool.slice(6) : tool === 'organize' ? !!state.pdf?.organize : !state.pdf?.organize && state.pdf?.tool === tool);

/** The tools of the open tab, with the page and zoom at the end. */
export function FolioBand({ state, busy, run, extra }: Props & { extra?: { label: string; icon: string; run(): void }[] }) {
  const pdf = state.pdf!;
  return <div className="fo-band">
    <div className="fo-tools" role="toolbar" aria-label={state.tab + ' tools'}>
      {extra?.map(e => <ChromeButton key={e.label} label={e.label} disabled={busy} onPress={e.run}><Art name={e.icon} />{e.label}</ChromeButton>)}
      {(bands[state.tab] ?? []).map((t, i) => t ? <ChromeButton key={t[0]} label={t[1]} pressed={t[3] ? active(state, t[3]) : undefined}
        disabled={busy || pdf.off.includes(t[0])} onPress={() => run(active(state, t[3]) && t[3] !== 'organize' && !t[3]!.startsWith('panel:') ? 'view.select_tool' : t[0])}><Art name={t[2]} />{t[1]}</ChromeButton> : <i key={i} aria-hidden="true" />)}
    </div>
    <div className="fo-page" role="group" aria-label="Page and zoom">
      <ChromeButton label="Previous page" icon="chevronLeft" disabled={busy || pdf.page <= 1} onPress={() => run('view.previous_page')} />
      <span>{pdf.page} / {pdf.pages}</span>
      <ChromeButton label="Next page" icon="chevronRight" disabled={busy || pdf.page >= pdf.pages} onPress={() => run('view.next_page')} />
      <ChromeButton label="Zoom out" icon="minus" disabled={busy} onPress={() => run('view.zoom.out')} />
      <ChromeButton label="Fit width" title={`${pdf.zoom}%. Press to fit the page to the window.`} disabled={busy} onPress={() => run('view.zoom.fit_width')}>{pdf.zoom}%</ChromeButton>
      <ChromeButton label="Zoom in" icon="plus" disabled={busy} onPress={() => run('view.zoom.in')} />
    </div>
  </div>;
}

/** The tools people reach for on any tab, where Prism keeps its own. */
export function FolioRail({ state, busy, run, styles, onStyles }: Props & { styles: boolean; onStyles(): void }) {
  return <div className="fo-rail" role="toolbar" aria-label="Tools" aria-orientation="vertical">
    {rail.map((t, i) => t ? <ChromeButton key={t[0]} label={t[1]} pressed={active(state, t[3])} disabled={busy || state.pdf!.off.includes(t[0])} onPress={() => run(t[0])}><Art name={t[2]} /></ChromeButton>
      : <i key={i} aria-hidden="true" />)}
    <i aria-hidden="true" />
    <ChromeButton label="Color and line" title="Show the color, line and opacity of the tool in use" pressed={styles} disabled={busy} onPress={onStyles}><Art name="color" /></ChromeButton>
  </div>;
}

const sides: Record<string, string> = { Pages: 'Thumbnails' };
/** Covers PdfCraft's own title row, where the title runs into its close button. */
export function FolioSide({ state, busy, run }: Props) {
  const { side, width } = state.pdf!;
  if (!side || !width) return null;
  const name = sides[side] ?? side;
  return <div className="fo-side" style={{ width }}><h2>{name}</h2><ChromeButton label={'Close ' + name.toLowerCase()} icon="close" disabled={busy} onPress={() => run('panel.' + side.toLowerCase())} /></div>;
}

export const folioCss = `
.fo-side { position:absolute; top:0; right:0; display:flex; align-items:center; justify-content:space-between; height:33px; padding:0 4px 0 12px; background:var(--qd-panel); border-bottom:1px solid var(--qd-line); }
.fo-side h2 { margin:0; font-size:13px; font-weight:650; color:#fff; }
.fo-side .qf-btn { width:30px; min-width:30px; height:30px; padding:0; }
.fo-side .qf-btn svg { width:17px; height:17px; }
.fo-band { display:flex; align-items:center; gap:8px; height:44px; padding:0 8px; background:var(--qr-top); border-bottom:1px solid var(--qd-line); }
.fo-tools { flex:1; min-width:0; display:flex; align-items:center; gap:2px; overflow-x:auto; scrollbar-width:none; overscroll-behavior-x:contain; mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent); padding-right:20px; }
.fo-tools .qf-btn { flex:none; height:34px; padding:0 9px; gap:7px; font-size:13px; font-weight:500; color:var(--qd-text); white-space:nowrap; }
.fo-band .qf-btn svg { width:17px; height:17px; }
.fo-tools > i { flex:none; width:1px; height:20px; margin:0 5px; background:#ffffff1f; }
.fo-page { flex:none; display:flex; align-items:center; font-size:13px; font-variant-numeric:tabular-nums; color:var(--qd-text); border-left:1px solid #ffffff1f; padding-left:6px; }
.fo-page span { min-width:44px; text-align:center; white-space:nowrap; }
.fo-page .qf-btn { height:34px; min-width:32px; padding:0 4px; font-size:13px; }
.fo-page .qf-btn[aria-label="Fit width"] { min-width:52px; }
.fo-work { flex:1; min-height:0; display:flex; }
.fo-rail { flex:none; align-self:flex-start; display:flex; flex-direction:column; align-items:center; gap:2px; width:44px; max-height:calc(100% - 16px); margin:8px 0 8px 8px; padding:4px; overflow:hidden auto; scrollbar-width:none;
  background:var(--qd-panel); border-radius:var(--radius-md); box-shadow:inset 0 1px #ffffff0f,0 1px 2px #0006,0 8px 24px -10px #000a; }
.fo-rail .qf-btn { flex:none; width:36px; min-width:0; height:36px; padding:0; color:var(--qd-text); }
.fo-rail .qf-btn svg { width:19px; height:19px; }
.fo-rail > i { flex:none; width:24px; height:1px; margin:3px 0; background:#ffffff1f; }
.nf-office :is(.fo-band,.fo-rail) .qf-btn[aria-pressed=true] { background:color-mix(in srgb,var(--qs-color) 17%,#1c1d20); color:var(--qs-color); box-shadow:none; }
.nf-office :is(.fo-band,.fo-rail) .qf-btn:disabled { opacity:.38; }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .fo-band { height:56px; }
  .fo-tools .qf-btn,.fo-page .qf-btn { height:44px; min-width:44px; font-size:15px; }
  .fo-band .qf-btn svg { width:21px; height:21px; }
  .fo-side { height:42px; padding-left:16px; }
  .fo-side h2 { font-size:15px; }
  .fo-side .qf-btn { width:44px; min-width:44px; height:42px; }
  .fo-page { font-size:15px; }
  .fo-rail { width:56px; margin:12px 0 12px 12px; padding:6px; max-height:calc(100% - 24px); }
  .fo-rail { gap:0; }
  .fo-rail .qf-btn { width:44px; height:44px; }
  .fo-rail > i { margin:2px 0; }
  .fo-rail .qf-btn svg { width:22px; height:22px; }
}
@container (max-width:640px) {
  .fo-rail { display:none; }
  .fo-page .qf-btn:is([aria-label="Zoom in"],[aria-label="Zoom out"]) { display:none; }
}
`;
