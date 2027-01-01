/// <reference lib="dom" />
import { lazy } from 'react';
import { ProductionShell } from './shell.web';

const editors = {
  cadence: lazy(async () => ({ default: (await import('./cadence.web')).Cadence })),
  splice: lazy(async () => ({ default: (await import('./splice.web')).Splice })),
};

type Props = {
  studio: keyof typeof editors;
  onExit(): void;
  exitLabel?: string;
  active?: boolean;
};

export function ProductionStudio({ studio, onExit, active = true, exitLabel = 'All apps' }: Props) {
  const Editor = editors[studio];
  return <ProductionShell studio={studio}>
    <Editor key={studio} active={active} onExit={onExit} exitLabel={exitLabel} />
  </ProductionShell>;
}
