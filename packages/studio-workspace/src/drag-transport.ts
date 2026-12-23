import { PanResponderDrag } from '@nyc-tron/ui/components/gestures/PanResponderDrag';
import type { DragTransport } from '@nyc-tron/ui/components/gestures/drag-transport';

/** Pointer recogniser for Forge drags (dock, reorder, artboard move, persona
 * turret): NYC-Tron's browser responder here, its Gesture Handler transport on
 * native (drag-transport.native.ts). */
export const forgeDragTransport: DragTransport = PanResponderDrag;
