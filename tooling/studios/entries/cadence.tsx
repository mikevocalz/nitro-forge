import { ProductionShell } from '../../../packages/studio-workspace/production-web/shell.web';
import { Cadence } from '../../../packages/studio-workspace/production-web/cadence.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function CadenceStudio(props: StudioProps) {
  return <StudioRoot {...props}><ProductionShell studio="cadence">
    <Cadence active base={assetBase(props.assets)} {...exitProps(props)} />
  </ProductionShell></StudioRoot>;
}
