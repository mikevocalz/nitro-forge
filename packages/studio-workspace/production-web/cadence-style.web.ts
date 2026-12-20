export const cadenceCss = `
.cd-lcd input,.cd-roll input[type=number]{width:55px;text-align:center;background:#ffffff10;border:1px solid #ffffff30;border-radius:var(--radius-sm);color:inherit}
.cd .cd-record{color:#ff6969}
.cd .cd-record[aria-pressed=true]{color:white;background:#a82942;box-shadow:none}
.cd-roll{flex:none;max-height:38dvh;overflow:auto;background:#191b22}
.cd-roll .nf-tools{position:sticky;top:0;z-index:1}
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

.cd { --accent:#7de3c4; --names:clamp(122px,17vw,230px); color:#f5f7fa }
.cd .nf-head b{color:var(--accent);font-size:16px}
.cd-wav-channels{display:grid;grid-template-columns:auto auto;align-items:center;gap:5px;color:var(--nf-muted);font-size:11px}
.cd-wav-channels select{height:30px;max-width:104px;background:#15171b;color:inherit;border:1px solid var(--nf-line);border-radius:var(--radius-sm)}
.cd-count-in{display:grid;align-items:center;gap:2px;color:var(--nf-muted);font-size:10px}
.cd-count-in select{height:28px;max-width:80px;background:#15171b;color:inherit;border:1px solid var(--nf-line);border-radius:var(--radius-sm)}
.cd small,.cd-title{color:var(--nf-muted)}
.cd .qf-btn{padding-inline:8px}
.cd .nf-group svg:not([stroke]){fill:currentColor}
.cd .cd-play{background:var(--accent);color:#112220}
.cd .cd-lcd{display:flex;align-items:center;gap:16px;padding:6px 16px;border-radius:var(--radius-sm);background:#10191b;color:#9fe6d7;box-shadow:0 1px #ffffff1c,inset 0 1px 4px #010b0c;font:16px/1.2 ui-monospace,monospace;text-align:center}
.cd-lcd small{display:block;text-transform:uppercase;font:10px system-ui;letter-spacing:1px}
.cd-sheet{position:relative;min-height:100%;display:flex;flex-direction:column}
.cd-row{display:flex;flex:1 0 74px;border-bottom:1px solid var(--nf-line);background:#17191e}
.cd-row:nth-child(odd){background:#1d1f25}
.cd-row[data-selected=true]{background:#272d35}
.cd-name{position:sticky;left:0;z-index:3;width:var(--names);flex:none;background:#22242c;color:#fff;box-shadow:2px 0 6px #0003;display:flex;flex-wrap:wrap;align-content:center;border-left:4px solid var(--hue,transparent);padding-left:8px;gap:3px}
.cd-name .cd-title-btn{width:100%;height:28px;justify-content:flex-start;padding:0}
.cd-title-btn span,.cd-mix b,.cd-edit strong,.cd-region b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cd-name .cd-s,.cd-name .cd-m{background:#15171b;min-width:34px;height:28px;font-size:11px;font-weight:700}
.cd .cd-s[aria-pressed=true]{background:#ffcf71;color:#222;box-shadow:none;text-decoration:underline;text-underline-offset:2px}
.cd .cd-m[aria-pressed=true]{background:#87c1ec;color:#222;box-shadow:none}
.cd-sheet .cd-scale{position:sticky;top:0;z-index:4;flex:0 0 36px;background:#272a32;color:#c2c8d1;font-size:12px}
.cd-bars,.cd-lane{flex:1;position:relative;display:flex}
.cd-bars span{border-left:1px solid #ffffff38;flex:1;padding-left:6px}
.cd-bars input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0}
.cd-bars:focus-within{outline:2px solid var(--accent);outline-offset:-2px}
.cd-lane{background:linear-gradient(90deg,#fff2 1px,transparent 1px) 0 0 / var(--bar) 100%,linear-gradient(90deg,#ffffff0b 1px,transparent 1px) 0 0 / calc(var(--bar) / 4) 100%}
.cd .cd-region{position:absolute;inset-block:4px;border-radius:var(--radius-sm);border:1px solid var(--hue);background:color-mix(in srgb,var(--hue) 33%,#090c11);color:var(--hue);padding:0;overflow:hidden;text-align:left}
.cd-region b{display:block;background:var(--hue);color:#0b1420;padding:2px 7px;font-size:11px}
.cd-peaks{display:flex;flex-direction:column;justify-content:center;height:calc(100% - 20px);overflow:hidden}
.cd-peaks [aria-label="Audio waveform"]{flex-direction:row;overflow:hidden;width:100%}
.cd-peaks [aria-label="Audio waveform"]>div>div{background-color:var(--hue);width:84%;align-self:center}
.cd [data-selected=true] .cd-region{box-shadow:0 0 0 2px white}
.cd [data-selected=true] .cd-name,.cd-mix [data-selected=true]{background:#353843}
.cd-line{position:absolute;top:0;bottom:0;width:1px;background:#fff;pointer-events:none;z-index:2;box-shadow:1px 0 4px #0008}
.cd-edit strong{max-width:180px;flex:none}
.cd-edit{border-top:1px solid var(--nf-line)}
.cd-mix{display:flex;overflow:auto;background:#191b22;flex:none;max-height:28dvh}
.cd-mix>div{flex:1;min-width:140px;border-right:1px solid #fff2;border-bottom:4px solid var(--hue);padding:12px 16px;accent-color:var(--hue)}
.cd-mix select,.cd-mix .cd-m{width:100%;height:28px;margin-top:6px;background:#15171b;color:var(--hue);border:1px solid #fff2;border-radius:var(--radius-sm);font:inherit}
.cd-mix .cd-bus{--hue:#ffc573;background:#292830}
.cd-mix b{display:block;color:var(--hue)}
.cd-mix label{display:block;font-size:11px;color:#d7d9e0;margin-top:8px}
.cd-mix input{display:block;width:100%;margin:3px 0;height:22px}
.cd-mix output{float:right}
@media(max-width:700px){.cd-title,.cd-wav-channels>span,.cd-count-in>span{display:none}.cd-wav-channels{grid-template-columns:1fr}.cd-wav-channels select{max-width:88px}.cd .cd-lcd{padding:5px 9px;gap:10px;font-size:14px}.cd-row{flex-basis:90px}.cd-edit strong{max-width:96px}.cd-mix>div{min-width:145px}}
@media(max-height:500px){.cd .nf-stage{min-height:130px}.cd{overflow-y:auto}}
`;
