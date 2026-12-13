import { Stack } from 'expo-router';
import { OfficeStudio } from '../../../packages/studio-workspace/office-web/studio.web';
import { brand, surfaces } from './brand';

export function OfficeBrowser({ studio }: { studio: 'pitch' | 'tally' }) {
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '') + '/';
  return <>
    <Stack.Screen options={{ headerShown: false, title: surfaces.workspaceTitle(studio === 'pitch' ? 'Pitch' : 'Tally') }} />
    <OfficeStudio studio={studio} base={base} exitLabel={surfaces.leading.label}
      onExit={() => location.assign(base + (brand.engine ? 'about' : ''))} />
  </>;
}
