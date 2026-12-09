import { Stack, useRouter } from 'expo-router';
import { useColorScheme } from 'react-native';
import { Button } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { WordCraftFrame } from '../../../packages/quill/embedding/wordcraft-frame.web';
import { brand, surfaces } from './brand';
import { wordCraftWebEntry, returnToWebSuite } from './wordcraft-web-location';

export function WordCraftStudio() {
  const router = useRouter();
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  return <>
    <Stack.Screen options={{ headerShown: false, title: surfaces.workspaceTitle('Quill') }} />
    <WordCraftFrame src={wordCraftWebEntry} title={surfaces.workspaceTitle('Quill')}
      theme={theme}
      leading={<Button title={surfaces.leading.label} variant="ghost" size="sm" cornerRadius={forgeRadius.sm}
        onPress={() => brand.engine ? router.push('/about') : returnToWebSuite()} />} />
  </>;
}
