import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveIconState,riveIconInputs} from "../src/state.js";

test("state semantics cannot imply ready when no native proof exists",()=>{
 const idle=riveIconInputs({selected:false,status:"idle"});
 const success=riveIconInputs({status:"success"});
 assert.equal(idle.State,"idle");
 assert.equal(idle.Selected,false);
 assert.equal(success.State,"success");
 assert.equal(resolveIconState({selected:true}).variant,"filled");
 assert.equal(resolveIconState({selected:false}).variant,"outline");
 assert.equal(resolveIconState({reducedMotion:true,selected:true}).animated,false);
});
test("native/web module exposes accessible UI and Rive renderer adapter",()=>{
 const body=readFileSync(new URL("../src/ForgeIcon.js",import.meta.url),"utf8");
 for(const marker of [
  "export function ForgeIcon(", "export function ForgeIconButton(",
  "renderRive","useNativeDriver:true","accessibilityLabel:label",
  "reducedMotion","React.createElement(Pressable","getGlyph(name,\"outline\")"
 ])assert.ok(body.includes(marker),marker);
});
test("knockout details are cut with a mask, not painted in a guessed surface color",()=>{
 const body=readFileSync(new URL("../src/ForgeIcon.js",import.meta.url),"utf8");
 assert.ok(body.includes("React.createElement(Mask"),"knockouts need an SVG mask");
 assert.ok(body.includes('mask:"url(#"+maskId+")"'),"ink group must reference the mask");
 assert.equal(body.includes("surfaceColor"),false,"no surfaceColor prop");
});
