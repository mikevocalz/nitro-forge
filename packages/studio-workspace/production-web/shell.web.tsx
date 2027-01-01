/// <reference lib="dom" />
import { Suspense, type CSSProperties, type ReactNode } from 'react';
import { chromeCss, chromePalette, chromeVars } from '../../quill/embedding/quill-chrome.web';
import { accentVar, useStudioBrand } from '../src/brand-context';
import { HoldHelp } from '../src/hold-help.web';
import './desk.css';
import './tablet.css';

export type ProductionId = 'cadence' | 'splice';

/** Frame, palette and styles for one editor. The packaged studios mount a single editor in it. */
export function ProductionShell({ studio, children }: { studio: ProductionId; children: ReactNode }) {
  const { name } = useStudioBrand(studio);
  return <div className="qf nf-production"
    style={{ ...chromeVars(chromePalette('dark'), 'dark'), '--accent': accentVar(studio) } as CSSProperties}>
    <style>{chromeCss}</style>
    <HoldHelp />
    <Suspense fallback={<div role="status" className="nf-loading">Opening {name}…</div>}>{children}</Suspense>
  </div>;
}
