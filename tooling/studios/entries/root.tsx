import type { CSSProperties, ReactNode } from 'react';
import { StudioUIProvider } from '../../../packages/studio-workspace/src/ui';
import { StudioBrandProvider, type StudioBrand } from '../../../packages/studio-workspace/src/brand-context';
import { studioUI } from '../../../apps/studio-preview/src/studio-ui';
import './studio.css';

export type { StudioBrand };
export interface StudioProps {
  /** URL of the folder that holds this package's files, e.g. `/forge/`. Same origin as the page. */
  readonly assets?: string;
  readonly brand?: StudioBrand;
  /** Called by the back button in the studio's bar. */
  readonly onExit?: () => void;
  readonly exitLabel?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const assetBase = (assets = '/forge/') => assets.replace(/\/*$/, '/');
export const exitProps = ({ onExit, exitLabel = 'Back' }: StudioProps) => ({ onExit: onExit ?? (() => {}), exitLabel });

/** Fills its parent. Every style the studio ships is scoped to this element. */
export function StudioRoot({ brand = {}, className, style, children }: Pick<StudioProps, 'brand' | 'className' | 'style'> & { children: ReactNode }) {
  return <div className={'forge-studio' + (className ? ' ' + className : '')} data-theme="dark"
    style={{ ...(brand.accent ? { '--studio-accent': brand.accent } : {}), ...style } as CSSProperties}>
    <StudioBrandProvider value={brand}><StudioUIProvider components={studioUI}>{children}</StudioUIProvider></StudioBrandProvider>
  </div>;
}
