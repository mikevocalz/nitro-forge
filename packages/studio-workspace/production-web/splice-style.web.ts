export const spliceCss = `
.sp { color:#f6f7fc }
.sp-progress {background:#103452;padding:5px 15px;display:flex;align-items:center;justify-content:space-between}
.sp .sp-play:hover,.sp .sp-add:hover{background:#a2dbff}
.sp-lane {position:relative;margin-top:3px;background:#185547;border-radius:var(--radius-sm);overflow:hidden;height:44px}
.sp .sp-lane .sp-edit-track {position:absolute;inset:0;width:100%;min-width:0;overflow:hidden;justify-content:flex-start;height:44px;background:transparent;color:white;min-height:0;padding:0}
.sp .sp-lane .sp-edit-track:hover{background:#ffffff16}
.sp .sp-lane [aria-label="Audio waveform"] {display:flex;flex-direction:row;width:100%}
.sp .sp-lane [aria-label="Audio waveform"] > div > div {width:75%;align-self:center;background:#5de5b5}
.sp-lane span{position:relative;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#0b2d28cf;padding:2px 7px;font-size:11px}
.sp .sp-mix h3{margin-top:10px}
.sp .sp-mix .nf-group{margin-bottom:16px}
.sp strong { font-size:16px; letter-spacing:-.4px }
.sp small { color:var(--nf-muted); font-size:12px; }
.sp .qf-btn { height:34px; min-width:34px; padding:0 9px }
.sp .qf-btn svg { width:17px;height:17px }
.sp .sp-add,.sp .sp-play { background:var(--accent); color:#101820; font-weight:650 }
.sp .sp-add,.sp .nf-tools>.qf-btn:last-child { margin-left:auto }
.sp .nf-panel { padding:15px }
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
.sp h3 { margin:0 0 15px;font-size:13px;overflow-wrap:anywhere; }
.sp-list .qf-btn { width:100%;justify-content:flex-start;height:auto; padding:7px;gap:10px;margin-bottom:6px }
.sp-list .qf-btn span { text-align:left;overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.sp-list small { display:block;margin-top:4px;font:11px monospace }
.sp-list :is(video,canvas) { width:43%;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-sm) }
.sp .nf-stage {display:flex;align-items:center;justify-content:center;background:#0d0e12;container-type:size}
.sp-view {width:min(100cqw, 177.777cqh);aspect-ratio:16/9;position:relative;container-type:inline-size;background:black}
.sp-view div,.sp-view :is(canvas,video){display:block;width:100%;height:100%;object-fit:contain}
.sp-view span {position:absolute;inset:0;display:grid;place-items:center;white-space:pre;overflow:hidden;font:600 5.2cqw system-ui;color:white;text-shadow:0 2px 22px #30173255}
.sp fieldset {border:0; margin:0; padding:0;min-width:0}
.sp label {display:block;font-size:12px;margin-bottom:14px;color:var(--nf-muted)}
.sp output { float:right;color:var(--accent);font:12px monospace }
.sp label input { display:block;width:100%;margin:8px 0 0; }
.sp label input[type=text] { border:1px solid var(--nf-line); background:var(--nf-well);color:white;padding:8px;border-radius:var(--radius-sm) }
.sp-transport {display:flex;align-items:center;justify-content:center;gap:3px;padding:6px;background:var(--nf-panel);border-block:1px solid var(--nf-line)}
.sp time {margin-left:7px;background:var(--nf-well);padding:8px;color:var(--accent);font:14px monospace;border-radius:var(--radius-sm)}
.sp-line {position:relative;margin:0 18px 18px}
.sp-line input {display:block;margin:0 -7px;width:calc(100% + 14px);height:25px}
.sp-ruler { display:flex;justify-content:space-between;padding-bottom:12px; font:11px monospace;color:var(--nf-muted);background:repeating-linear-gradient(90deg,#858999 0 1px,transparent 1px 2.5%) left bottom/100% 6px no-repeat }
.sp-reel {display:flex;margin-top:5px}
.sp-reel>div {min-width:0}
.sp .sp-reel .sp-shot {min-width:0;position:relative;overflow:hidden;padding:0; width:100%;height:clamp(52px,11vh,120px);background:#253850;border:2px solid var(--nf-well)}
.sp .sp-reel .sp-shot[aria-pressed=true] {border:2px solid var(--accent)}
.sp-shot :is(video,canvas) {width:100%;height:100%;object-fit:cover}
.sp-shot span {position:absolute;inset:auto 0 0;padding:4px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;color:white;background:#123355de; font-size:12px}
.sp-line i {position:absolute;top:18px;bottom:-4px;border-left:2px solid white;pointer-events:none;box-shadow:0 0 4px #0006}
.sp [role=alert]{padding:4px 12px;background:#692a3a}
@media(max-width:860px){
.sp .nf-body{position:relative}
.sp .nf-panel {position:absolute;inset:0 auto 0 0;z-index:3;box-shadow:0 4px 15px #0008}
.sp .sp-inspect {left:auto;right:0}
.sp-wide{display:none}
.sp .nf-head{gap:2px}
.sp .nf-head small{font-size:10px;white-space:normal;line-height:1.1;text-align:center}
.sp-line{margin:0 10px 12px}
}
@media(max-height:500px){
.sp .nf-head,.sp .nf-tools,.sp-transport{padding-block:0;min-height:40px}
.sp .sp-reel,.sp .sp-ruler,.sp-line i{display:none}
.sp-line{margin-bottom:0}
}
`;
