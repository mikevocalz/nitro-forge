/// <reference lib="dom" />
import { lazy } from 'react';
import { ProductionShell } from './shell.web';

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
  return <ProductionShell studio={studio}>
    <Editor key={studio} active={active} base={base} onExit={onExit} exitLabel={exitLabel} />
  </ProductionShell>;
}
