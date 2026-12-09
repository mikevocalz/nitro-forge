import type { ReactNode } from 'react';
import { WORDCRAFT_HOST_SETTINGS } from './wordcraft-config';
import { WordCraftBridgeProvider } from './wordcraft-bridge.web';
import { QuillShell } from './quill-shell.web';

/**
 * WordCraft's settings for Quill: its tab strip collapsed, no quick-access
 * toolbar, no Discord link, and no mini toolbar (Quill's selection bar takes
 * its place).
 */
const hostSettings = { ...WORDCRAFT_HOST_SETTINGS, miniToolbar: false } as const;

/**
 * The same-origin WordCraft release under Quill's floating chrome. WordCraft
 * runs its own file pickers, clipboard and download flows.
 * `leading` appears on the documents screen (for example a way back to the suite).
 */
export function WordCraftFrame({ src, title, theme, leading }: {
  src: string; title: string; theme: 'light' | 'dark'; leading?: ReactNode; trailing?: ReactNode;
}) {
  return <WordCraftBridgeProvider seed={hostSettings}>
    <QuillShell src={src} title={title} theme={theme} leading={leading} />
  </WordCraftBridgeProvider>;
}
