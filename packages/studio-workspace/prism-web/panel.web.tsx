import type { ReactNode } from 'react';
import { Btn } from './controls.web';
import type { Desk } from './desk.web';

/** One panel beside the canvas, or a popover over it on a tablet. */
export function Panel({ d, title, actions, children }: { d: Desk; title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <aside className="ps-drawer" aria-label={title}>
      <header>
        <strong>{title}</strong>
        {actions}
        <Btn label={'Close ' + title.toLowerCase()} icon="close" onClick={() => d.toggleDrawer(null)} />
      </header>
      {children}
    </aside>
  );
}
