import {useEffect,useRef,type ComponentRef,type ReactNode} from "react";
import {Animated,Platform,Pressable,ScrollView,Text,View,type LayoutChangeEvent,type ViewProps} from "react-native";
import {useStore} from "zustand";
import {joinClasses} from "@nyc-tron/ui/components/styles";
import {forgeRadius} from "../radius.ts";
import {tokens} from "../tokens.ts";
import {unavailableState} from "../press-a11y.ts";
import {CHROME_TOUCH_TARGET,panelOpenerProps,type PanelDismissReason,type PanelOpenerProps,type PanelStack} from "./chrome-model.ts";
import {useChromeEntrance} from "./chrome-motion.ts";
import {FloatingGroup} from "./FloatingGroup.tsx";

/** Props for {@linkcode DetachedPanel}. */
export interface DetachedPanelProps extends Omit<ViewProps,"children"|"role"> {
 /** The stack that says whether this panel is open. */
 stack:PanelStack;
 /** This panel's id in `stack`. Openers toggle the same id. */
 id:string;
 /** Short header label, e.g. "Styles". Also the panel's accessible name. */
 label:string;
 children:ReactNode;
 /** Panel width in points. @default tokens.chrome.panelWidth */
 width?:number;
 /** Tallest the panel grows before its body scrolls. @default tokens.chrome.panelMaxHeight */
 maxHeight?:number;
 /** The side the panel opened from; it slides in from there. @default "right" */
 enterFrom?:"top"|"bottom"|"left"|"right";
 /** Called after the panel closes, with the reason, so the host can return focus to the opener. */
 onDismiss?:(reason:PanelDismissReason)=>void;
 className?:string;
}

/**
 * An instrument panel opened on demand. It has a small header label and no
 * title bar or close box: it closes when its opener is pressed again, on
 * Escape, on a tap outside every piece of chrome (see
 * {@linkcode DetachedPanelLayer}), or on the screen reader's escape gesture.
 * Panels are collapsed by default and several can be open at once; the last
 * one opened closes first on Escape. The host positions it, usually inside a
 * {@linkcode DetachedPanelColumn}.
 */
export function DetachedPanel({
 stack,id,label,children,width=tokens.chrome.panelWidth,maxHeight=tokens.chrome.panelMaxHeight,enterFrom="right",
 onDismiss,className,style,onLayout,...rest
}:DetachedPanelProps){
 const open=useStore(stack,state=>state.open.includes(id));
 const dismissed=useStore(stack,state=>state.lastDismissed);
 const entrance=useChromeEntrance("panel",open,enterFrom);
 const root=useRef<ComponentRef<typeof View>|null>(null);
 const regionKey="panel:"+id;
 const reported=useRef(dismissed);
 useEffect(()=>{
  if(dismissed===reported.current)return;
  reported.current=dismissed;
  if(dismissed?.id===id)onDismiss?.(dismissed.reason);
 },[dismissed,id,onDismiss]);
 useEffect(()=>{if(!open)stack.getState().setRegion(regionKey,undefined);},[open,stack,regionKey]);
 useEffect(()=>()=>stack.getState().setRegion(regionKey,undefined),[stack,regionKey]);
 if(!open)return null;
 return <Animated.View {...rest} ref={root} role="dialog" aria-modal={false} aria-label={label}
  onAccessibilityEscape={()=>stack.getState().close(id,"accessibility-escape")}
  onLayout={event=>{
   onLayout?.(event);
   root.current?.measureInWindow((x,y,w,h)=>{
    if([x,y,w,h].every(Number.isFinite))stack.getState().setRegion(regionKey,{x,y,width:w,height:h});
   });
  }}
  {...{className:joinClasses("bg-surface-raised border-float-edge shadow-float-md",className)}}
  style={[{width,maxHeight,borderRadius:forgeRadius.md,borderWidth:tokens.borderWidth.hairline,
   zIndex:tokens.z.panel,overflow:"hidden"},entrance,style]}>
  <View style={{paddingHorizontal:tokens.spacing.fixedInset,paddingTop:tokens.spacing.fixedElement,paddingBottom:tokens.spacing.fixedStack}}>
   <Text role="heading" aria-level={2} numberOfLines={1} {...{className:"text-text-muted"}}
    style={{fontSize:tokens.text.label,fontWeight:tokens.fontWeight.semibold}}>{label}</Text>
  </View>
  <ScrollView style={{flexGrow:0}} contentContainerStyle={{paddingHorizontal:tokens.spacing.fixedInset,
   paddingBottom:tokens.spacing.fixedInset,gap:tokens.spacing.fixedElement}}>
   {children}
  </ScrollView>
 </Animated.View>;
}

