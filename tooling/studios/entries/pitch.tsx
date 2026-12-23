import { OfficeStudio } from '../../../packages/studio-workspace/office-web/studio.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function PitchStudio(props: StudioProps) {
  return <StudioRoot {...props}><OfficeStudio studio="pitch" base={assetBase(props.assets)} {...exitProps(props)} /></StudioRoot>;
}
