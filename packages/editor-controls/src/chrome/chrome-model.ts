/**
 * State and geometry for floating chrome over a document canvas: the
 * {@linkcode FloatingGroup}, {@linkcode ToolGroup}, {@linkcode ContextBar} and
 * {@linkcode DetachedPanel} components in this folder.
 *
 * Nothing here decides where chrome goes on screen. The host places each
 * group; this module owns which detached panels are open, in what order, and
 * when a tap or a key closes them.
 */
import {createStore,type StoreApi} from "zustand/vanilla";
import {tokens} from "../tokens.ts";

/** Smallest hit area of any control in floating chrome, in points. */
export const CHROME_TOUCH_TARGET=tokens.spacing.fixedTarget;

/** A rectangle in window coordinates (points), as `measureInWindow` reports it. */
export interface ChromeRect {readonly x:number;readonly y:number;readonly width:number;readonly height:number}
/** A point in window coordinates (points). */
export interface ChromePoint {readonly x:number;readonly y:number}

/** Why a detached panel closed. */
export type PanelDismissReason="opener"|"escape"|"outside"|"accessibility-escape"|"host";

/** True when `point` lies inside `rect`, edges included. */
export function pointInRect(point:ChromePoint,rect:ChromeRect):boolean{
 return point.x>=rect.x&&point.x<=rect.x+rect.width&&point.y>=rect.y&&point.y<=rect.y+rect.height;
}

/** True when `point` lies outside every rectangle in `rects`. An empty list means everything is outside. */
export function isOutside(point:ChromePoint,rects:Iterable<ChromeRect>):boolean{
 for(const rect of rects)if(pointInRect(point,rect))return false;
 return true;
}

/** State of one {@linkcode PanelStack}. */
export interface PanelStackState {
 /** Open panel ids, oldest first. The last one is on top and closes first on Escape. */
 readonly open:readonly string[];
 /** Window rectangles of chrome that must not count as "outside": open panels, their openers, floating groups. */
 readonly regions:Readonly<Record<string,ChromeRect>>;
 /** The last panel closed and why, for hosts that restore focus or log. */
 readonly lastDismissed:{readonly id:string;readonly reason:PanelDismissReason}|undefined;
}

/** Actions of a {@linkcode PanelStack}. Every action is a no-op when it would change nothing. */
export interface PanelStackActions {
 /** Opens a closed panel on top, or closes an open one. Openers call this. */
 toggle(id:string):void;
 /** Opens `id` on top. An already-open panel moves to the top. */
 show(id:string):void;
 /** Closes `id`. */
 close(id:string,reason?:PanelDismissReason):void;
 /** Closes the top panel and returns its id, or `undefined` when none is open. Escape calls this. */
 dismissTop(reason?:PanelDismissReason):string|undefined;
 /** Closes every panel. */
 dismissAll(reason?:PanelDismissReason):void;
 /**
  * Closes every panel when `point` is outside all registered regions.
  * Returns true when it closed something. A tap on the canvas calls this;
  * a tap inside a panel, an opener or another floating group does not close anything.
  */
 dismissOutside(point:ChromePoint):boolean;
 /** Records where a piece of chrome is, in window coordinates. Pass `undefined` to forget it. */
 setRegion(key:string,rect:ChromeRect|undefined):void;
}

/** A store of open detached panels shared by a canvas, its openers and its panels. */
export type PanelStack=StoreApi<PanelStackState&PanelStackActions>;

function validId(id:string):string{
 if(typeof id!=="string"||id.trim()==="")throw new TypeError("A panel id must be a non-empty string.");
 return id;
}

/**
 * Creates the store that tracks which detached panels are open. Panels are
 * collapsed by default: pass `initiallyOpen` only to restore a saved layout.
 */
export function createPanelStack(initiallyOpen:readonly string[]=[]):PanelStack{
 const seen=new Set<string>();
 for(const id of initiallyOpen){
  validId(id);
  if(seen.has(id))throw new Error(`Panel "${id}" is listed twice.`);
  seen.add(id);
 }
 return createStore<PanelStackState&PanelStackActions>((set,get)=>{
  const close=(id:string,reason:PanelDismissReason="host")=>{
   const {open}=get();
   if(!open.includes(id))return;
   set({open:open.filter(entry=>entry!==id),lastDismissed:{id,reason}});
  };
  return {
   open:[...initiallyOpen],
   regions:{},
   lastDismissed:undefined,
   toggle(id){
    validId(id);
    if(get().open.includes(id))close(id,"opener");
    else set({open:[...get().open,id]});
   },
   show(id){
    validId(id);
    const {open}=get();
    if(open[open.length-1]===id)return;
    set({open:[...open.filter(entry=>entry!==id),id]});
   },
   close,
   dismissTop(reason="escape"){
    const {open}=get();
    const top=open[open.length-1];
    if(top!==undefined)close(top,reason);
    return top;
   },
   dismissAll(reason="host"){
    const {open}=get();
    if(open.length===0)return;
    set({open:[],lastDismissed:{id:open[open.length-1]!,reason}});
   },
   dismissOutside(point){
    const {open,regions}=get();
    if(open.length===0||!isOutside(point,Object.values(regions)))return false;
    set({open:[],lastDismissed:{id:open[open.length-1]!,reason:"outside"}});
    return true;
   },
   setRegion(key,rect){
    const {regions}=get();
    const current=regions[key];
    if(rect===undefined){
     if(current===undefined)return;
     const next={...regions};
     delete next[key];
     set({regions:next});
     return;
    }
    if(current&&current.x===rect.x&&current.y===rect.y&&current.width===rect.width&&current.height===rect.height)return;
    set({regions:{...regions,[key]:rect}});
   },
  };
 });
}