/** What {@linkcode usePanelOpener} returns: spread it onto the opener's pressable. */
export interface PanelOpenerBinding extends PanelOpenerProps {
 readonly ref:(node:ComponentRef<typeof View>|null)=>void;
 readonly onLayout:(event:LayoutChangeEvent)=>void;
}

/**
 * Wires a pressable as the opener of panel `id`: pressing toggles the panel,
 * the expanded state is announced, and the opener's rectangle is registered
 * with the stack so pressing it is never read as a tap outside the panel.
 * Openers inside a {@linkcode FloatingGroup} given the same `stack` are
 * already covered; this hook is for openers anywhere else.
 */
export function usePanelOpener(stack:PanelStack,id:string):PanelOpenerBinding{
 useStore(stack,state=>state.open.includes(id));
 const node=useRef<ComponentRef<typeof View>|null>(null);
 const regionKey="opener:"+id;
 useEffect(()=>()=>stack.getState().setRegion(regionKey,undefined),[stack,regionKey]);
 return {
  ...panelOpenerProps(stack,id),
  ref:value=>{node.current=value;},
  onLayout:()=>{
   node.current?.measureInWindow((x,y,width,height)=>{
    if([x,y,width,height].every(Number.isFinite))stack.getState().setRegion(regionKey,{x,y,width,height});
   });
  },
 };
}

/** One opener on a {@linkcode PanelRail}. */
export interface PanelRailEntry {
 /** Panel id in the rail's stack. */
 readonly id:string;
 /** Accessible name and the text shown when there is no icon, e.g. "Styles". */
 readonly label:string;
 /** Host-drawn glyph. Draw it for both states; the rail fills the button when the panel is open. */
 readonly icon?:ReactNode|((state:{open:boolean})=>ReactNode);
 /** Disables the opener and says why, e.g. "Open a document to see its outline". */
 readonly disabledReason?:string;
}

/** Props for {@linkcode PanelRail}. */
export interface PanelRailProps {
 stack:PanelStack;
 /** Openers in display order, top to bottom. */
 panels:readonly PanelRailEntry[];
 /** Accessible name. @default "Panels" */
 label?:string;
 /** The canvas edge the rail floats against. @default "right" */
 edge?:"left"|"right";
}

/**
 * A slim vertical rail of panel openers floating at the canvas edge. Each
 * opener is a 44 pt toggle that shows its panel's open state; several panels
 * can be open at once. The rail is registered with the stack, so pressing an
 * opener never counts as a tap outside the panels.
 */
export function PanelRail({stack,panels,label="Panels",edge="right"}:PanelRailProps){
 const ids=new Set<string>();
 for(const panel of panels){
  if(ids.has(panel.id))throw new Error(`Panel "${panel.id}" is on the rail twice.`);
  if(panel.label.trim()==="")throw new Error(`Panel "${panel.id}" needs a label.`);
  if(panel.disabledReason!==undefined&&panel.disabledReason.trim()==="")throw new Error(`Panel "${panel.id}" needs a reason it is disabled.`);
  ids.add(panel.id);
 }
 return <FloatingGroup label={label} role="toolbar" direction="column" enterFrom={edge} stack={stack} regionKey={"panel-rail:"+label}>
  {panels.map(panel=><RailOpener key={panel.id} stack={stack} entry={panel}/>)}
 </FloatingGroup>;
}

function RailOpener({stack,entry}:{stack:PanelStack;entry:PanelRailEntry}){
 const open=useStore(stack,state=>state.open.includes(entry.id));
 const disabled=entry.disabledReason!==undefined;
 const icon=typeof entry.icon==="function"?entry.icon({open}):entry.icon;
 // Disabled openers stay focusable so VoiceOver can read the reason.
 return <Pressable role="button" aria-label={disabled?entry.label+", unavailable":entry.label}
  aria-expanded={open} accessibilityState={{expanded:open,...unavailableState(disabled)}} accessibilityHint={entry.disabledReason}
  onPress={disabled?undefined:()=>stack.getState().toggle(entry.id)}
  {...{className:joinClasses("rounded-control focus-visible:ring-2 focus-visible:ring-focus",open?"bg-primary":"bg-surface-raised")}}
  style={{minWidth:CHROME_TOUCH_TARGET,minHeight:CHROME_TOUCH_TARGET,alignItems:"center",justifyContent:"center",
   opacity:disabled?tokens.opacity.disabled:1}}>
  {icon??<Text numberOfLines={1} {...{className:open?"text-on-primary":"text-text"}}
   style={{fontSize:tokens.text.micro,fontWeight:tokens.fontWeight.semibold}}>{entry.label}</Text>}
 </Pressable>;
}

