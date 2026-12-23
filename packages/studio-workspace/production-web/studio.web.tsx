/// <reference lib="dom" />
import { lazy, Suspense, type CSSProperties } from 'react';
import { chromeCss, chromePalette, chromeVars } from '../../quill/embedding/quill-chrome.web';
import { APP_MARKS } from '../src/app-manifest';
import './desk.css';

const editors = {
  cadence: lazy(async () => ({ default: (await import('./cadence.web')).Cadence })),
  splice: lazy(async () => ({ default: (await import('./splice.web')).Splice })),
  folio: lazy(async () => ({ default: (await import('./folio.web')).Folio })),
};

type Props = {
  studio: keyof typeof editors;
  base: string;
  onExit(): void;
  exitLabel?: string;
  active?: boolean;
};

export function ProductionStudio({ studio, base, onExit, active = true, exitLabel = 'All apps' }: Props) {
  const Editor = editors[studio];
  return <div className="qf nf-production" 
    style={{ ...chromeVars(chromePalette('dark'), 'dark'), '--accent': APP_MARKS[studio].accent } as CSSProperties}>
    <style>{chromeCss}</style>
    <Suspense fallback={<div role="status" className="nf-loading">Opening {studio}…</div>}>
      <Editor key={studio} active={active} base={base} onExit={onExit} exitLabel={exitLabel} />
    </Suspense>
  </div>;
}