/** Props an opener spreads onto its pressable so assistive tech hears that it shows a panel and whether it is shown. */
export interface PanelOpenerProps {
 readonly onPress:()=>void;
 readonly "aria-expanded":boolean;
 readonly accessibilityState:{readonly expanded:boolean};
}

/** Opener wiring for `id`: pressing toggles the panel; the expanded state follows the stack. */
export function panelOpenerProps(stack:PanelStack,id:string):PanelOpenerProps{
 const expanded=stack.getState().open.includes(id);
 return {onPress:()=>stack.getState().toggle(id),"aria-expanded":expanded,accessibilityState:{expanded}};
}

/** How a piece of chrome enters: duration and travel, already reduced when Reduce Motion is on. */
export interface ChromeMotion {readonly durationMs:number;readonly travel:number}

/**
 * Entrance motion for chrome. Panels use the `panelDock` duration and groups
 * the `popover` duration from Forge's motion profile; with Reduce Motion both
 * appear at once with no travel.
 */
export function chromeMotion(kind:"panel"|"group",reduceMotion:boolean):ChromeMotion{
 if(reduceMotion)return {durationMs:0,travel:0};
 return kind==="panel"
  ?{durationMs:tokens.duration.panelDock,travel:tokens.spacing.fixedElement}
  :{durationMs:tokens.duration.popover,travel:tokens.spacing.off5};
}

/**
 * Width a detached panel takes inside a canvas `available` points wide: the
 * requested width, never wider than the canvas less its insets on both sides,
 * and never narrower than one touch target.
 */
export function panelWidthFor(available:number,requested:number=tokens.chrome.panelWidth):number{
 const room=available-tokens.chrome.canvasInset*2;
 return Math.max(CHROME_TOUCH_TARGET,Math.min(requested,room));
}

/**
 * The content a {@linkcode ContextBar} shows for `context`, or `undefined`
 * when the host gave nothing for it (the bar then hides).
 */
export function contextContent<K extends string,V>(contexts:Partial<Record<K,V>>|undefined,context:K):V|undefined{
 if(!contexts||!Object.prototype.hasOwnProperty.call(contexts,context))return undefined;
 return contexts[context];
}

/** Inputs to {@linkcode placeAnchoredBar}. All rectangles share one coordinate space, normally the canvas container's. */
export interface AnchoredBarInput {
 /** The selection the bar points at (a caret is a zero-width rectangle). */
 readonly anchor:ChromeRect;
 /** The bar's measured size. */
 readonly bar:{readonly width:number;readonly height:number};
 /** Where the bar may go: the canvas minus anything it must stay inside. */
 readonly bounds:ChromeRect;
 /** Regions the bar must not cover: rulers, other floating groups, a heading above the selection. */
 readonly obstacles?:readonly ChromeRect[];
 /**
  * The hand holding the Pencil. The bar shifts to the other side of the
  * selection so the hand does not cover it. Omit to centre the bar.
  */
 readonly hand?:"left"|"right";
}

/** Where {@linkcode placeAnchoredBar} puts the bar. */
export interface AnchoredBarPlacement {
 /** Bar origin in the input coordinate space. */
 readonly x:number;
 readonly y:number;
 /** `above` puts the notch on the bar's bottom edge, pointing down at the selection; `below` the reverse. */
 readonly side:"above"|"below";
 /** Centre of the notch, measured from the bar's left edge. */
 readonly notchX:number;
}

function intersects(a:ChromeRect,b:ChromeRect):boolean{
 return a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
}
function clamp(value:number,min:number,max:number):number{
 return max<min?min:Math.min(max,Math.max(min,value));
}

/**
 * Places a contextual bar next to a selection with its notch pointing at it.
 * The bar goes above the selection unless that leaves the bounds or covers an
 * obstacle; then it flips below. When neither side is clear it takes the side
 * with more room and stays inside the bounds. Horizontally it centres on the
 * selection, or sits on the side away from the Pencil hand, and never leaves
 * the bounds. The notch stays clear of the bar's rounded corners.
 */
export function placeAnchoredBar({anchor,bar,bounds,obstacles=[],hand}:AnchoredBarInput):AnchoredBarPlacement{
 const offset=tokens.chrome.anchorGap+tokens.chrome.notch/2;
 const cornerClear=tokens.chrome.notch+tokens.chrome.groupPadding;
 const centre=anchor.x+anchor.width/2;
 const preferredX=hand==="right"?centre-bar.width+cornerClear:hand==="left"?centre-cornerClear:centre-bar.width/2;
 const x=clamp(preferredX,bounds.x,bounds.x+bounds.width-bar.width);
 const aboveY=anchor.y-offset-bar.height;
 const belowY=anchor.y+anchor.height+offset;
 const bottom=bounds.y+bounds.height;
 const clear=(y:number)=>y>=bounds.y&&y+bar.height<=bottom
  &&!obstacles.some(obstacle=>intersects({x,y,width:bar.width,height:bar.height},obstacle));
 let side:"above"|"below";
 if(clear(aboveY))side="above";
 else if(clear(belowY))side="below";
 else side=anchor.y-bounds.y>=bottom-(anchor.y+anchor.height)?"above":"below";
 const y=clamp(side==="above"?aboveY:belowY,bounds.y,bottom-bar.height);
 const notchX=clamp(centre-x,cornerClear,bar.width-cornerClear);
 return {x,y,side,notchX};
}
