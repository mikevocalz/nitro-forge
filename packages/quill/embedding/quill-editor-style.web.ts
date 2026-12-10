/** Shared by Expo web, the studio and the standalone Quill embed. */
export const editorCss = `
.qf-studio { display:flex; flex:1; flex-direction:column; isolation:isolate; min-width:0; min-height:0; overflow:hidden; position:relative; color:var(--qf-text); background:var(--qf-well); }
.qf-studio[data-scheme="light"] { --qe-ink:#222421; --qe-surface:#f7f6f2; --qe-rule:#cccec5; --qe-muted:#60625e; }
.qf-studio[data-scheme="dark"] { --qe-ink:#f2f0e8; --qe-surface:#191b19; --qe-rule:#41453e; --qe-muted:#b6bab0; }
.qe-header,.qe-format,.qe-footer,.qe-native-bar { flex:none; background:var(--qe-surface); color:var(--qe-ink); }
.qe-header { display:flex; align-items:center; gap:16px; min-height:70px; padding:6px clamp(12px,3vw,48px); border-bottom:1px solid var(--qe-rule); }
.qe-header .qf-btn,.qe-format .qf-btn,.qe-footer .qf-btn,.qe-native-bar .qf-btn { color:inherit; }
.qe-brand { gap:9px; font:500 27px/1 Georgia,serif; letter-spacing:-.065em; }
.qe-brand.qf-btn > svg { width:30px; height:30px; }
.qe-brand span { white-space:nowrap; }
.qe-document { flex:1; min-width:0; display:grid; gap:3px; padding-left:17px; border-left:1px solid var(--qe-rule); }
.qe-document strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font:500 clamp(16px,1.45vw,22px)/1.2 Georgia,serif; }
.qe-document > span,.qe-page-count,.qe-word-count { font:500 11px/1.3 system-ui,sans-serif; color:var(--qe-muted); }
.qe-history,.qe-header-actions { display:flex; align-items:center; flex:none; }
.qe-header-actions { gap:10px; }
.qe-all,.qe-export { font-size:12px; padding-inline:10px; }
.qf .qe-export { background:var(--qe-ink); color:var(--qe-surface); }
.qf .qe-export:hover:not(:disabled) { background:var(--qe-ink); color:var(--qe-surface); opacity:.9; }
.qe-format { border-bottom:1px solid var(--qe-rule); display:flex; justify-content:safe center; align-items:center; padding:2px 8px; min-height:49px; overflow-x:auto; scrollbar-width:thin; }
.qe-format > * { flex:none; }
.qe-format form { max-width:100%; }
.qe-format .qf-field { min-width:0; flex:1; }
.qe-native-bar { min-height:46px; padding:0 12px; display:flex; gap:12px; align-items:center; justify-content:space-between; border-bottom:1px solid var(--qe-rule); }
.qe-native-bar > span { font-size:12px; color:var(--qe-muted); }
.qe-footer { border-top:1px solid var(--qe-rule); display:flex; align-items:center; justify-content:space-between; gap:8px; padding:4px clamp(10px,3vw,48px) max(4px,env(safe-area-inset-bottom)); z-index:1; }
.qe-footer .qe-dock-button { flex-direction:row; min-width:52px; padding-inline:12px; font-weight:550; gap:7px; }
.qe-footer .qf-btn[aria-expanded="true"] { background:var(--qf-selected); color:var(--qf-accent); box-shadow:none; }
.qe-panel { position:absolute; right:8px; bottom:8px; z-index:10; max-width:calc(100% - 16px); }
.qe-panel[data-panel="export"] { bottom:auto; top:8px; }
.qe-panel-close { display:flex; justify-content:flex-end; margin-top:-32px; }
.qe-panel-close button { min-width:44px; height:36px; }
.qe-panel .qf-list-btn { width:100%; }
.qe-export-options,.qe-command-groups { display:flex; flex-direction:column; }
.qe-details { border-top:1px solid var(--qf-divider); margin-top:5px; }
.qe-details summary { cursor:pointer; font-weight:550; font-size:13px; padding-block:15px; }
.qe-category { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:10px; color:var(--qf-muted); font-size:13px; }
.qe-category select { color:var(--qf-text); background:var(--qf-well); border:1px solid var(--qf-edge); border-radius:4px; font:inherit; height:44px; padding:0 10px; }
.qe-command-directory .qf-deck-group { padding:10px 0; align-items:stretch; border-bottom:1px solid var(--qf-divider); }
.qe-command-directory .qf-deck-commands { flex-wrap:wrap; }
.qe-command-directory .qf-deck-caption { order:-1; font-size:12px; font-weight:600; line-height:1.4; }
.qe-command-directory .qf-deck-divider { display:none; }
.qe-command-directory .qf-deck-menu { position:relative; inset:auto; width:100%; min-width:0; max-height:none; box-shadow:none; }
.qe-command-directory .qf-deck-commands > span:has([role=menu]) { flex-direction:column; flex-basis:100%; }
.qe-alert { position:absolute; bottom:72px; left:50%; transform:translateX(-50%); max-width:calc(100% - 16px); display:flex; align-items:center; gap:8px; padding-left:12px; background:var(--qf-surface); color:var(--qf-text); border:1px solid var(--qf-edge); border-radius:4px; font-size:13px; z-index:40; }
@media (max-width:720px) {
  .qe-header { gap:8px; min-height:57px; padding:4px 8px; }
  .qe-brand { padding-inline:2px; }
  .qe-brand > span:last-child,.qe-all > span,.qe-export > span,.qe-page-count,.qe-word-count { display:none; }
  .qe-document { padding-left:9px; gap:2px; }
  .qe-document strong { white-space:normal; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-height:1.05; }
  .qe-header-actions { gap:0; }
  .qe-all,.qe-export { padding:0; }
  .qe-footer { justify-content:center; padding-inline:2px; }
  .qe-footer .qe-dock-button { min-width:45px; width:clamp(45px,15vw,68px); height:49px; flex-direction:column; gap:2px; padding:3px 0; font-size:11px; }
  .qe-footer .qe-dock-button svg { width:19px; height:19px; }
  .qe-format { justify-content:flex-start; }
}
@media (max-width:365px) {
  .qe-history { gap:0; }
  .qe-header { gap:4px; padding-inline:4px; }
}
`;
