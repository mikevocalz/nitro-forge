/// <reference lib="dom" />
import { useRef } from 'react';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useColorScheme } from 'react-native';
import { Button } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { WordCraftFrame } from '../../../packages/quill/embedding/wordcraft-frame.web';
import { brand, surfaces } from './brand';

export function WordCraftStudio() {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  // SPA navigation removes the iframe without the browser's normal leave-page prompt.
  // Ask the running editor; it accounts for both changed text and a pending save picker.
  usePreventRemove(true, ({ repeat }) => {
    const canLeave = frame.current?.contentWindow?.dispatchEvent(new Event('beforeunload', { cancelable: true })) ?? true;
    if (canLeave || window.confirm('Leave this document? Changes may be lost.')) repeat();
  });
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
  return <>
    <Stack.Screen options={{ headerShown: false, title: surfaces.workspaceTitle('Quill') }} />
    <WordCraftFrame frameRef={frame} src={base + '/engines/wordcraft/index.html'} title={surfaces.workspaceTitle('Quill')}
      theme={theme}
      leading={<Button title={surfaces.leading.label} variant="ghost" size="sm" cornerRadius={forgeRadius.sm}
        onPress={() => brand.engine ? router.push('/about') : router.replace('/')} />} />
  </>;
}
