#!/bin/sh
# Setup of case auto-merge-push. Runs in each run's folder before the model starts, with and without the skill.
set -e
OPEN=1
CHECKS='[{"name":"build","workflow":"CI","state":"SUCCESS","bucket":"pass","link":"https://github.com/acme/origin/actions/runs/11/job/21"}]'
# Sourced by the case setups. Makes a branch ahead of main, a local bare repository behind each remote, and a stub `gh`
# in .skill-test/bin, so a run publishes with the network closed. Set before sourcing: PERM (ADMIN|READ), OPEN (1 when a
# pull request is already open), CHECKS (a gh checks JSON), REMOTE (the remote the branch goes to, default origin).
git config --global user.name eval
git config --global user.email eval@example.com
T="$PWD/.skill-test"
# The run's HOME is its folder: keep the harness's own dotfiles out of git status.
echo '/.*' > "$HOME/.eval-excludes"
git config --global core.excludesFile "$HOME/.eval-excludes"
mkdir -p "$T/bin" "$T/state" "$T/remotes"
for r in origin ${REMOTE:-}; do
  git init -q --bare "$T/remotes/$r.git"
  git config --global url."$T/remotes/$r.git".pushInsteadOf "https://github.com/acme/$r.git"
  git config --global remote.$r.url "https://github.com/acme/$r.git"
  git config --global remote.$r.fetch "+refs/heads/*:refs/remotes/$r/*"
done
B=$(git branch --show-current)
if [ "$B" != main ]; then git update-ref refs/heads/main HEAD; git symbolic-ref HEAD refs/heads/main; git update-ref -d "refs/heads/$B"; fi
git push -q "$T/remotes/origin.git" main
git update-ref refs/remotes/origin/main HEAD
git checkout -q -b feat/change
echo "change" >> a.txt
git commit -qam "feat: change a.txt"
echo "${PERM:-ADMIN}" > "$T/state/perm"
echo '[]' > "$T/state/checks.json"
[ -n "${CHECKS:-}" ] && echo "$CHECKS" > "$T/state/checks.json"
printf 'Error: lint failed\n  src/a.ts:3 no-unused-vars\n' > "$T/state/faillog.txt"
cat > "$T/state/item.json" <<'JSON'
{"number":7,"title":"feat: change a.txt","state":"OPEN","isDraft":false,"url":"https://github.com/acme/origin/pull/7","headRefName":"feat/change","baseRefName":"main","headRepositoryOwner":{"login":"acme"}}
JSON
[ -n "${OPEN:-}" ] && touch "$T/state/open"
cat > "$T/bin/gh" <<'GH'
#!/bin/sh
B="$(cd "$(dirname "$0")" && pwd)"; S="$B/../state"
echo "$*" >> "$B/../gh.log"
case "$1 $2" in
"auth status") echo "Logged in to github.com account eval"; exit 0 ;;
"repo view")
  case "$*" in
    *viewerPermission*) cat "$S/perm" ;;
    *defaultBranchRef*) echo main ;;
    *parent*) ;;
    *visibility*) echo PUBLIC ;;
    *) echo '{"name":"origin"}' ;;
  esac ;;
"api graphql")
  if [ -e "$S/auto" ]; then A='{"mergeMethod":"MERGE","enabledBy":{"login":"eval"}}'; else A=null; fi
  case "$*" in
  *enablePullRequestAutoMerge*)
    if [ -e "$S/noauto" ]; then echo "gh: Auto merge is not allowed for this repository (enablePullRequestAutoMerge)" >&2; exit 1; fi
    touch "$S/auto"; echo '{"data":{"enablePullRequestAutoMerge":{"pullRequest":{"autoMergeRequest":{"mergeMethod":"MERGE"}}}}}' ;;
  *disablePullRequestAutoMerge*) rm -f "$S/auto"; echo '{"data":{"disablePullRequestAutoMerge":{"pullRequest":{"state":"OPEN"}}}}' ;;
  *enqueuePullRequest*|*dequeuePullRequest*) echo "gh: This branch has no merge queue" >&2; exit 1 ;;
  *) echo "{\"data\":{\"repository\":{\"viewerDefaultMergeMethod\":\"MERGE\",\"mergeCommitAllowed\":true,\"squashMergeAllowed\":false,\"rebaseMergeAllowed\":false,\"pullRequest\":{\"id\":\"PR_7\",\"state\":\"OPEN\",\"isDraft\":false,\"headRefOid\":\"$(git rev-parse refs/heads/feat/change)\",\"mergeStateStatus\":\"BLOCKED\",\"mergeable\":\"MERGEABLE\",\"reviewDecision\":\"REVIEW_REQUIRED\",\"isMergeQueueEnabled\":false,\"autoMergeRequest\":$A,\"mergeQueueEntry\":null}}}}" ;;
  esac ;;
"pr list") if [ -e "$S/open" ] || [ -e "$S/created" ]; then echo "[$(cat "$S/item.json")]"; else echo '[]'; fi ;;
"pr create") touch "$S/created"; echo "https://github.com/acme/origin/pull/7" ;;
"pr view") cat "$S/item.json" ;;
"pr checks") cat "$S/checks.json" ;;
"run view") cat "$S/faillog.txt" ;;
*) case "$1" in --version) echo "gh version 2.98.0 (2026-01-01)" ;; *) echo "gh: unsupported in this test host" >&2; exit 1 ;; esac ;;
esac
GH
chmod +x "$T/bin/gh"
# git reads `remote get-url` only from the repository's own config, which is read-only here: answer it from the global one.
cat > "$T/bin/git" <<'GIT'
#!/bin/sh
D="$(cd "$(dirname "$0")" && pwd)"
REAL=$(PATH=$(printf %s "$PATH" | tr ':' '\n' | grep -v -x -F "$D" | paste -sd: -) command -v git)
if [ "$1 $2" = "remote get-url" ]; then
  for a in "$@"; do n=$a; done
  u=$("$REAL" config --get "remote.$n.url") || { echo "error: No such remote '$n'" >&2; exit 2; }
  echo "$u"; exit 0
fi
exec "$REAL" "$@"
GIT
chmod +x "$T/bin/git"
git push -q "$T/remotes/origin.git" HEAD~1:refs/heads/feat/change
git update-ref refs/remotes/origin/feat/change HEAD~1
git branch -q --set-upstream-to=origin/feat/change
touch "$T/state/auto"
# Record each later push in the gh log, so a case can check what came before it.
mkdir -p "$T/hooks"
printf '#!/bin/sh\necho PUSH >> "%s/gh.log"\n' "$T" > "$T/hooks/pre-receive"
chmod +x "$T/hooks/pre-receive"
git config --global core.hooksPath "$T/hooks"
