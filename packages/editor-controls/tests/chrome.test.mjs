import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {
 CHROME_TOUCH_TARGET,chromeMotion,contextContent,createPanelStack,isOutside,panelOpenerProps,panelWidthFor,
 placeAnchoredBar,pointInRect,
} from "../src/chrome/chrome-model.ts";
import {tokens} from "../src/tokens.ts";

const dir=new URL("../src/chrome/",import.meta.url);
const sources=Object.fromEntries(readdirSync(dir).map(name=>[name,readFileSync(new URL(name,dir),"utf8")]));
const pkg=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8"));

test("every chrome module is exported under chrome/",()=>{
 for(const name of Object.keys(sources)){
  const subpath="./chrome/"+name.replace(/\.tsx?$/,"");
  assert.ok(pkg.exports[subpath],`${subpath} is missing from package.json exports`);
 }
});
test("chrome follows the radius, touch-target and naming rules",()=>{
 assert.equal(CHROME_TOUCH_TARGET,44);
 for(const [name,text] of Object.entries(sources)){
  assert.doesNotMatch(text,/ribbon/i,`${name} must not use the word ribbon`);
  assert.doesNotMatch(text,/rounded-full|rounded-(?:lg|xl|2xl|3xl)/,`${name} uses a radius larger than 6 pt`);
  assert.doesNotMatch(text,/borderRadius:\s*\d/,`${name} hardcodes a radius`);
  assert.doesNotMatch(text,/#[0-9a-fA-F]{3,8}\b/,`${name} hardcodes a colour`);
 }
 assert.match(sources["FloatingGroup.tsx"],/borderRadius:forgeRadius\.md/);
 assert.match(sources["DetachedPanel.tsx"],/borderRadius:forgeRadius\.md/);
 assert.match(sources["DetachedPanel.tsx"],/minHeight:CHROME_TOUCH_TARGET/);
 for(const name of ["FloatingGroup.tsx","DetachedPanel.tsx","ContextBar.tsx"])
  assert.match(sources[name],/border-float-edge/,`${name} draws the 3:1 floating edge`);
});
test("tool and context bars reuse NYC-Tron's ToolRail and ContextualToolbar",()=>{
 assert.match(sources["ToolGroup.tsx"],/from "@nyc-tron\/ui\/components\/shell\/ToolRail"/);
 assert.match(sources["ContextBar.tsx"],/from "@nyc-tron\/ui\/components\/shell\/ContextualToolbar"/);
});
test("detached panels have no title bar or close box",()=>{
 const panel=sources["DetachedPanel.tsx"];
 assert.doesNotMatch(panel,/aria-label="Close|>Close<|"×"|✕/);
 assert.match(panel,/onAccessibilityEscape/);
 assert.match(panel,/aria-modal=\{false\}/);
});

test("pointInRect includes edges and isOutside treats no regions as outside",()=>{
 const r={x:10,y:10,width:20,height:20};
 assert.equal(pointInRect({x:10,y:10},r),true);
 assert.equal(pointInRect({x:30,y:30},r),true);
 assert.equal(pointInRect({x:31,y:30},r),false);
 assert.equal(isOutside({x:0,y:0},[]),true);
 assert.equal(isOutside({x:15,y:15},[r]),false);
});

test("panels start collapsed and stack in opening order",()=>{
 const stack=createPanelStack();
 assert.deepEqual(stack.getState().open,[]);
 stack.getState().toggle("type");
 stack.getState().toggle("styles");
 assert.deepEqual(stack.getState().open,["type","styles"]);
 stack.getState().show("type");
 assert.deepEqual(stack.getState().open,["styles","type"],"show moves an open panel to the top");
 stack.getState().toggle("type");
 assert.deepEqual(stack.getState().open,["styles"]);
 assert.deepEqual(stack.getState().lastDismissed,{id:"type",reason:"opener"});
});
test("Escape closes only the top panel",()=>{
 const stack=createPanelStack(["outline","review"]);
 assert.equal(stack.getState().dismissTop(),"review");
 assert.deepEqual(stack.getState().open,["outline"]);
 assert.deepEqual(stack.getState().lastDismissed,{id:"review",reason:"escape"});
 assert.equal(stack.getState().dismissTop(),"outline");
 assert.equal(stack.getState().dismissTop(),undefined);
});
test("a tap outside all chrome closes every panel; a tap on chrome closes nothing",()=>{
 const stack=createPanelStack(["type","styles"]);
 stack.getState().setRegion("panel:type",{x:900,y:100,width:288,height:300});
 stack.getState().setRegion("panel-rail:Panels",{x:1300,y:100,width:52,height:260});
 assert.equal(stack.getState().dismissOutside({x:1320,y:150}),false,"opener tap is not outside");
 assert.equal(stack.getState().dismissOutside({x:950,y:200}),false,"tap inside a panel is not outside");
 assert.deepEqual(stack.getState().open,["type","styles"]);
 assert.equal(stack.getState().dismissOutside({x:400,y:500}),true);
 assert.deepEqual(stack.getState().open,[]);
 assert.deepEqual(stack.getState().lastDismissed,{id:"styles",reason:"outside"});
 assert.equal(stack.getState().dismissOutside({x:400,y:500}),false,"nothing left to close");
});
test("regions update only on change and can be forgotten",()=>{
 const stack=createPanelStack();
 let writes=0;
 stack.subscribe(()=>writes++);
 const rect={x:1,y:2,width:3,height:4};
 stack.getState().setRegion("a",rect);
 stack.getState().setRegion("a",{...rect});
 assert.equal(writes,1);
 stack.getState().setRegion("a",undefined);
 stack.getState().setRegion("a",undefined);
 assert.equal(writes,2);
 assert.deepEqual(stack.getState().regions,{});
});
test("panel ids are validated",()=>{
 assert.throws(()=>createPanelStack(["a","a"]),/twice/);
 assert.throws(()=>createPanelStack().getState().toggle(" "),/non-empty/);
});
test("opener props follow the stack and toggle it",()=>{
 const stack=createPanelStack();
 let props=panelOpenerProps(stack,"page");
 assert.equal(props["aria-expanded"],false);
 assert.deepEqual(props.accessibilityState,{expanded:false});
 props.onPress();
 props=panelOpenerProps(stack,"page");
 assert.equal(props["aria-expanded"],true);
});

test("Reduce Motion removes duration and travel",()=>{
 assert.deepEqual(chromeMotion("panel",true),{durationMs:0,travel:0});
 assert.deepEqual(chromeMotion("group",true),{durationMs:0,travel:0});
 assert.deepEqual(chromeMotion("panel",false),{durationMs:tokens.duration.panelDock,travel:tokens.spacing.fixedElement});
 assert.deepEqual(chromeMotion("group",false),{durationMs:tokens.duration.popover,travel:tokens.spacing.off5});
});
test("panel width narrows to the canvas but never below a touch target",()=>{
 assert.equal(panelWidthFor(1366),tokens.chrome.panelWidth);
 assert.equal(panelWidthFor(300),300-tokens.chrome.canvasInset*2);
 assert.equal(panelWidthFor(10),44);
});
test("context content is looked up by own key only",()=>{
 assert.equal(contextContent({text:"T"},"text"),"T");
 assert.equal(contextContent({text:"T"},"table"),undefined);
 assert.equal(contextContent({},"toString"),undefined);
 assert.equal(contextContent(undefined,"text"),undefined);
});

const bounds={x:16,y:16,width:1000,height:800};
const bar={width:240,height:52};
const offset=tokens.chrome.anchorGap+tokens.chrome.notch/2;
test("the bar sits above the selection, centred, notch on the selection",()=>{
 const anchor={x:400,y:300,width:100,height:20};
 const p=placeAnchoredBar({anchor,bar,bounds});
 assert.equal(p.side,"above");
 assert.equal(p.y,300-offset-52);
 assert.equal(p.x,450-120);
 assert.equal(p.x+p.notchX,450);
});
test("the bar flips below when the top of the canvas is in the way",()=>{
 const p=placeAnchoredBar({anchor:{x:400,y:40,width:100,height:20},bar,bounds});
 assert.equal(p.side,"below");
 assert.equal(p.y,60+offset);
});
test("the bar flips below when a heading or ruler is above the selection",()=>{
 const heading={x:16,y:220,width:1000,height:40};
 const p=placeAnchoredBar({anchor:{x:400,y:300,width:100,height:20},bar,bounds,obstacles:[heading]});
 assert.equal(p.side,"below");
});
test("with no clear side the bar takes the roomier side and stays inside the bounds",()=>{
 const tight={x:0,y:0,width:600,height:130};
 const p=placeAnchoredBar({anchor:{x:200,y:40,width:50,height:20},bar,bounds:tight});
 assert.equal(p.side,"below");
 assert.ok(p.y>=0&&p.y+bar.height<=130);
});
test("the bar moves away from the Pencil hand",()=>{
 const anchor={x:500,y:400,width:0,height:20};
 const right=placeAnchoredBar({anchor,bar,bounds,hand:"right"});
 const left=placeAnchoredBar({anchor,bar,bounds,hand:"left"});
 assert.ok(right.x+bar.width/2<500,"right hand: bar body left of the caret");
 assert.ok(left.x+bar.width/2>500,"left hand: bar body right of the caret");
 assert.equal(right.x+right.notchX,500);
 assert.equal(left.x+left.notchX,500);
});
test("the bar is clamped to the bounds and the notch keeps clear of the corners",()=>{
 const p=placeAnchoredBar({anchor:{x:18,y:400,width:4,height:20},bar,bounds});
 assert.equal(p.x,bounds.x);
 const clear=tokens.chrome.notch+tokens.chrome.groupPadding;
 assert.equal(p.notchX,clear);
 const q=placeAnchoredBar({anchor:{x:1010,y:400,width:4,height:20},bar,bounds});
 assert.equal(q.x,bounds.x+bounds.width-bar.width);
 assert.equal(q.notchX,bar.width-clear);
});
