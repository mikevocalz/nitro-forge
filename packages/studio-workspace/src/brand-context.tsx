import { createContext, use, type ReactNode } from 'react';
import { APP_MARKS, type AppMarkId } from './app-manifest';

/** What a host app may rename or recolour. Anything left out keeps Forge's own. */
export interface StudioBrand {
  /** Shown beside the mark and in opening messages. */
  readonly name?: string;
  /** Any CSS colour. It carries state, so keep 4.5:1 against #28292d. */
  readonly accent?: string;
  /** Replaces the app icon in the header. Drawn at 28 px. */
  readonly mark?: ReactNode;
}

const BrandContext = createContext<StudioBrand>({});
export const StudioBrandProvider = BrandContext.Provider;

/** The host's name and mark for this studio, or Forge's defaults. */
export function useStudioBrand(id: Exclude<AppMarkId, 'suite'>): { name: string; mark: ReactNode } {
  const brand = use(BrandContext);
  return { name: brand.name ?? id[0]!.toUpperCase() + id.slice(1), mark: brand.mark ?? null };
}

/** The studio accent as CSS: the host's `--studio-accent` when set, else the icon hue. */
export const accentVar = (id: AppMarkId) => `var(--studio-accent, ${APP_MARKS[id].accent})`;
