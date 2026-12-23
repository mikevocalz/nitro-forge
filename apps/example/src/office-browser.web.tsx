import { ProductionStudio } from '../../../packages/studio-workspace/production-web/studio.web';
import { Stack } from 'expo-router';
import { PrismStudio } from '../../../packages/studio-workspace/prism-web/studio.web';
import { OfficeStudio } from '../../../packages/studio-workspace/office-web/studio.web';
import { brand, surfaces } from './brand';
import { getEditorConfig } from './editors';

export function OfficeBrowser({ studio }: { studio: 'pitch' | 'tally' | 'prism' | 'folio' | 'cadence' | 'splice' }) {
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '') + '/';
  const title = surfaces.workspaceTitle(getEditorConfig(studio).title);
  const props = { base, exitLabel: surfaces.leading.label, onExit: () => location.assign(base + (brand.engine ? 'about' : '')) };
  return <>
    <Stack.Screen options={{ headerShown: false, title }} />
    {studio === 'prism' ? <PrismStudio {...props} studioName={title} /> : studio === 'pitch' || studio === 'tally' || studio === 'folio' ? <OfficeStudio studio={studio} {...props} /> : <ProductionStudio studio={studio} {...props} />}
  </>;
}
