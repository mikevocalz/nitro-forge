import {useEffect,useRef,type ReactNode} from "react";
import {AccessibilityInfo,Platform,View} from "react-native";
import {createStore,type StoreApi} from "zustand/vanilla";
import {useStore} from "zustand";
import {joinClasses} from "@nyc-tron/ui/components/styles";
import {ContextualToolbar,type ContextualToolbarItem} from "@nyc-tron/ui/components/shell/ContextualToolbar";
import {tokens} from "../tokens.ts";
import {FloatingGroup} from "./FloatingGroup.tsx";
import {contextContent,placeAnchoredBar,type AnchoredBarPlacement,type ChromeRect,type PanelStack} from "./chrome-model.ts";

export type {ContextualToolbarItem as ContextBarItem} from "@nyc-tron/ui/components/shell/ContextualToolbar";

/** Anchoring for {@linkcode ContextBar}: rectangles in the coordinate space of the bar's parent view. */
export interface ContextBarAnchor {
 /** The selection the bar points at. */
 readonly rect:ChromeRect;
 /** Where the bar may go, normally the canvas minus its rulers. */
 readonly bounds:ChromeRect;
 /** Regions the bar must not cover: both rulers, other floating groups, a heading above the selection. */
 readonly obstacles?:readonly ChromeRect[];
 /** The Pencil hand; the bar moves to the other side of the selection. */
 readonly hand?:"left"|"right";
}

/** Props for {@linkcode ContextBar}. `K` is the host's set of selection contexts. */
export interface ContextBarProps<K extends string> {
 /** The current selection context, e.g. `"text"` or `"table"`. */
 context:K;
 /** Accessible name of the bar, e.g. "Selection". */
 label:string;
 /**
  * Custom content per context. The bar shows the entry for `context` and
  * hides when there is none. Takes precedence over `items`.
  */
 contexts?:Partial<Record<K,ReactNode>>;
 /**
  * Declarative actions, each with `appliesTo` naming the contexts it belongs
  * to. Rendered by NYC-Tron UI's `ContextualToolbar`, which moves the lowest
  * priority items into "More" when the bar runs out of room.
  */
 items?:readonly ContextualToolbarItem[];
 /** Runs an action from `items`. Required with `items`. */
 onAction?:(id:string)=>void;
 /** Spoken when the context changes, e.g. `{table:"Table tools"}`. Contexts without a label change silently. */
 announce?:Partial<Record<K,string>>;
 /**
  * Floats the bar beside the selection with a notch pointing at it,
  * flipping below when the space above is taken. Without it the host places
  * the bar like any floating group.
  */
 anchor?:ContextBarAnchor;
 /** Unanchored only: the canvas edge the bar floats against; it slides in from there. @default "bottom" */
 edge?:"top"|"bottom";
 /** Registers the bar with a panel stack so tapping it never closes open panels. */
 stack?:PanelStack|undefined;
 /** Selection identity; a change abandons queued overflow menus. */
 scope?:string;
 isRTL?:boolean;
}

type Measured={size:{width:number;height:number}|undefined};

/**
 * One floating bar whose contents follow the selection. The host classifies
 * the selection and passes the context; the bar shows only what applies and
 * nothing when nothing does. Anchored, it points at the selection with a
 * notch. VoiceOver and TalkBack hear the new context when it changes; on web
 * the bar is a polite live region.
 */
export function ContextBar<K extends string>({
 context,label,contexts,items,onAction,announce,anchor,edge="bottom",stack,scope,isRTL,
}:ContextBarProps<K>){
 const custom=contextContent(contexts,context);
 const applicable=custom===undefined&&items?items.filter(item=>!item.appliesTo||item.appliesTo.includes(context)):[];
 const spoken=contextContent(announce,context);
 const previous=useRef<K|undefined>(undefined);
 const measured=useRef<StoreApi<Measured>|null>(null);
 if(!measured.current)measured.current=createStore<Measured>(()=>({size:undefined}));
 const size=useStore(measured.current,state=>state.size);
 useEffect(()=>{
  const changed=previous.current!==undefined&&previous.current!==context;
  previous.current=context;
  if(changed&&spoken&&Platform.OS!=="web")AccessibilityInfo.announceForAccessibility(spoken);
 },[context,spoken]);
 if(custom===undefined&&applicable.length===0)return null;
 if(items&&custom===undefined&&!onAction)throw new Error("ContextBar needs onAction to run its items.");
 const placement=anchor&&size?placeAnchoredBar({anchor:anchor.rect,bar:size,bounds:anchor.bounds,
  ...(anchor.obstacles?{obstacles:anchor.obstacles}:null),...(anchor.hand?{hand:anchor.hand}:null)}):undefined;
 const enterFrom=placement?(placement.side==="above"?"bottom":"top"):edge;
 return <FloatingGroup label={label} role={custom===undefined?"none":"toolbar"} enterFrom={enterFrom} stack={stack}
  regionKey={"context-bar:"+label} key={context}
  onLayout={event=>{
   const {width,height}=event.nativeEvent.layout;
   const current=measured.current!.getState().size;
   if(!current||current.width!==width||current.height!==height)measured.current!.setState({size:{width,height}});
  }}
  {...(Platform.OS==="web"?{"aria-live":"polite" as const}:null)}
  style={anchor?{position:"absolute",left:placement?.x??anchor.bounds.x,top:placement?.y??anchor.bounds.y,
   // Hidden until measured, so the first frame never shows the bar in the wrong place.
   ...(placement?null:{opacity:0})}:undefined}>
  {placement?<Notch placement={placement}/>:null}
  {custom!==undefined?custom:<ContextualToolbar items={applicable} selectionKind={context} label={label}
   onAction={onAction!} {...(scope!==undefined?{scope}:null)} {...(isRTL!==undefined?{isRTL}:null)}/>}
 </FloatingGroup>;
}

/**
 * A square turned 45 degrees, half outside the bar. Only its two outer sides
 * carry the edge colour, so the bar's border runs into the notch unbroken.
 */
function Notch({placement}:{placement:AnchoredBarPlacement}){
 const size=tokens.chrome.notch;
 const above=placement.side==="above";
 return <View pointerEvents="none" aria-hidden
  {...{className:joinClasses("bg-surface-raised border-float-edge")}}
  style={{position:"absolute",width:size,height:size,left:placement.notchX-size/2,
   ...(above?{bottom:-size/2}:{top:-size/2}),
   transform:[{rotate:"45deg"}],
   ...(above
    ?{borderRightWidth:tokens.borderWidth.hairline,borderBottomWidth:tokens.borderWidth.hairline}
    :{borderTopWidth:tokens.borderWidth.hairline,borderLeftWidth:tokens.borderWidth.hairline})}}/>;
}
