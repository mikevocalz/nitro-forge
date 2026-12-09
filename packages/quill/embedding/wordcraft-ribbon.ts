/** Always-available ribbon tabs from the pinned WordCraft engine's ribbon::TABS. */
export const wordCraftRibbonTabs = [
  'File', 'Home', 'Insert', 'Draw', 'Design', 'Layout', 'References',
  'Mailings', 'Review', 'View', 'Developer', 'Citations', 'Help',
] as const;

export type WordCraftRibbonTab = typeof wordCraftRibbonTabs[number];

export function isWordCraftRibbonTab(tab: string): tab is WordCraftRibbonTab {
  return wordCraftRibbonTabs.some(candidate => candidate === tab);
}
