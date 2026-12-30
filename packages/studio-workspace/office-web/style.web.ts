import { accentVar } from '../src/brand-context';

export const officeCss = `
.nf-office.qd-theme.qr-mode[data-studio=tally] { --qs-color:${accentVar('tally')}; --qr-band:#28292d; --qr-desk:#17181b; }
.nf-office.qd-theme.qr-mode[data-studio=pitch] { --qs-color:${accentVar('pitch')}; --qr-band:#28292d; --qr-desk:#17181b; }
.nf-office.qd-theme.qr-mode[data-studio=folio] { --qs-color:${accentVar('folio')}; --qr-band:#28292d; --qr-desk:#17181b; }
.nf-office { display:flex; flex-direction:column; flex:1; min-width:0; min-height:0; width:100%; height:100%; background:var(--qr-desk); container-type:inline-size; }
.nf-office .qr-header[inert] { display:none; }
.nf-office .qr-title { gap:10px; }
.nf-office .qr-tabs { overflow:hidden; }
.nf-office .qr-tabs [role=tablist] { overscroll-behavior-x:contain; }
.nf-office .qr-actions .nf-present { padding:0 11px; background:var(--qr-edge); font-weight:600; }
.nf-office .nf-stage { flex:1; min-height:0; overflow:hidden; position:relative; }
.nf-office iframe { position:absolute; top:calc(-1 * var(--trim)); height:calc((100% + var(--trim)) / var(--magnify,1)); border:0; width:calc((100% + var(--crop,0px)) / var(--magnify,1)); left:0; transform:scale(var(--magnify,1)); transform-origin:0 0; }
.nf-office .nf-loading { position:absolute; inset:0; display:grid; place-items:center; background:var(--qr-top); font-size:14px; }
.nf-office [role=alert] { display:flex; align-items:center; gap:10px; font-size:13px; background:#482629; color:#ffdddc; padding:0 12px; }
.nf-office .nf-stage [role=alert] { position:absolute; top:0; right:0; max-width:100%; }
.nf-office dialog { margin:auto; padding:0; width:min(460px,95%); max-height:92dvh; border:1px solid var(--qr-edge);
  box-shadow:0 15px 60px #0009; color:var(--qd-text); background:var(--qd-panel); color-scheme:dark; }
.nf-office dialog.nf-wide { width:min(820px,95%); }
.nf-office dialog.nf-wide .nf-templates { padding:10px 2px 6px; }
.nf-office dialog::backdrop { background:#0e0f124d; }
.nf-office dialog section { display:flex; flex-direction:column; padding:10px 16px 16px; font-size:13px; }
.nf-office .nf-row { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.nf-office dialog h2 { font-size:17px; font-weight:600; margin:0; }
.nf-office dialog h3 { font-size:14px; font-weight:600; margin:16px 0 4px; }
.nf-office dialog p { font-size:12px; color:var(--qd-muted); line-height:1.5; margin:6px 0; }
.nf-office dialog .qf-btn { height:39px; padding:0 8px; font-size:13px; }
.nf-office dialog .qf-btn svg { width:17px; height:17px; }
.nf-office dialog .qf-btn:focus-visible { outline-color:var(--qs-color); outline-offset:-2px; }
.nf-office dialog input { outline:none; border:1px solid var(--qs-color); font-size:14px; background:var(--qd-well); padding:11px; color:var(--qd-text); }
.nf-office .nf-file { display:grid; grid-template-columns:1fr 1fr; margin:4px 0 10px; gap:4px; }
.nf-office .nf-file .qf-btn { background:var(--qr-top); justify-content:flex-start; }
.nf-office .nf-file .qf-btn:hover { background:var(--qr-edge); }
.nf-office dialog .nf-example { background:var(--qd-active); color:var(--qs-color); }
.nf-office .nf-list { overflow:auto; max-height:44dvh; margin-top:8px; scrollbar-width:thin; overscroll-behavior:contain; }
.nf-office .nf-list .qf-btn { width:100%; justify-content:flex-start; text-align:left; }
.nf-office .nf-list .nf-row .qf-btn { width:auto; color:var(--qd-muted); }
.nf-office dialog small { margin-left:auto; font-size:11px; color:var(--qd-muted); }
.nf-office .nf-form { display:grid; gap:10px; margin-top:8px; }
.nf-office .nf-form label { display:grid; gap:5px; font-size:12px; color:var(--qd-muted); }
.nf-office .nf-form input { width:100%; min-width:0; border-color:var(--qr-edge); padding:9px 10px; }
.nf-office .nf-form input:focus-visible { border-color:var(--qs-color); }
.nf-office .nf-form .nf-check { display:flex; align-items:center; gap:9px; min-height:32px; font-size:13px; color:var(--qd-text); }
.nf-office .nf-form .nf-check input { width:17px; height:17px; margin:0; padding:0; flex:none; accent-color:var(--qs-color); }
.nf-office .nf-form .nf-choice { display:flex; flex-wrap:wrap; gap:4px 20px; border:0; margin:0; padding:0; }
.nf-office .nf-form legend { font-size:12px; color:var(--qd-muted); padding:0; }
.nf-office .nf-form p { margin:0; }
.nf-office .nf-form [role=alert] { padding:9px 12px; line-height:1.45; }
.nf-office dialog .nf-primary { justify-content:center; background:var(--qs-color); color:#1b1b1d; font-weight:600; }
.nf-office dialog .nf-primary:hover:not(:disabled) { background:color-mix(in srgb,var(--qs-color) 88%,white); color:#1b1b1d; }
.nf-office dialog .nf-primary:disabled { opacity:.5; }
.nf-office .nf-form .nf-steps { display:grid; gap:7px; }
.nf-office .nf-chips { display:flex; flex-wrap:wrap; gap:6px; }
.nf-office .nf-chips span { display:flex; background:var(--qr-top); }
.nf-office .nf-jobs { display:grid; gap:2px; margin:0; padding:0; max-height:24dvh; overflow:auto; list-style:none; font-size:12px; }
.nf-office .nf-jobs li { display:flex; justify-content:space-between; gap:12px; padding:7px 0; }
.nf-office .nf-jobs span { color:var(--qd-muted); text-align:right; }
.nf-office .nf-jobs [data-state=failed] span { color:#ffb4b0; }
.nf-office .nf-slide-nav { display:none; }
.nf-office [data-busy=true] .qr-tabs { cursor:progress; }
/* The shared ribbon drops later icons to save room. Folio's tabs fit with all of them. */
@container (min-width:1101px) {
  .nf-office[data-studio=folio] .qr-tabs [role=tab]:nth-child(n):not([aria-current=x]) > [aria-hidden=true] { display:flex; }
}
@container (max-width:640px) {
  /* DeckCraft's desktop thumbnail column has a 150px minimum. Keep the entire
     editing area available, with the ribbon and filmstrip one tap away. */
  .nf-office .nf-slide-nav { display:flex; align-items:center; justify-content:space-between; font-size:12px;
    background:var(--qr-top); padding:3px 5px; color:var(--qd-muted); }
  .nf-office .nf-slide-nav .qf-btn { font-size:12px; height:36px; padding:0 8px; }
  .nf-office .nf-slide-nav .qf-btn svg { width:17px; }
  .nf-office .nf-stage[data-focus=true] iframe {
    left:calc(-1 * var(--inset)); width:calc(100% + var(--inset)); top:calc(-1 * var(--toolbar));
    height:calc(100% + var(--toolbar) + 28px);
  }
}
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-office .qr-actions .nf-present { font-size:0; gap:0; padding:0; background:none; }
  .nf-office .qr-actions .qr-divider { display:none; }
}
@container (max-width:870px) {
  .nf-office .qr-title { padding:0 4px; gap:3px; }
  .nf-office .qr-divider,.nf-office .qr-brand span,.nf-office .qr-name strong { display:none; }
  .nf-office .qr-actions .qr-export,.nf-office .qr-actions .nf-present { font-size:0; gap:0; padding:0; }
}
@container (max-width:640px) {
  .nf-office .qr-title { grid-template-columns:auto auto; height:auto; padding:3px; }
  .nf-office .qr-name { grid-column:1/-1; grid-row:2; height:20px; font-size:11px; }
  .nf-office .qr-name strong { display:inline; }
  .nf-office .qr-name { flex-direction:row; justify-content:center; gap:8px; }
  .nf-office .qr-actions .qf-btn { padding:0; min-width:32px; }
  .nf-office .qr-actions .qr-auto { font-size:0; gap:0; }
  .nf-office .qr-actions .qr-search { padding:0; }
  .nf-office .qr-tabs { padding:3px; }
  .nf-office .qr-tabs [role=tablist] { scrollbar-width:none; }
}
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-office dialog h2 { font-size:17px; }
  .nf-office dialog h3 { font-size:15px; }
  .nf-office dialog p { font-size:13px; }
  .nf-office dialog small { font-size:13px; }
  .nf-office dialog .qf-btn { height:44px; min-width:44px; font-size:15px; }
  .nf-office dialog .qf-btn svg { width:21px; height:21px; }
  .nf-office dialog input:not([type=checkbox],[type=radio]) { min-height:44px; font-size:16px; }
  .nf-office .nf-form label,.nf-office .nf-form legend { font-size:13px; }
  .nf-office .nf-form .nf-check { min-height:44px; font-size:15px; }
  .nf-office .nf-form .nf-check input { width:22px; height:22px; }
}
@container (max-width:374px) {
  .nf-office .qr-actions .qr-brand,.nf-office .qr-actions [aria-label="Version history"] { display:none; }
}
`;
