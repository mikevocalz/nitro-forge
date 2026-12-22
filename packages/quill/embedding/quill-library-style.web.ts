/** File library, shared by the startup, desktop and small-screen workspaces. */
export const libraryCss = `
.ql {
  --ql-ground: #f7f6f2;
  --ql-ink: #222421;
  --ql-secondary: #60625e;
  --ql-rule: #cccec5;
  --ql-paper: #fffdf6;
  --ql-brand: #4f77e8;
  --ql-serif: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  position: absolute; inset: 0; z-index: 40; overflow: auto; overscroll-behavior: contain;
  background: var(--ql-ground); color: var(--ql-ink); text-align: left; container-type: inline-size;
}
.ql[data-dropping="true"] { outline: 3px dashed var(--ql-brand); outline-offset: -6px; }
.ql[data-theme="dark"] {
  --ql-ground: #191b19; --ql-ink: #f2f0e8; --ql-secondary: #b6bab0; --ql-rule: #41453e;
}
.ql .ql-wrap { max-width: 1280px; margin-inline: auto; padding-inline: clamp(20px, 5.5%, 76px); }
.ql-header { border-bottom: 1px solid var(--ql-rule); }
.ql-mast, .ql-lockup, .ql-utilities, .ql-actions, .ql-title-row { display: flex; align-items: center; }
.ql-mast { flex-wrap: wrap; padding-block: 10px; min-height: 78px; justify-content: space-between; gap: 12px; }
.ql-lockup { gap: 10px; font: 600 34px/.95 var(--ql-serif); letter-spacing: -.045em; }
.ql-utilities { gap: 8px; flex-wrap: wrap; max-width: 100%; }
.ql-menu-trigger { display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid var(--ql-rule);
  font-size: 14px; letter-spacing: 1px; color: var(--ql-ink); }
.ql-utilities :disabled .ql-menu-trigger { opacity: .5; }
.ql-utilities :focus-visible .ql-menu-trigger { outline: 3px solid var(--ql-brand); outline-offset: 3px; }
.ql-main { padding-block: clamp(28px, 5cqw, 68px) 60px; }
.ql-title-row { justify-content: space-between; align-items: end; gap: 24px; margin-bottom: clamp(32px, 4.8cqw, 64px); }
.ql h1, .ql h2, .ql p, .ql ul { margin: 0; }
.ql h1 { font: 400 clamp(48px, 6.8cqw, 92px)/1.01 var(--ql-serif); letter-spacing: -.045em; }
.ql h2 { font-size: clamp(18px, 1.7cqw, 23px); font-weight: 600; line-height: 1.2; letter-spacing: -.035em; }
.ql-actions { flex-wrap: wrap; gap: 8px; }
.ql .ql-button { height: 44px; padding-inline: 18px; font-size: 14px; font-weight: 600; gap: 8px; }
.ql .ql-button svg { width: 17px; height: 17px; }
.ql .ql-primary { color: var(--ql-ground); background: var(--ql-ink); }
.ql .ql-secondary { color: var(--ql-ink); border: 1px solid var(--ql-rule); }
.ql .ql-button:hover:not(:disabled) { box-shadow: inset 0 0 0 2px var(--ql-brand); }
.ql .ql-button:focus-visible, .ql-template:focus-visible, .ql-recent-list button:focus-visible {
  outline: 3px solid var(--ql-brand); outline-offset: 3px;
}
.ql-block { border-top: 1px solid var(--ql-rule); padding-top: 18px; }
.ql-block > h2 { margin-bottom: 20px; }
.ql ul { list-style: none; padding: 0; }
.ql-templates { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(12px, 2cqw, 28px); }
.ql-template { display: flex; align-items: stretch; flex-direction: column; width: 100%; min-width: 0; text-align: left;
  color: inherit; font: inherit; padding: 0 0 3px; border: none; background: none; cursor: pointer; }
.ql-template:disabled { cursor: default; opacity: 1; }
.ql-template:disabled .ql-card-name { color: var(--ql-secondary); }
.ql-main > [role="status"], .ql-main > [role="alert"] { margin-bottom: 16px; }
.ql-cover { display: grid; position: relative; container-type: inline-size; place-items: end center;
  width: 100%; aspect-ratio: 1.36; overflow: hidden; isolation: isolate; }
.ql-cover-sample { background: #b8c4b9; }
.ql-cover-letter { background: #d8c5b2; }
.ql-cover-resume { background: #b6c2d7; }
.ql-cover-report { background: #c8bfce; }
.ql-sheet {
  grid-area: 1/1; display: flex; flex-direction: column; align-items: start; width: 61%; max-height: 104%;
  height: 87%; padding: 6% 6% 0; gap: 3%; margin: 0; font-family: Georgia, serif;
  font-size: 4cqw; line-height: 1.08; color: #282a27; background: var(--ql-paper);
  text-align: left; overflow: hidden; box-shadow: 0 1px 5px #1c20252b, 5px 6px 14px #1c202520;
  transform-origin: 50% 100%; transition: transform 170ms ease;
}
.ql-sheet strong { font-size: 1.9em; font-weight: 500; letter-spacing: -.06em; line-height: .95; }
.ql-sheet small { font: 500 .46em/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
.ql-sheet b { font: 650 .55em/1.1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
.ql-rule { display: block; width: 100%; min-height: 1px; background: currentColor; opacity: .55; }
.ql-lines { display: block; width: 95%; min-height: .9em; border-block: 1px solid; opacity: .42; }
.ql-handbook { background: #e7ecd8; transform: rotate(-6deg) translate(-3%, 3%); }
.ql-handbook strong { margin-block: 3% 4%; color: #213c2d; }
.ql-letter { background: #fff8ec; transform: rotate(4deg) translate(2%, 4%); }
.ql-letter strong { margin-bottom: 1%; font-size: 1.25em; }
.ql-letter em { margin-top: 4%; font-size: .75em; }
.ql-resume { background: #f4f7fd; transform: rotate(-4deg) translate(-2%, 4%); }
.ql-resume strong { font-family: "Helvetica Neue",Arial,sans-serif; font-size: 1.85em; color: #293b60; }
.ql-report { background: #453f51; color: #f3eae2; transform: rotate(5deg) translate(3%, 4%); }
.ql-report strong { font-size: 2.15em; margin-block: 2%; }
.ql-card-name { margin-top: 13px; font-size: 16px; font-weight: 600; letter-spacing: -.025em; line-height: 1.25; }
.ql-card-detail { margin-top: 4px; font-size: 13px; line-height: 1.4; color: var(--ql-secondary); }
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
@media (hover:hover) and (prefers-reduced-motion: no-preference) {
  .ql-template:hover:not(:disabled) .ql-sheet { transform: translateY(-4%) rotate(0); }
}
@container (max-width: 680px) {
  .ql .ql-wrap { padding-inline: 20px; }
  .ql-mast { min-height: 64px; }
  .ql-lockup { font-size: 29px; }
  .ql-lockup svg { width: 32px; height: 32px; }
  .ql-main { padding-top: 28px; }
  .ql-title-row { align-items: stretch; flex-direction: column; gap: 20px; margin-bottom: 28px; }
  .ql-actions { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .ql .ql-button { padding-inline: 8px; }
  .ql-templates { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 20px 12px; }
  .ql-cover { aspect-ratio: 1.5; }
  .ql-card-name { margin-top: 8px; font-size: 15px; }
  .ql-card-detail { font-size: 12px; }
  .ql-block > h2 { margin-bottom: 14px; }
  .ql-recent { margin-top: 28px; }
}
@container (max-width: 340px) {
  .ql .ql-wrap { padding-inline: 14px; }
  .ql-card-detail { display: none; }
}
`;