/** Props for {@linkcode DetachedPanelColumn}. */
export interface DetachedPanelColumnProps extends ViewProps {
 children:ReactNode;
}

/**
 * Stacks open detached panels top to bottom with the chrome stack gap. It
 * passes touches through its empty space, so the canvas behind stays usable.
 */
export function DetachedPanelColumn({children,style,...rest}:DetachedPanelColumnProps){
 return <View {...rest} pointerEvents="box-none"
  style={[{flexDirection:"column",alignItems:"flex-end",gap:tokens.chrome.stackGap},style]}>{children}</View>;
}

/** A DOM document that can report pointer and key events, such as an embedded editor's iframe document. */
export interface ChromeEventDocument {
 addEventListener(type:"pointerdown"|"keydown",listener:(event:never)=>void,capture?:boolean):void;
 removeEventListener(type:"pointerdown"|"keydown",listener:(event:never)=>void,capture?:boolean):void;
}

/** Props for {@linkcode DetachedPanelLayer}. */
export interface DetachedPanelLayerProps extends ViewProps {
 stack:PanelStack;
 /** The canvas and the floating chrome over it. */
 children:ReactNode;
 /**
  * Web only: extra documents whose pointer presses are canvas taps and whose
  * Escape closes the top panel, e.g. a same-origin editor iframe's
  * `contentDocument`. A press there is always outside the chrome.
  */
 canvasDocuments?:readonly (ChromeEventDocument|null|undefined)[];
}

type WebPointer={clientX:number;clientY:number};
type WebKey={key:string;defaultPrevented?:boolean;preventDefault?:()=>void};
type WebGlobal={document?:ChromeEventDocument};

/**
 * Wraps a canvas and its chrome and closes detached panels on a tap outside
 * them and on Escape. It watches touches without claiming them, so the tap
 * still reaches the canvas.
 */
export function DetachedPanelLayer({stack,children,canvasDocuments,style,...rest}:DetachedPanelLayerProps){
 useEffect(()=>{
  if(Platform.OS!=="web")return;
  const page=(globalThis as WebGlobal).document;
  const onPointer=(event:WebPointer)=>{stack.getState().dismissOutside({x:event.clientX,y:event.clientY});};
  const onCanvasPointer=()=>{stack.getState().dismissAll("outside");};
  const onKey=(event:WebKey)=>{
   if(event.key!=="Escape"||event.defaultPrevented)return;
   if(stack.getState().dismissTop("escape")!==undefined)event.preventDefault?.();
  };
  const docs=(canvasDocuments??[]).filter((doc):doc is ChromeEventDocument=>!!doc);
  page?.addEventListener("pointerdown",onPointer as (event:never)=>void,true);
  page?.addEventListener("keydown",onKey as (event:never)=>void,true);
  for(const doc of docs){
   doc.addEventListener("pointerdown",onCanvasPointer as (event:never)=>void,true);
   doc.addEventListener("keydown",onKey as (event:never)=>void,true);
  }
  return ()=>{
   page?.removeEventListener("pointerdown",onPointer as (event:never)=>void,true);
   page?.removeEventListener("keydown",onKey as (event:never)=>void,true);
   for(const doc of docs){
    doc.removeEventListener("pointerdown",onCanvasPointer as (event:never)=>void,true);
    doc.removeEventListener("keydown",onKey as (event:never)=>void,true);
   }
  };
 },[stack,canvasDocuments]);
 return <View {...rest} style={[{flex:1},style]}
  onStartShouldSetResponderCapture={event=>{
   // Native: observe the touch, never take it. Web uses the listeners above.
   if(Platform.OS!=="web")stack.getState().dismissOutside({x:event.nativeEvent.pageX,y:event.nativeEvent.pageY});
   return false;
  }}>
  {children}
 </View>;
}
