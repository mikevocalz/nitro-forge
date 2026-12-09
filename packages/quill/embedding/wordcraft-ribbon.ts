/** Always-available ribbon tabs from the pinned WordCraft engine's ribbon::TABS. */
export const wordCraftRibbonTabs = [
  'File', 'Home', 'Insert', 'Draw', 'Design', 'Layout', 'References',
  'Mailings', 'Review', 'View', 'Developer', 'Citations', 'Help',
] as const;

export type WordCraftRibbonTab = typeof wordCraftRibbonTabs[number];

export function isWordCraftRibbonTab(tab: string): tab is WordCraftRibbonTab {
  return wordCraftRibbonTabs.some(candidate => candidate === tab);
}

export const wordCraftDocumentTools = [
  { id: 'font', title: 'Font' }, { id: 'paragraph', title: 'Paragraph' },
  { id: 'insertTable', title: 'Insert table' }, { id: 'pageSetup', title: 'Page setup' },
  { id: 'crossReference', title: 'Cross-reference' }, { id: 'insertMergeField', title: 'Merge field' },
  { id: 'find', title: 'Find' }, { id: 'replace', title: 'Replace' },
  { id: 'wordCount', title: 'Word count' },
] as const;

export type WordCraftDocumentTool = typeof wordCraftDocumentTools[number]['id'];

export function isWordCraftDocumentTool(tool: string): tool is WordCraftDocumentTool {
  return wordCraftDocumentTools.some(item => item.id === tool);
}
