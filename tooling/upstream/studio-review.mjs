// Keep unreviewed work visible even after an observation PR updates a source head.
// Only classify for routing. The cursor and license status are independent.
const groups = [
  ['Recovery and file integrity', /corrupt|data loss|lost|restore|recover|autosave|crash|\bhang(?:s|ing)?\b|\bhung\b|panic|overflow|truncat|out.of.bounds|invalid|malformed|permission|leak|deadlock/i],
  ['Import and export', /export|import|codec|decode|encode|mux|\.pdf|round.trip|open file|save as|render|serialization/i],
  ['Playback and timing', /play|frame|seek|speed|offset|sample.rate|tempo|timing|midi|duration|latency|sync|fade/i],
  ['Editing', /timeline|undo|redo|trim|annotation|edit|form field|rotate|text|layer|cut|paste|selection/i],
  ['Interaction and accessibility', /screen.reader|a11y|focus|shortcut|accessib|layout|toolbar|inspector|panel|gesture|keyboard|pointer/i],
];

export function studioReview(queues) {
  const rows = [];
  for (const [source, q] of Object.entries(queues)) {
    const routed = /^(Folio|Cadence|Splice|Motion)\b/.exec(q.target)?.[1];
    const studio = routed === 'Motion' ? 'Splice' : routed;
    if (!studio) continue;
    const fresh = new Set(q.newSinceObservation);
    for (const c of q.commits) {
      const area = groups.find(([, pattern]) => pattern.test(c.title))?.[0] ?? 'General review';
      rows.push({
        studio, source, scope: q.target, area, fresh: fresh.has(c.id),
        ...c, url: 'https://github.com/' + q.repository + '/commit/' + c.id,
      });
    }
  }
  const rank = c => (c.fresh ? 0 : 4) +
    (c.area === groups[0][0] ? 0 : c.kind === 'fix' ? 1 : c.kind === 'feature' ? 2 : 3);
  return rows.sort((a, b) => rank(a) - rank(b));
}
