import { ProductionShell } from '../../../packages/studio-workspace/production-web/shell.web';
import { Splice } from '../../../packages/studio-workspace/production-web/splice.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function SpliceStudio(props: StudioProps) {
  return <StudioRoot {...props}><ProductionShell studio="splice">
    <Splice active base={assetBase(props.assets)} {...exitProps(props)} />
  </ProductionShell></StudioRoot>;
}
