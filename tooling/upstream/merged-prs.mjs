// The compare endpoint supplies the exact commit set, including direct pushes.
// Associated PRs are looked up by commit node ID in batches to stay below the
// Actions API budget. Only merges into this repo's observed branch qualify.
const hash = /^[a-f0-9]{40}$/;
const associationQuery = `query($ids:[ID!]!) {
  nodes(ids:$ids) { ... on Commit {
    oid associatedPullRequests(first:20) {
      pageInfo { hasNextPage }
      nodes { number title merged baseRefName repository { nameWithOwner } mergeCommit { oid } }
    }
  } }
}`;

export async function mergedPrs(change, getPage, getAssociations) {
  const commits = new Map();
  const warnings = [];
  let total = 0;
  for (let page = 1; ; page++) {
    const data = await getPage(page);
    if (page === 1 && data.status !== 'ahead') {
      return { prs: [], warnings: ['The upstream history diverged or was rewritten. Inspect the full comparison.'] };
    }
    total = data.total_commits;
    if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(data.commits)) throw Error('Invalid commit comparison');
    for (const item of data.commits) {
      if (!hash.test(item.sha) || !item.node_id) throw Error('Invalid commit in comparison');
      commits.set(item.sha, item.node_id);
    }
    if (commits.size === total) break;
    if (!data.commits.length || page >= 100) {
      warnings.push(`Enumerated ${commits.size} of ${total} commits. Follow the comparison for the remaining history.`);
      break;
    }
  }

  const prs = new Map();
  const ids = [...commits.values()];
  for (let i = 0; i < ids.length; i += 40) {
    const batch = ids.slice(i, i + 40);
    const nodes = await getAssociations(batch);
    if (!Array.isArray(nodes) || nodes.length !== batch.length) throw Error('Incomplete commit association response');
    for (const node of nodes) {
      if (!commits.has(node?.oid)) throw Error('Missing compared commit in PR associations');
      if (node.associatedPullRequests.pageInfo.hasNextPage) {
        warnings.push(`More than 20 associated PRs for commit ${node.oid}; inspect its comparison.`);
      }
      for (const pr of node.associatedPullRequests.nodes) {
        if (pr.merged && pr.repository?.nameWithOwner?.toLowerCase() === change.repository.toLowerCase()
            && pr.baseRefName === change.baseRef && commits.has(pr.mergeCommit?.oid)
            && Number.isSafeInteger(pr.number) && pr.number > 0) {
          prs.set(pr.number, { number: pr.number, title: pr.title });
        }
      }
    }
  }
  return { prs: [...prs.values()].sort((a, b) => a.number - b.number), warnings, total };
}

export async function inspectChange(change, request, token) {
  if (!token) return { prs: [], warnings: ['PR association lookup requires an authenticated GitHub run. Use the comparison for this range.'] };
  const comparison = '/repos/' + change.repository + '/compare/' + change.before + '...' + change.after;
  try {
    return await mergedPrs(change,
      page => request(comparison + '?per_page=100&page=' + page),
      async ids => {
        const result = await request('/graphql', { query: associationQuery, variables: { ids } });
        if (result.errors?.length || !result.data?.nodes) throw Error('GitHub could not resolve commit-to-PR associations');
        return result.data.nodes;
      });
  } catch (error) {
    return { prs: [], warnings: [`PR inventory incomplete (${error.message}). Inspect the full comparison.`] };
  }
}
