import { Stack, useRouter } from 'expo-router';
import { useColorScheme } from 'react-native';
import { WordCraftFrame } from '../../../packages/quill/embedding/wordcraft-frame.web';
import { ChromeButton } from '../../../packages/quill/embedding/quill-chrome.web';
import { brand, surfaces } from './brand';
import { wordCraftWebEntry, returnToWebSuite } from './wordcraft-web-location';

/** Quill on the web: WordCraft's page under Forge's floating chrome, full-bleed with no header row. */
export function WordCraftStudio() {
  const router = useRouter();
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  const leading = surfaces.leading;
  return <>
    <Stack.Screen options={{ headerShown: false, title: surfaces.workspaceTitle('Quill') }} />
    <WordCraftFrame src={wordCraftWebEntry} title={surfaces.workspaceTitle('Quill')} theme={theme}
      leading={<ChromeButton label={leading.label} icon={leading.href === '/' ? 'back' : undefined} className="qf-text"
        onPress={() => brand.engine ? router.push('/about') : returnToWebSuite()}>
        <span>{leading.label}</span>
      </ChromeButton>} />
  </>;
}
