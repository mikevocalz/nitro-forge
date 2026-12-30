/** File library, shared by the startup, desktop and small-screen workspaces. */
export const libraryCss = `
.ql {
  --ql-ground: #f4f5f8;
  --ql-bar: #fff;
  --ql-ink: #23242a;
  --ql-secondary: #565963;
  --ql-rule: #dadde4;
  --ql-brand: var(--qf-accent);
  position: absolute; inset: 0; z-index: 40; overflow: auto; overscroll-behavior: contain;
  background: var(--ql-ground); color: var(--ql-ink); text-align: left; container-type: inline-size;
}
.ql[data-dropping="true"] { outline: 3px dashed var(--ql-brand); outline-offset: -6px; }
.ql[data-theme="dark"] {
  --ql-ground: #17181b; --ql-bar: #28292d; --ql-ink: #f1f1f4; --ql-secondary: #b0b3bd; --ql-rule: #ffffff1f;
}
.ql .ql-wrap { max-width: 1296px; margin-inline: auto; padding-inline: 28px; }
.ql-header { background: var(--ql-bar); border-bottom: 1px solid var(--ql-rule); }
.ql-mast, .ql-lockup, .ql-utilities, .ql-actions, .ql-title-row { display: flex; align-items: center; }
.ql-mast { flex-wrap: wrap; padding-block: 4px; min-height: 52px; justify-content: space-between; gap: 12px; }
.ql-lockup { gap: 9px; font-size: 16px; font-weight: 700; letter-spacing: -.5px; }
.ql-utilities { gap: 8px; flex-wrap: wrap; max-width: 100%; }
.ql-menu-trigger { display: grid; place-items: center; width: 44px; height: 44px;
  font-size: 14px; letter-spacing: 1px; color: var(--ql-ink); }
.ql-utilities :disabled .ql-menu-trigger { opacity: .5; }
.ql-utilities :focus-visible .ql-menu-trigger { outline: 3px solid var(--ql-brand); outline-offset: 3px; }
.ql-main { padding-block: 44px 60px; }
.ql-title-row { justify-content: space-between; align-items: end; gap: 24px; margin-bottom: 32px; }
.ql h1, .ql h2, .ql p, .ql ul { margin: 0; }
.ql h1 { font-size: 36px; font-weight: 700; line-height: 1.1; letter-spacing: -1.4px; }
.ql h2 { font-size: 15px; font-weight: 650; line-height: 1.3; letter-spacing: -.3px; }
.ql-actions { flex-wrap: wrap; gap: 8px; }
.ql .ql-button { height: 44px; padding-inline: 18px; font-size: 14px; font-weight: 600; gap: 8px; }
.ql .ql-button svg { width: 17px; height: 17px; }
.ql .ql-primary { color: var(--qf-on-accent); background: var(--ql-brand); }
.ql .ql-secondary { color: var(--ql-ink); background: var(--ql-bar); box-shadow: inset 0 0 0 1px var(--ql-rule); }
.ql .ql-button:hover:not(:disabled) { box-shadow: inset 0 0 0 2px var(--ql-brand); }
.ql .ql-button:focus-visible, .ql-recent-list button:focus-visible {
  outline: 3px solid var(--ql-brand); outline-offset: 3px;
}
.ql-block { padding-top: 0; }
.ql-block > h2 { margin-bottom: 12px; }
.ql ul { list-style: none; padding: 0; }
.ql-main > [role="status"], .ql-main > [role="alert"] { margin-bottom: 16px; }
.ql-recent { margin-top: clamp(34px, 4.6cqw, 60px); }
.ql-empty, .ql-recent-list button { display: flex; gap: 12px; align-items: center; min-height: 60px; padding: 10px 0;
  font: inherit; font-size: 14px; text-align: left; color: var(--ql-secondary); }
.ql-empty svg { opacity: .8; }
.ql-recent-list li + li { border-top: 1px solid var(--ql-rule); }
.ql-recent-list button { width: 100%; border: none; background: transparent; cursor: pointer; color: var(--ql-ink); }
.ql-recent-list button span { overflow-wrap: anywhere; }
.ql-session { margin-bottom: clamp(28px, 4cqw, 48px); }
.ql-session > h2 { margin-bottom: 6px; }
.ql-session p, .ql-recent-list small { display: block; color: var(--ql-secondary); font: 400 13px/1.45 system-ui, sans-serif; }
.ql-session p { margin-top: 8px; }
.ql-recent-list small { margin-top: 2px; }
.ql-recent-list button span { min-width: 0; flex: 1; }
.ql-recent-list button svg { flex: none; }
.ql-recent-list button:hover span, .ql-recent-list button:focus-visible span { text-decoration: underline; }
.ql-file-page h1 { margin: 16px 0 32px; }
.ql-file-page { max-width: 720px; }
.ql .qf-field { min-width: 0; }
@container (max-width: 680px) {
  .ql .ql-wrap { padding-inline: 20px; }
  .ql h1 { font-size: 28px; letter-spacing: -1px; }
  .ql-main { padding-top: 28px; }
  .ql-title-row { align-items: stretch; flex-direction: column; gap: 20px; margin-bottom: 28px; }
  .ql-actions { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .ql .ql-button { padding-inline: 8px; }
  .ql-block > h2 { margin-bottom: 14px; }
  .ql-recent { margin-top: 28px; }
}
@container (max-width: 340px) {
  .ql .ql-wrap { padding-inline: 14px; }
}
`;
