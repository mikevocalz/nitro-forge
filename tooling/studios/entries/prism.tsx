import { PrismStudio as Prism } from '../../../packages/studio-workspace/prism-web/studio.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function PrismStudio(props: StudioProps) {
  return <StudioRoot {...props}><Prism base={assetBase(props.assets)} studioName={props.brand?.name ?? 'Prism'} {...exitProps(props)} /></StudioRoot>;
}
