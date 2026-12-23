import { ProductionShell } from '../../../packages/studio-workspace/production-web/shell.web';
import { Folio } from '../../../packages/studio-workspace/production-web/folio.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function FolioStudio(props: StudioProps) {
  return <StudioRoot {...props}><ProductionShell studio="folio">
    <Folio active base={assetBase(props.assets)} {...exitProps(props)} />
  </ProductionShell></StudioRoot>;
}
