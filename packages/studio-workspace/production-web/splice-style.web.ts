export const spliceCss = `
.sp .sp-modes {min-width:0;max-width:100%;overflow-x:auto;scrollbar-width:none}
.sp .sp-inspect .sp-modes {width:max-content}
.sp .sp-inspect {width:280px}
.sp .sp-list {width:264px}
.sp .nf-body .nf-panel {padding:0 12px 12px}
.sp .sp-inspect p {font-size:12px;color:var(--nf-muted);margin:10px 0}
.sp-looks {display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:16px}
.sp-looks .qf-btn {background:var(--nf-well)}
.sp-looks [aria-pressed=true] {box-shadow:inset 0 0 0 1px var(--accent);color:var(--accent)}
.sp-reel>div {position:relative}
.sp .sp-marker {position:absolute;top:8px;transform:translateX(-50%) rotate(45deg);background:#edc4ff;width:8px;height:8px;pointer-events:none;box-shadow:0 0 0 1px #20172b}
.sp .sp-inspect .sp-add {margin-top:6px}
@media(max-width:1050px){
.sp .sp-head-modes {order:9;flex-basis:100%;min-width:0;display:flex;justify-content:safe center}
.sp .nf-head {flex-wrap:wrap;gap:2px;padding-block:6px}
}
@media(max-width:860px) and (min-height:501px) {
.sp .nf-body {flex-direction:column}
.sp .nf-body .sp-inspect {position:static;width:100%;height:53%;padding:10px 12px}
.sp .sp-shot {max-height:60px}
.sp .nf-head small {max-width:82px}
}
@media(max-height:500px){
.sp .nf-head {flex-wrap:nowrap;overflow-x:auto}
.sp .sp-head-modes {order:0;flex:none}
}
.sp-progress {background:var(--qf-selected);border-radius:var(--radius-md);margin:8px 8px 0;padding:5px 15px;display:flex;align-items:center;justify-content:space-between}
.sp .sp-play:hover:enabled,.sp .sp-add:hover:enabled{background:color-mix(in srgb,var(--accent) 84%,white)}
.sp-lane {position:relative;margin-top:4px;background:#1d4a40;border-radius:var(--radius-sm);overflow:hidden;height:44px}
.sp .sp-lane .sp-edit-track {position:absolute;inset:0;width:100%;min-width:0;overflow:hidden;justify-content:flex-start;height:44px;background:transparent;color:white;min-height:0;padding:0}
.sp .sp-lane .sp-edit-track:hover{background:#ffffff16}
.sp .sp-lane [aria-label="Audio waveform"] {display:flex;flex-direction:row;width:100%}
.sp .sp-lane [aria-label="Audio waveform"] > div > div {width:75%;align-self:center;background:#5de5b5}
.sp-lane span{position:relative;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#0b2d28cf;padding:2px 7px;font-size:11px}
.sp .sp-mix h3{margin-top:10px}
.sp .sp-mix .nf-group{margin-bottom:16px}
.sp small { color:var(--nf-muted); font-size:12px; }
.sp .sp-add,.sp .sp-play { background:var(--accent); color:var(--qf-on-accent); font-weight:650 }
.sp .nf-panel { padding:12px }
.sp-versions {width:min(490px,94%);max-height:80dvh;overflow:auto;color:inherit;background:var(--nf-panel);border:1px solid var(--nf-line);border-radius:var(--radius-sm);white-space:normal}
.sp-versions::backdrop {background:#080a10bd}
.sp-versions :is(header,section) {display:flex;gap:6px;align-items:center;justify-content:space-between}
.sp-versions section {border-top:1px solid var(--nf-line);padding:9px 0}
.sp-versions section div {min-width:0;flex:1;overflow-wrap:anywhere}
.sp-versions small {display:block}
.sp-versions p {color:var(--nf-muted)}
.sp .sp-log label {display:flex;gap:8px;align-items:center;overflow-wrap:anywhere;margin:0;min-height:36px}
.sp .sp-log section label:first-child {flex:1;min-width:0;display:block}
.sp .sp-log input[type=checkbox] {width:16px;flex:none;margin:0;accent-color:var(--accent)}
.sp .sp-log-list {max-height:24dvh;overflow:auto;margin:8px 0}
.sp-list .qf-btn { width:100%;justify-content:flex-start;height:auto; padding:6px;gap:10px;margin-bottom:2px }
.sp-list .qf-btn span { text-align:left;overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.sp h3 small {font-weight:500;margin-left:4px}
.sp-heads em {font-style:normal;font-weight:500}
.sp-list .qf-btn small { display:block;margin-top:3px;font:11px var(--nf-mono) }
.sp-list :is(video,canvas) { width:43%;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-sm) }
.sp .nf-stage {display:flex;align-items:center;justify-content:center;background:var(--nf-edge);container-type:size}
.sp-view {width:min(100cqw, calc(var(--ratio) * 100cqh));aspect-ratio:var(--ratio);position:relative;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overflow:hidden;container-type:inline-size;background:black}
.sp-view>div,.sp-view :is(canvas,video){display:block;width:100%;height:100%;object-fit:contain}
.sp-view>span {position:absolute;inset:0;display:grid;place-items:center;white-space:pre;overflow:hidden;font:600 5.2cqw system-ui;color:white;text-shadow:0 2px 22px #30173255}
.sp fieldset {border:0; margin:0; padding:0;min-width:0}
.sp label:not(:has(> input[type=range])) {display:block;font-size:12px;margin-bottom:10px;color:var(--nf-muted)}
.sp label input:not([type=range]) { display:block;width:100%;margin:6px 0 0; }
.sp label input[type=text] { border:1px solid #70737d; background:var(--nf-well);color:white;height:34px;padding:0 10px;border-radius:var(--radius-sm) }
.sp-transport {display:grid;grid-template-columns:1fr auto 1fr;align-items:center;flex:none;padding:6px 10px;margin:0 8px;background:var(--nf-panel);border-radius:var(--radius-md) var(--radius-md) 0 0;box-shadow:inset 0 1px #ffffff0f;border-bottom:1px solid var(--nf-edge)}
.sp-transport>div {display:flex;align-items:center;gap:2px}
.sp-transport>small {justify-self:end;font-family:var(--nf-mono)}
.sp .sp-play {min-width:44px;margin:0 3px}
.sp time {color:#fff;font:600 15px var(--nf-mono);letter-spacing:-.2px}
.sp time small {font-weight:400}
.sp-tracks {display:grid;grid-template-columns:96px minmax(0,1fr);flex:none;margin:0 8px 8px;padding:0 14px 12px 0;background:var(--nf-well);border-radius:0 0 var(--radius-md) var(--radius-md);box-shadow:var(--nf-raise)}
.sp-heads {display:flex;flex-direction:column;padding-top:30px;gap:4px;font-size:11px;font-weight:600;color:var(--nf-muted)}
.sp-heads span {display:flex;align-items:center;gap:7px;padding-left:12px;height:44px}
.sp-heads .sp-v1 {height:var(--reel)}
.sp-heads span:has(+ .sp-v1) {height:var(--cues)}
.sp-tracks {--cues:32px}
.sp-heads b {display:grid;place-items:center;width:24px;height:20px;border-radius:var(--radius-sm);background:#ffffff14;color:#fff;font-size:11px}
.sp-tracks,.sp-reel {--reel:clamp(60px,10vh,96px)}
.sp-line {position:relative;min-width:0}
.sp-line>input {position:absolute;inset:0 -7px auto;z-index:2;width:calc(100% + 14px);height:28px;margin:0;opacity:0;cursor:ew-resize!important}
.sp-line>input:focus-visible + .sp-ruler {outline:2px solid var(--accent)}
.sp-ruler {position:relative;overflow:hidden;height:28px;margin-bottom:2px;font:11px var(--nf-mono);color:var(--nf-muted);background:repeating-linear-gradient(90deg,#ffffff38 0 1px,transparent 1px var(--tick)) left bottom/100% 5px no-repeat}
.sp-ruler span {position:absolute;top:0;bottom:0;padding:5px 0 0 5px;border-left:1px solid #ffffff4d;white-space:nowrap}
.sp-reel {display:flex}
.sp-reel>div {min-width:0;padding-right:2px}
.sp .sp-reel .sp-shot {display:block;min-width:0;position:relative;overflow:hidden;padding:0;width:100%;height:var(--reel);background:var(--nf-well);text-align:left}
.sp .sp-reel .sp-shot[aria-pressed=true]::before {content:'';position:absolute;inset:0;z-index:1;border:2px solid var(--accent);border-radius:inherit}
.sp-shot :is(video,canvas) {width:100%;height:calc(100% - 20px);object-fit:cover;object-position:50% 42%;display:block}
.sp-shot span {display:block;height:20px;padding:0 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f1f1f4;background:var(--nf-panel);font-size:11px;line-height:20px;font-weight:600}
.sp-shot[aria-pressed=true] span {background:var(--qf-selected);color:var(--accent)}
.sp-line>i {position:absolute;top:8px;bottom:-6px;width:0;border-left:2px solid #fff;margin-left:-1px;pointer-events:none;z-index:3;filter:drop-shadow(0 0 2px #000a)}
.sp-line>i::before {content:'';position:absolute;top:0;left:-7px;border:6px solid transparent;border-top:8px solid #fff;border-bottom:0}
.sp [role=alert]{padding:4px 12px;background:#692a3a}
/* Panel title: one row that stays put, with Close at the right. */
.sp .sp-panel-head {position:sticky;top:0;z-index:4;display:flex;align-items:center;justify-content:space-between;gap:8px;height:40px;margin:0 -12px 8px;padding:0 4px 0 12px;background:var(--nf-panel)}
.sp .sp-panel-head h3 {margin:0!important;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp .sp-list .sp-panel-head .qf-btn {width:34px;height:34px;margin:0;padding:0;justify-content:center}
.sp .sp-panel-head small {margin-left:8px;font:500 12px var(--nf-mono)}
.sp .sp-inspect :is(fieldset,.sp-caps,.sm-panel)>.qf-btn {display:flex;width:100%;margin-bottom:8px;background:var(--nf-well)}
.sp .sp-inspect select {height:34px}

/* Captions */
.sp-cues {position:relative;height:var(--cues);margin-bottom:4px;background:#ffffff0a;border-radius:var(--radius-sm)}
.sp-cue {position:absolute;top:0;bottom:0;padding-right:1px}
.sp-cue>button {width:100%;height:100%;border:0;padding:0 7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;font-size:11px;font-weight:600;color:#fff;background:#6a4a8c;border-radius:var(--radius-sm);cursor:grab;touch-action:none}
.sp-cue>button:hover {background:#7a58a0}
.sp-cue[data-on] {z-index:2}
.sp-cue[data-on]>button {background:var(--qf-selected);color:var(--accent);box-shadow:inset 0 0 0 2px var(--accent)}
.sp-cue>i {position:absolute;top:0;bottom:0;width:18px;cursor:ew-resize;touch-action:none}
.sp-cue>i::after {content:'';position:absolute;top:6px;bottom:6px;width:3px;border-radius:var(--radius-sm);background:var(--accent)}
.sp-cue>i[data-edge=start] {left:-11px}
.sp-cue>i[data-edge=start]::after {right:2px}
.sp-cue>i[data-edge=end] {right:-10px}
.sp-cue>i[data-edge=end]::after {left:2px}
.sp .sp-inspect h3:not(:first-child) {margin-top:20px}
.sp .sp-inspect .nf-group>.qf-btn {flex:1;padding:0 6px}
.sp .sp-inspect>fieldset>.nf-group,.sp-caps>.nf-group {margin-bottom:10px}
.sp textarea {display:block;width:100%;margin-top:6px;padding:8px 10px;resize:vertical;border:1px solid #70737d;border-radius:var(--radius-sm);background:var(--nf-well);color:#fff;line-height:1.4}
.sp-cue-list {list-style:none;margin:0 0 10px;padding:0;max-height:200px;overflow:auto;background:var(--nf-well);border-radius:var(--radius-sm)}
.sp-cue-list .qf-btn {width:100%;justify-content:flex-start;gap:10px;font-weight:500}
.sp-cue-list small {font-family:var(--nf-mono);flex:none}
.sp-cue-list span {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp label.sp-switch:not(.x),.sp label.sp-pick:not(.x) {display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px;margin:0 0 5px;font-size:12px;color:#dfe0e6}
.sp .sp-pick select {min-width:0}
.sp .sp-switch input[type=checkbox] {appearance:none;width:38px;height:22px;margin:0;flex:none;display:block;position:relative;background:#5b5e67;border-radius:var(--radius-md);cursor:pointer}
.sp .sp-switch input::before {content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:var(--radius-sm);background:#fff;transition:transform 140ms ease-out}
.sp .sp-switch input:checked {background:var(--accent)}
.sp .sp-switch input:checked::before {transform:translateX(16px);background:var(--qf-on-accent)}
.sp-swatch {display:grid;grid-auto-flow:column;place-content:center;width:30px;height:22px;border-radius:var(--radius-sm);background:#000}
.sp-swatch em {font-style:normal;border-radius:var(--radius-sm)}
.sp-caps .sp-looks .qf-btn {justify-content:flex-start;padding:0 8px;gap:8px}
.sp-colors {display:flex;gap:8px}
.sp .sp-colors label {flex:1;margin:4px 0 8px}
.sp input[type=color] {height:32px;padding:0;border:0;background:none;cursor:pointer}

/* Monitor overlays */
.sp .sp-guides {position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sp-guides rect {fill:none;stroke:#fff;stroke-width:2;paint-order:stroke;filter:drop-shadow(0 0 1px #000)}
.sp-guides .sp-outside {fill:#000a}
.sp .sp-scrub {position:absolute;left:50%;bottom:10px;transform:translateX(-50%);float:none;display:flex;align-items:baseline;gap:8px;padding:6px 12px;border-radius:var(--radius-sm);background:#0d0e10e0;font:600 15px var(--nf-mono);color:#fff;pointer-events:none}
.sp .sp-caps p:empty {display:none}
.sp-empty {display:grid;justify-items:center;gap:6px;color:var(--nf-muted)}
.sp-empty p {margin:0}
.sp-view-tools {justify-self:end;gap:10px!important}
.sp .sp-view-tools label.sp-pick:not(.x) {margin:0;color:var(--nf-muted)}

/* Hidden shots leave a tab on the cut where they were. */
.sp-reel>.sp-gone {position:relative;width:0;min-width:0;padding:0;z-index:2}
.sp .sp-stub {position:absolute;top:6px;left:calc(var(--stack) * 32px - 1px);height:30px;min-width:30px;padding:0;background:#17181bd9;color:var(--nf-muted);box-shadow:inset 0 0 0 1px #70737d}
.sp-gone[data-end] .sp-stub {left:auto;right:calc(var(--stack) * 32px + 1px)}
.sp .sp-stub:hover:not(:disabled) {background:var(--nf-panel);color:#fff}
.sp .sp-list .sp-hidden :is(video,canvas) {opacity:.35}
.sp .sp-list .sp-hidden {color:var(--nf-muted)}

.sp-beats {position:absolute;inset:18px 0 0;pointer-events:none;z-index:1;overflow:hidden}
.sp-beats u {position:absolute;top:0;bottom:0;width:1px;background:#ffd16659}
.sp-beats[data-snap] u {background:#ffd16699}

@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
.nf-production .sp .sp-list {width:min(280px,24vw)}
.nf-production .sp .sp-inspect {width:300px}
.nf-production .sp .nf-body .nf-panel {padding:0 16px 16px}
.nf-production .sp .nf-panel h3 {font-size:15px;margin-bottom:12px}
.nf-production .sp .nf-panel p {font-size:13px}
.nf-production .sp .sp-list .sp-panel-head .qf-btn {width:44px;height:44px;padding:0}
.sp .sp-panel-head {height:44px;margin:0 -16px 8px;padding:0 0 0 16px}
.sp .sp-panel-head small {font-size:13px}
.sp .sp-inspect select {height:44px}
.sp label:not(:has(> input[type=range])) {font-size:13px}
.sp .sp-tracks {--cues:44px;grid-template-columns:104px minmax(0,1fr)}
.sp-cue>button {font-size:13px}
.sp-cue>i {width:34px}
.sp-cue>i[data-edge=start] {left:-26px}
.sp-cue>i[data-edge=end] {right:-25px}
.sp textarea {font-size:16px}
.sp label.sp-switch:not(.x),.sp label.sp-pick:not(.x) {min-height:44px;font-size:15px}
.sp .sp-switch input[type=checkbox]::after {content:'';position:absolute;inset:-11px}
.sp input[type=color] {height:44px}
.sp .sp-stub {left:calc(var(--stack) * 46px - 1px)}
.sp-gone[data-end] .sp-stub {right:calc(var(--stack) * 46px + 1px)}
}
@media(max-width:860px){
.sp .nf-panel {position:absolute;inset:6px auto 6px 6px;z-index:3}
.sp .sp-inspect {left:auto;right:6px}
.sp-tracks {grid-template-columns:44px minmax(0,1fr);margin:0 6px 6px}
.sp-heads em,.sp time small {display:none}
.sp-heads span {padding-left:9px}
.sp-transport {margin:0 6px}
.sp-wide{display:none}
.sp .nf-head{gap:2px}
.sp .nf-head small{font-size:11px;white-space:normal;line-height:1.1;text-align:center}
}
@media(max-width:560px){
.sp-transport {grid-template-columns:1fr auto}
.sp .sp-view-tools {grid-column:1/-1;justify-self:end}
.sp .sp-view-tools .sp-wide {display:inline}
}
@media(max-height:500px){
.sp .nf-head,.sp .nf-tools,.sp-transport{padding-block:0;min-height:40px}
.sp .sp-reel,.sp .sp-heads{display:none}
.sp-tracks{grid-template-columns:minmax(0,1fr);padding:0 12px}
}
@media(max-width:370px) {
.sp .nf-tools {gap:1px;padding-inline:3px}
.sp .nf-tools .qf-btn {min-width:36px;padding-inline:6px}
.sp .nf-head small {max-width:60px}
.sp .sp-transport time {font-size:12px;white-space:nowrap}
.sp .sp-transport time small {font-size:11px}
}
@media(max-height:660px) {
.sp .sp-tracks,.sp .sp-reel {--reel:46px}
.sp .sp-transport {padding-block:1px}
.sp .nf-head {padding-block:3px}
}
`;
