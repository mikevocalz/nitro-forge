// Match printed numbers without changing the PDF or the displayed excerpt.
// Only fold dashes between adjacent digits. Spaces may separate distinct IDs.
export function searchKey(value: string) {
  return value.trim().replace(/\s+/g, ' ')
    .replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10))
    .replace(/(\d)[‐‑‒–—−﹣－](?=\d)/g, '$1-')
    .toLowerCase();
}
