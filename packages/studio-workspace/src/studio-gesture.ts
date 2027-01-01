import type { DragPoint, DragTransportProps } from '@nyc-tron/ui/components/gestures/drag-transport';
import { forgeDragTransport } from './drag-transport';

/** @deprecated Use `forgeDragTransport` from `./drag-transport`, NYC-Tron's drag transport for this platform. */
export const StudioGesture = forgeDragTransport;
/** @deprecated Use `DragTransportProps` from `@nyc-tron/ui/components/gestures/drag-transport`. */
export type StudioGestureProps = DragTransportProps;
/** @deprecated Use `DragPoint` from `@nyc-tron/ui/components/gestures/drag-transport`. */
export type GesturePoint = DragPoint;
