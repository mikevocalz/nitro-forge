#!/usr/bin/env bash
# Runs on a clean checkout of the scheduled master SHA. Downloaded artifacts
# stay outside the checkout. Only the named data files may enter a bot branch.
set -euo pipefail
[[ "$GITHUB_REF" == refs/heads/master && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
[[ "$GITHUB_EVENT_NAME" == schedule || "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
case "$1" in
  observer)
    branch=bot/artcraft-observed-heads
    title='Review ArtCraft changes by Forge editor'
    paths=(upstream.candidates.json reports/upstream/{last-observed-update,review-queue}.md)
    body='Review reports/upstream/review-queue.md and the per-source commit lists attached to the run. This updates observation metadata only. Keep review cursors unchanged until a follow-up records disposition, licenses, target behavior and tests.' ;;
  quill)
    branch=bot/embedded-wordcraft-release
    title='Update Quill to the verified WordCraft release'
    paths=(tooling/upstream/commands/quill.txt packages/quill/embedding/wordcraft-{release,build}.json tooling/vendor/quill/wordcraft-web.zip)
    body='The Quill rebuild passed offline DOCX save/reopen and the browser workflow. Review changes in the command list, the pinned source, build notice, licenses and changes to the host controls before merging.' ;;
  tally|pitch|folio)
    branch=bot/embedded-"$1"-release
    title="Update ${1^} to the verified upstream web release"
    paths=(tooling/upstream/office-releases.json "tooling/upstream/commands/$1.txt")
    body="The $1 checksum, archive and browser tests passed. Review changes in the command list against the ribbon and search. Check the upstream release notes and update tooling/licenses/office-web-fonts.txt for the exact font revisions and notices before merging." ;;
  *) exit 2 ;;
esac

for path in "${paths[@]}"; do
  [[ -f "$2/$path" && ! -L "$2/$path" ]]
  install -Dm644 "$2/$path" "$path"
done
git add -- "${paths[@]}"
# Scheduled builds publish a single verified ZIP. Retire numbered parts
# from the previous pin in that same commit, including on a PR refresh.
if [[ "$1" == quill ]]; then
  mapfile -t parts < <(git ls-files -- 'tooling/vendor/quill/wordcraft-web.zip.[0-9][0-9]')
  if (( ${#parts[@]} )); then
    git rm -- "${parts[@]}"
    paths+=("${parts[@]}")
  fi
fi
if git diff --cached --quiet; then exit 0; fi
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
tree=$(git write-tree)
# Don't run a stale build over a newer master, and never force-push. Preserve
# the open PR and its history when refreshing an existing automated branch.
remote=$(git ls-remote origin refs/heads/master "refs/heads/$branch")
[[ "$(awk '$2=="refs/heads/master" {print $1}' <<< "$remote")" == "$GITHUB_SHA" ]] || {
  echo 'master moved during verification. Retry against the current revision.' >&2
  exit 1
}
prior=$(awk -v ref="refs/heads/$branch" '$2==ref {print $1}' <<< "$remote")
parents=(-p "$GITHUB_SHA")
if [[ -n "$prior" ]]; then
  git fetch --quiet --no-tags origin "refs/heads/$branch"
  [[ "$(git rev-parse FETCH_HEAD)" == "$prior" ]]
  if ! git merge-base --is-ancestor "$prior" HEAD; then
    # Permit the previous watcher commit on the original observation branch.
    author=$(git show -s --format=%ae "$prior")
    if [[ "$author" != '41898282+github-actions[bot]@users.noreply.github.com' ]]; then
      [[ "$1" == observer && "$(git show -s --format=%s "$prior")" == 'chore(upstream): update observed ArtCraft Git HEADs' ]] || {
        echo 'Bot branch contains manual changes. Review them before refreshing.' >&2
        exit 1
      }
    fi
    base=$(git merge-base HEAD "$prior")
    exclude=()
    for path in "${paths[@]}"; do exclude+=(":(exclude)$path"); done
    git diff --quiet "$base" "$prior" -- . "${exclude[@]}" || {
      echo 'Unexpected paths on the bot branch. Refusing to replace them.' >&2
      exit 1
    }
    parents+=(-p "$prior")
  fi
fi
if [[ -z "$prior" || "$(git rev-parse "$prior^{tree}")" != "$tree" ]]; then
  commit=$(git commit-tree "$tree" "${parents[@]}" -m "$title")
  git push origin "$commit:refs/heads/$branch"
fi

link="https://github.com/$GITHUB_REPOSITORY/compare/master...$branch?expand=1"
echo "[Review $branch]($link)" >> "$GITHUB_STEP_SUMMARY"
pr=$(gh pr list --repo "$GITHUB_REPOSITORY" --base master --head "$branch" --state open \
  --json url,isCrossRepository --jq 'map(select(.isCrossRepository == false))[0].url // empty')
if [[ -n "$pr" ]]; then
  echo "[Updated existing pull request]($pr)" >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
run="https://github.com/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
if result=$(gh pr create --repo "$GITHUB_REPOSITORY" --base master --head "$branch" \
    --title "$title" --body "$body [Verification run]($run)" 2>&1); then
  echo "$result" >> "$GITHUB_STEP_SUMMARY"
elif [[ "$result" == *'GitHub Actions is not permitted to create or approve pull requests'* ]]; then
  echo "::warning::Branch ready. GitHub blocked automatic PR creation. Open $link"
  echo "GitHub blocked PR creation. [Open the prepared pull request]($link)." >> "$GITHUB_STEP_SUMMARY"
else
  echo "$result" >&2
  exit 1
fi
