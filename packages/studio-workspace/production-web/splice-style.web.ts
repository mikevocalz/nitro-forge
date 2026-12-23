export const spliceCss = `
.sp .sp-modes {min-width:0;max-width:100%;overflow-x:auto;scrollbar-width:none}
.sp .sp-inspect .sp-modes {width:max-content}
.sp .sp-inspect {width:278px}
.sp .sp-inspect p {font-size:12px;color:var(--nf-muted);margin:10px 0}
.sp-looks {display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:16px}
.sp-looks .qf-btn {background:var(--nf-well)}
.sp-looks [aria-pressed=true] {box-shadow:inset 0 0 0 1px var(--accent);color:var(--accent)}
.sp-reel>div {position:relative}
.sp .sp-marker {position:absolute;top:8px;transform:translateX(-50%) rotate(45deg);background:#edc4ff;width:8px;height:8px;pointer-events:none;box-shadow:0 0 0 1px #20172b}
.sp .sp-inspect .sp-add {margin-top:6px}
@media(max-width:1050px){
.sp .sp-head-modes {order:9;flex-basis:100%;display:flex;justify-content:center}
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
.sp .nf-stage {display:flex;align-items:center;justify-content:center;background:#0c0d0f;container-type:size}
.sp-view {width:min(100cqw, 177.777cqh);aspect-ratio:16/9;position:relative;container-type:inline-size;background:black}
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
.sp-tracks {display:grid;grid-template-columns:88px minmax(0,1fr);flex:none;margin:0 8px 8px;padding:0 14px 12px 0;background:#1e1f23;border-radius:0 0 var(--radius-md) var(--radius-md);box-shadow:var(--nf-raise)}
.sp-heads {display:flex;flex-direction:column;padding-top:30px;gap:4px;font-size:11px;font-weight:600;color:var(--nf-muted)}
.sp-heads span {display:flex;align-items:center;gap:7px;padding-left:12px;height:44px}
.sp-heads span:first-child {height:var(--reel)}
.sp-heads b {display:grid;place-items:center;width:24px;height:20px;border-radius:var(--radius-sm);background:#ffffff14;color:#fff;font-size:11px}
.sp-tracks,.sp-reel {--reel:clamp(60px,10vh,96px)}
.sp-line {position:relative;min-width:0}
.sp-line>input {position:absolute;inset:0 -7px auto;z-index:2;width:calc(100% + 14px);height:28px;margin:0;opacity:0;cursor:ew-resize!important}
.sp-line>input:focus-visible + .sp-ruler {outline:2px solid var(--accent)}
.sp-ruler {position:relative;overflow:hidden;height:28px;margin-bottom:2px;font:11px var(--nf-mono);color:var(--nf-muted);background:repeating-linear-gradient(90deg,#ffffff38 0 1px,transparent 1px var(--tick)) left bottom/100% 5px no-repeat}
.sp-ruler span {position:absolute;top:0;bottom:0;padding:5px 0 0 5px;border-left:1px solid #ffffff4d;white-space:nowrap}
.sp-reel {display:flex}
.sp-reel>div {min-width:0;padding-right:2px}
.sp .sp-reel .sp-shot {display:block;min-width:0;position:relative;overflow:hidden;padding:0;width:100%;height:var(--reel);background:#14151a;text-align:left}
.sp .sp-reel .sp-shot[aria-pressed=true]::before {content:'';position:absolute;inset:0;z-index:1;border:2px solid var(--accent);border-radius:inherit}
.sp-shot :is(video,canvas) {width:100%;height:calc(100% - 20px);object-fit:cover;object-position:50% 42%;display:block}
.sp-shot span {display:block;height:20px;padding:0 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e9eaf0;background:#3a4252;font-size:11px;line-height:20px;font-weight:600}
.sp-shot[aria-pressed=true] span {background:var(--accent);color:var(--qf-on-accent)}
.sp-line>i {position:absolute;top:8px;bottom:-6px;width:0;border-left:2px solid #fff;margin-left:-1px;pointer-events:none;z-index:3;filter:drop-shadow(0 0 2px #000a)}
.sp-line>i::before {content:'';position:absolute;top:0;left:-7px;border:6px solid transparent;border-top:8px solid #fff;border-bottom:0}
.sp [role=alert]{padding:4px 12px;background:#692a3a}
@media(max-width:860px){
.sp .nf-panel {position:absolute;inset:6px auto 6px 6px;z-index:3}
.sp .sp-inspect {left:auto;right:6px}
.sp-tracks {grid-template-columns:44px minmax(0,1fr);margin:0 6px 6px}
.sp-heads em,.sp time small {display:none}
.sp-heads span {padding-left:9px}
.sp-transport {margin:0 6px}
.sp-wide{display:none}
.sp .nf-head{gap:2px}
.sp .nf-head small{font-size:10px;white-space:normal;line-height:1.1;text-align:center}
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
.sp .sp-transport time small {font-size:10px}
}
@media(max-height:660px) {
.sp .sp-tracks,.sp .sp-reel {--reel:46px}
.sp .sp-transport {padding-block:1px}
.sp .nf-head {padding-block:3px}
}
`;
