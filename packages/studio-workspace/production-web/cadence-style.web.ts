export const cadenceCss = `
.cd-roll input[type=number]{width:55px;text-align:center;background:var(--nf-well);border:1px solid #ffffff30;border-radius:var(--radius-sm);color:inherit}
.cd-lcd input{width:36px;height:24px;padding:0;text-align:center;background:#ffffff17;border:0;border-radius:var(--radius-sm);color:var(--accent)}
.cd .cd-record{color:#ff6969}
.cd .cd-record[aria-pressed=true]{color:white;background:#a82942;box-shadow:none}
.cd-roll{flex:none;max-height:38dvh;overflow:auto;margin:0 8px 8px;border-radius:var(--radius-md);background:var(--nf-panel);box-shadow:var(--nf-raise)}
.cd-roll .nf-tools{position:sticky;top:0;z-index:1;margin:0;box-shadow:none;border-radius:0}
.cd-roll label{display:flex;align-items:center;gap:6px}
.cd-piano{min-width:600px}
.cd-key{display:flex;height:25px;border-bottom:1px solid #0006;background:#292b34}
.cd-key[data-black=true]{background:#1f2129}
.cd-key span{width:60px;display:grid;place-items:center;background:#dfdfe4;color:#171822;font-size:11px}
.cd-key[data-black=true] span{background:#111219;color:#eee}
.cd-key[data-held=true] span{background:var(--accent);color:#112220;font-weight:700;outline:2px solid currentColor;outline-offset:-2px}
.cd-key>div{flex:1;position:relative;display:flex}
.cd-key button{border:0;flex:1;padding:0;background:none;border-left:1px solid #ffffff14}
.cd-key button:nth-child(4n+1){border-color:#ffffff44}
.cd-key button:hover{background:#fff2}
.cd-key .cd-note{position:absolute;top:1px;bottom:1px;background:var(--accent);border-radius:var(--radius-sm);min-width:3px}
.cd-key .cd-note[aria-pressed=true]{background:#ffce73;box-shadow:inset 0 0 0 1px white}

.cd { --names:clamp(122px,16vw,208px) }
.cd-wav-channels>span,.cd-count-in>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.cd-wav-channels select{max-width:104px;font-size:12px}
.cd-count-in select{max-width:128px;font-size:12px;border-color:transparent}
.cd small{color:var(--nf-muted);font-size:11px}
.cd .nf-group svg:not([stroke]){fill:currentColor}
.cd .cd-play{background:var(--accent);color:var(--qf-on-accent);min-width:44px}
.cd .cd-lcd{display:flex;align-items:center;gap:0;height:36px;border-radius:var(--radius-sm);background:#111214;color:#fff;box-shadow:inset 0 1px 3px #000a,0 1px #ffffff14;font:600 15px/1 var(--nf-mono);text-align:center}
.cd .cd-lcd>span{display:flex;align-items:baseline;gap:7px;padding:0 14px}
.cd .cd-lcd>span+span{border-left:1px solid #ffffff1c}
.cd-lcd small{font:500 11px system-ui}
.cd-sheet{position:relative;min-height:100%;display:flex;flex-direction:column}
.cd .nf-body{flex-direction:column;padding-bottom:0}
.cd .nf-stage{border-radius:var(--radius-md) var(--radius-md) 0 0;background:#1e1f23;box-shadow:var(--nf-raise)}
.cd-row{display:flex;flex:1 0 74px;border-bottom:1px solid #0d0e10;background:#1e1f23}
.cd-row[data-selected=true]{background:#26282d}
.cd-name{position:sticky;left:0;z-index:3;width:var(--names);flex:none;background:var(--nf-panel);color:#fff;border-right:1px solid #0d0e10;display:flex;flex-wrap:wrap;align-content:center;padding:0 10px 0 16px;gap:3px}
.cd-name::before{content:'';position:absolute;left:6px;top:8px;bottom:8px;width:3px;background:var(--hue,transparent)}
.cd-name .cd-title-btn{width:100%;height:26px;justify-content:flex-start;padding:0;font-weight:600}
.cd-name .cd-title-btn:is([aria-pressed=true],:hover:enabled){background:none;color:#fff}
.cd-title-btn span,.cd-mix b,.cd-edit strong,.cd-region b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cd-name .cd-s,.cd-name .cd-m{background:var(--nf-well);min-width:32px;height:26px;padding:0;font-size:11px;font-weight:700;color:#b9bbc4}
.cd .cd-s[aria-pressed=true]{background:#ffcf71;color:#222;box-shadow:none;text-decoration:underline;text-underline-offset:2px}
.cd .cd-m[aria-pressed=true]{background:#87c1ec;color:#222;box-shadow:none}
.cd-sheet .cd-scale{position:sticky;top:0;z-index:4;flex:0 0 30px;background:var(--nf-panel);color:#c6c7cc;font:11px var(--nf-mono)}
.cd-scale .cd-name{font:600 12px system-ui;color:var(--nf-muted)}
.cd-bars,.cd-lane{flex:1;position:relative;display:flex}
.cd-bars span{border-left:1px solid #ffffff2e;flex:1;padding:8px 0 0 6px}
.cd-bars input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0}
.cd-bars:focus-within{outline:2px solid var(--accent);outline-offset:-2px}
.cd-lane{background:linear-gradient(90deg,#fff2 1px,transparent 1px) 0 0 / var(--bar) 100%,linear-gradient(90deg,#ffffff0b 1px,transparent 1px) 0 0 / calc(var(--bar) / 4) 100%}
.cd .cd-region{position:absolute;inset-block:3px;border-radius:var(--radius-sm);border:0;background:linear-gradient(color-mix(in srgb,var(--hue) 34%,#15161a),color-mix(in srgb,var(--hue) 24%,#15161a));color:var(--hue);padding:0;overflow:hidden;text-align:left}
.cd-region b{display:block;height:19px;background:color-mix(in srgb,var(--hue) 78%,#15161a);color:#0b0d10;padding:0 7px;font-size:11px;line-height:19px;font-weight:650}
.cd [data-selected=true] .cd-region b{background:var(--hue)}
.cd-peaks{display:flex;align-items:center;height:calc(100% - 19px);overflow:hidden}
.cd-peaks>div{flex:1;min-width:0}
.cd-peaks [aria-label="Audio waveform"]{flex-direction:row;overflow:hidden;width:100%}
.cd-peaks [aria-label="Audio waveform"]>div>div{background-color:var(--hue);width:100%;align-self:center}
.cd [data-selected=true] .cd-region{box-shadow:0 0 0 1.5px white}
.cd [data-selected=true] .cd-name{background:#393b42}
.cd-line{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;pointer-events:none;z-index:5;box-shadow:0 0 4px #000a}
.cd-line::before{content:'';position:sticky;display:block;width:0;top:16px;margin:16px 0 0 -5px;border:6px solid transparent;border-top:8px solid #fff;border-bottom:0}
.cd-edit strong{max-width:180px;flex:none}
.cd .cd-edit{margin:0 8px 8px;border-radius:0 0 var(--radius-md) var(--radius-md);border-top:1px solid #0d0e10}
.cd .cd-edit strong{padding-left:8px}
.cd .cd-edit .nf-group span{min-width:64px;text-align:center}
.cd-mix{display:flex;gap:1px;overflow:auto;flex:none;margin:0 8px 8px;background:#0d0e10;border-radius:var(--radius-md);box-shadow:var(--nf-raise)}
.cd-strip{--accent:var(--hue);flex:1;min-width:184px;display:grid;grid-template-columns:46px 8px minmax(0,1fr);grid-template-rows:auto auto auto 1fr;gap:6px 12px;padding:10px 12px 12px;background:var(--nf-panel)}
.cd-strip[data-selected=true]{background:#393b42}
.cd-strip>b{grid-column:1/-1;display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;color:#fff}
.cd-strip>b::before{content:'';width:8px;height:8px;background:var(--hue);}
.cd-strip select,.cd-strip .cd-m{width:100%;height:30px;font-size:12px;background-color:var(--nf-well)}
.cd-strip>:is(select,.cd-m,.cd-pan,.cd-db){grid-column:3}
.cd .cd-strip .cd-level{grid-column:1;grid-row:2/5;width:46px;height:132px;margin:0;padding:0;font-size:0;
  background:repeating-linear-gradient(#ffffff3d 0 1px,transparent 1px 11px) 0 11px/7px 111px no-repeat,repeating-linear-gradient(#ffffff3d 0 1px,transparent 1px 11px) 100% 11px/7px 111px no-repeat}
.cd .cd-strip .cd-level input{writing-mode:vertical-lr;direction:rtl;inset:0;width:100%;height:100%;overflow:visible;touch-action:none;background:linear-gradient(#0d0e10,#0d0e10) center/5px calc(100% - 20px) no-repeat}
.cd .cd-strip .cd-level input::-webkit-slider-thumb{width:32px;height:20px;border-radius:var(--radius-sm);background:linear-gradient(#83868f,#5c5f68 calc(50% - 1px),var(--hue) calc(50% - 1px) calc(50% + 1px),#4c4f57 calc(50% + 1px),#6d7079);box-shadow:0 1px 1px #ffffff40 inset,0 3px 7px #000b}
.cd .cd-strip .cd-level input::-moz-range-thumb{width:32px;height:20px;border-radius:var(--radius-sm);background:#6d7079}
.cd .cd-strip .cd-pan{margin:0;height:30px}
.cd .cd-strip .cd-pan input{background:linear-gradient(#ffffff40,#ffffff40) center/1px 100% no-repeat,var(--nf-well)}
.cd .cd-strip .cd-pan input::-webkit-slider-thumb{box-shadow:none;width:4px}
.cd-db{align-self:end;display:flex;align-items:baseline;justify-content:space-between;font-size:11px;color:var(--nf-muted)}
.cd-db output{font:600 17px var(--nf-mono);color:#fff;letter-spacing:-.5px}
.cd-bus{--hue:#ffc573}

.cd-meter{position:relative;overflow:hidden;background:var(--nf-edge);border-radius:var(--radius-sm)}
.cd-meter i{position:absolute;inset:0;background:linear-gradient(0deg,#5de5b5 70%,#ffce73 70% 90%,#ff6969 90%);clip-path:inset(calc(100% - var(--level,0)*100%) 0 0)}
.cd-meter u{position:absolute;left:0;right:0;height:2px;bottom:calc(var(--peak,0)*(100% - 2px));background:#fff;opacity:min(1,var(--peak,0)*20)}
.cd-meter[data-clip=true]{box-shadow:0 -3px #ff6969}
.cd-strip>.cd-meter{grid-column:2;grid-row:2/5}
.cd .cd-out{flex:0 0 112px;min-width:112px;grid-template-columns:14px 14px 1fr;gap:6px 5px;--hue:#fff}
.cd-out>.cd-meter+.cd-meter{grid-column:2}.cd-out>.cd-meter:first-of-type{grid-column:1}
.cd-out>small{grid-column:1/-1;grid-row:5}
.cd-dock{flex:none;max-height:50dvh;overflow:auto;margin:0 8px 8px;background:var(--nf-panel);border-radius:var(--radius-md);box-shadow:var(--nf-raise)}
.cd-dock>header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:6px 8px 6px 14px;background:var(--nf-panel);border-bottom:1px solid var(--nf-edge)}
.cd-dock>header>b{font-weight:650}
.cd-sound>header>b::before{content:'';display:inline-block;width:8px;height:8px;margin-right:8px;background:var(--hue)}
.cd-gr{font:500 12px var(--nf-mono);color:var(--nf-muted);min-width:64px}
.cd-simple{display:grid;gap:14px;padding:12px 14px 14px}
.cd-presets{display:flex;flex-wrap:wrap;gap:6px}
.cd .cd-presets .qf-btn{background:var(--nf-well)}
.cd .cd-presets .qf-btn[aria-pressed=true]{background:var(--qf-selected)}
.cd-macros{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.cd-macros small{display:flex;justify-content:space-between;font-size:12px}
.cd-detail{display:grid;grid-template-columns:minmax(300px,1.2fr) minmax(360px,1.4fr) minmax(200px,.7fr);gap:1px;background:var(--nf-edge)}
.cd-detail fieldset{min-width:0;margin:0;border:0;padding:10px 14px 12px;background:var(--nf-panel)}
.cd-detail legend{float:left;width:100%;display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:0}
.cd-detail legend+*{clear:both}
.cd-comp{display:grid;grid-template-columns:minmax(180px,1fr) minmax(150px,1fr);gap:14px}
.cd-loud{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cd .cd-loud>output{float:none;min-width:118px;font:600 15px var(--nf-mono)}
.cd-loud small{display:block;font-weight:500}
.cd-auto{position:absolute;inset:0;z-index:2;touch-action:none;cursor:crosshair;background:#17181b8c}
.cd-auto[data-disabled=true]{cursor:default}
.cd-auto svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.cd-auto polygon{fill:color-mix(in srgb,var(--hue) 22%,transparent)}
.cd-auto[data-empty=true] polygon{display:none}
.cd>[role=alert]{padding:6px 14px}
.cd-auto polyline{fill:none;stroke:var(--hue);stroke-width:2;vector-effect:non-scaling-stroke}
.cd-auto polyline[data-empty=true]{stroke-dasharray:4 5;opacity:.7}
.cd-auto button{position:absolute;width:28px;height:28px;margin:-14px;padding:0;border:0;background:radial-gradient(circle,#fff 0 4px,var(--hue) 4.5px 6.5px,transparent 7px);cursor:grab}
.cd-auto button span{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);padding:3px 7px;white-space:nowrap;font:600 12px var(--nf-mono);background:#111214;color:#fff;border-radius:var(--radius-sm);pointer-events:none}
@media(max-width:1100px){.cd-detail{grid-template-columns:1fr}.cd-macros{gap:12px}}
@media(max-width:700px){.cd-count-in{display:none}.cd-wav-channels select{max-width:88px}.cd .cd-lcd>span{padding:0 9px}.cd .cd-lcd{font-size:14px}.cd-row{flex-basis:84px}.cd-edit strong{max-width:96px}.cd-strip{min-width:184px}.cd .cd-name .qf-btn{min-height:32px;min-width:36px}.cd .nf-title{visibility:hidden}.cd .cd-edit,.cd-mix,.cd-roll{margin:0 6px 6px}}
@media(max-height:900px){.cd .cd-strip .cd-level{height:110px;background-size:7px 89px}}
@media(max-height:500px){.cd .nf-stage{min-height:130px}.cd{overflow-y:auto}}
`;
