import { WordCraftFrame } from '../../../packages/quill/embedding/wordcraft-frame.web';
import { StudioRoot, assetBase, exitProps, type StudioProps } from './root';

export type { StudioBrand, StudioProps } from './root';
export function QuillStudio(props: StudioProps & { readonly theme?: 'dark' | 'light' }) {
  const { onExit, exitLabel } = exitProps(props);
  return <StudioRoot {...props}><WordCraftFrame src={assetBase(props.assets) + 'engines/wordcraft/index.html'} title={props.brand?.name ?? 'Quill'}
    theme={props.theme ?? 'dark'} leading={props.onExit && <button type="button" className="qf-btn qf-text" onClick={onExit}>{exitLabel}</button>} /></StudioRoot>;
}
