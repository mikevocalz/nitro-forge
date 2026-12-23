import {ToolRail,type RailTool} from "@nyc-tron/ui/components/shell/ToolRail";
import type {Rect2D} from "@nyc-tron/ui/components/overlays/popover-position";
import {FloatingGroup} from "./FloatingGroup.tsx";
import type {PanelStack} from "./chrome-model.ts";

export type {RailTool as ToolGroupTool,RailToolVariant as ToolGroupVariant,ToolIcon as ToolGroupIcon} from "@nyc-tron/ui/components/shell/ToolRail";

/** Props for {@linkcode ToolGroup}. */
export interface ToolGroupProps {
 /** Tools in display order. Tools with `variants` open a flyout on long press. */
 tools:readonly RailTool[];
 /** The selected tool or variant id. Exactly one tool reads as selected. */
 selectedId:string|undefined;
 /** Called with the id the user picked. The host owns selection and shortcuts. */
 onSelect:(id:string)=>void;
 /**
  * The canvas edge the group floats against. `left` and `right` stack the
  * tools vertically; `bottom` lays them in a row. Flyouts open away from it.
  */
 edge:"left"|"right"|"bottom";
 /** Accessible name. @default "Tools" */
 label?:string;
 /** Variant each grouped tool shows. @default each group's first variant */
 groupSelection?:Readonly<Record<string,string>>;
 /** Window regions flyouts may use (foldables, split view). @default the whole window */
 usableRegions?:readonly Rect2D[];
 /** Shows text labels beside icons; hit targets do not change. @default false */
 expanded?:boolean;
 /** Document or selection identity; a change abandons a pending flyout. */
 scope?:string;
 disabled?:boolean;
 /** Registers the group with a panel stack so tapping a tool never closes open panels. */
 stack?:PanelStack|undefined;
}

/**
 * A narrow set of icon tools with one selected, floating over the canvas.
 * This is NYC-Tron UI's `ToolRail` (44 pt toggles, flyouts for grouped tools,
 * one Tab stop with arrow-key focus on web, screen-reader actions for
 * variants) inside a {@linkcode FloatingGroup}. Forge adds the floating
 * surface: a 6 pt outer radius, a 1 pt `float-edge` border on every side and
 * the float shadow. The rail keeps its 4 pt tool radius and selected state.
 */
export function ToolGroup({
 tools,selectedId,onSelect,edge,label="Tools",groupSelection,usableRegions,expanded,scope,disabled,stack,
}:ToolGroupProps){
 const vertical=edge!=="bottom";
 return <FloatingGroup label={label} role="none" direction={vertical?"column":"row"} enterFrom={edge} stack={stack}
  regionKey={"tool-group:"+label} style={{padding:0,overflow:"hidden"}}>
  {/* The rail's own surface and edge border give way to the floating group's, which reaches 3:1 on page and desk. */}
  <ToolRail tools={tools} activeToolId={selectedId} onSelectTool={onSelect} edge={edge} label={label}
   {...(groupSelection?{groupSelection}:null)} {...(usableRegions?{usableRegions}:null)}
   {...(expanded!==undefined?{expanded}:null)} {...(scope!==undefined?{scope}:null)} {...(disabled!==undefined?{disabled}:null)}
   style={{borderWidth:0,backgroundColor:"transparent"}}/>
 </FloatingGroup>;
}
