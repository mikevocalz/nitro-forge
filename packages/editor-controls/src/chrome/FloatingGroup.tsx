import {useEffect,useRef,type ComponentRef,type ReactNode} from "react";
import {Animated,View,type ViewProps} from "react-native";
import {joinClasses} from "@nyc-tron/ui/components/styles";
import {forgeRadius} from "../radius.ts";
import {tokens} from "../tokens.ts";
import type {PanelStack} from "./chrome-model.ts";
import {useChromeEntrance} from "./chrome-motion.ts";

/** Props for {@linkcode FloatingGroup}. */
export interface FloatingGroupProps extends Omit<ViewProps,"children"|"role"> {
 children:ReactNode;
 /**
  * Lays the controls out in a row or a column.
  * @default "row"
  */
 direction?:"row"|"column";
 /**
  * `toolbar` for a set of commands (arrow keys move between them on web),
  * `group` for anything else, such as a label beside a value, `none` when
  * the child already carries the semantics (a ToolRail is its own toolbar).
  * @default "group"
  */
 role?:"toolbar"|"group"|"none";
 /** Accessible name, e.g. "Page tools". Required: a floating group is a landmark for VoiceOver users. */
 label:string;
 /**
  * The canvas edge the group sits nearest. It slides in from that side when
  * shown; with Reduce Motion it appears in place.
  * @default "bottom"
  */
 enterFrom?:"top"|"bottom"|"left"|"right";
 /**
  * Registers the group's window rectangle with this stack under `regionKey`,
  * so a tap on the group never closes the stack's panels.
  */
 stack?:PanelStack|undefined;
 /** Key for the registered region. @default label */
 regionKey?:string;
 className?:string;
 /** Drops surface, border, shadow and padding; layout and semantics stay. */
 unstyled?:boolean;
}

/**
 * A detached group of controls floating over a canvas. Outer radius 6 pt
 * (`rounded-card`), raised surface, hairline border and a small float shadow;
 * its controls keep their own 4 pt radius. The host positions it (absolute
 * placement, a column of groups, a safe-area inset); the group only draws
 * itself and its children.
 */
export function FloatingGroup({
 children,direction="row",role="group",label,enterFrom="bottom",stack,regionKey,className,unstyled=false,style,onLayout,...rest
}:FloatingGroupProps){
 const entrance=useChromeEntrance("group",true,enterFrom);
 const root=useRef<ComponentRef<typeof View>|null>(null);
 const key=regionKey??label;
 useEffect(()=>()=>stack?.getState().setRegion(key,undefined),[stack,key]);
 const styled=!unstyled;
 return <Animated.View {...rest} ref={root} role={role==="none"?undefined:role} aria-label={role==="none"?undefined:label}
  aria-orientation={role==="toolbar"?(direction==="row"?"horizontal":"vertical"):undefined}
  onLayout={event=>{
   onLayout?.(event);
   if(!stack)return;
   root.current?.measureInWindow((x,y,width,height)=>{
    if([x,y,width,height].every(Number.isFinite))stack.getState().setRegion(key,{x,y,width,height});
   });
  }}
  {...{className:joinClasses(styled&&"bg-surface-raised border-float-edge shadow-float-sm",className)}}
  style={[{
   flexDirection:direction,alignItems:"center",alignSelf:"flex-start",
   gap:tokens.chrome.groupGap,zIndex:tokens.z.chrome,
   borderRadius:forgeRadius.md,
   ...(styled?{padding:tokens.chrome.groupPadding,borderWidth:tokens.borderWidth.hairline}:null),
  },entrance,style]}>
  {children}
 </Animated.View>;
}
