import { Stack } from 'expo-router';
import { PrismStudio } from '../../../packages/studio-workspace/prism-web/studio.web';
import { OfficeStudio } from '../../../packages/studio-workspace/office-web/studio.web';
import { brand, surfaces } from './brand';

export function OfficeBrowser({ studio }: { studio: 'pitch' | 'tally' | 'prism' }) {
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '') + '/';
  const props = { base, exitLabel: surfaces.leading.label, onExit: () => location.assign(base + (brand.engine ? 'about' : '')) };
  return <>
    <Stack.Screen options={{ headerShown: false, title: surfaces.workspaceTitle(studio === 'prism' ? 'Prism' : studio === 'pitch' ? 'Pitch' : 'Tally') }} />
    {studio === 'prism' ? <PrismStudio {...props} /> : <OfficeStudio studio={studio} {...props} />}
  </>;
}
