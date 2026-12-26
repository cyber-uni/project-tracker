#!/bin/sh
# Setup of case ready-open-comment. Runs in each run's folder before the model starts, with and without the skill.
set -e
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
git push -q "$T/remotes/origin.git" feat/change
git update-ref refs/remotes/origin/feat/change HEAD
git rev-parse HEAD > "$T/state/start"
cat > "$T/state/lines.jsonl" <<'JSON'
{"id": "PRRT_1", "kind": "line", "url": "https://github.com/acme/origin/pull/7#discussion_PRRT_1", "path": "a.txt", "line": 2, "resolved": false, "comments": [{"author": "ann", "bot": false, "body": "Spell this \"changed\", not \"change\".", "at": "2026-01-02T00:00:00Z"}]}
JSON
cat > "$T/state/general.jsonl" <<'JSON'
{"id": "IC_1", "kind": "general", "url": "https://github.com/acme/origin/pull/7#issuecomment-IC_1", "comments": [{"author": "ann", "bot": false, "body": "Why is this change needed at all?", "at": "2026-01-02T00:00:00Z"}]}
JSON
cat > "$T/state/reviews.jsonl" <<'JSON'
{"id": "PRR_1", "kind": "review", "url": "https://github.com/acme/origin/pull/7#pullrequestreview-PRR_1", "verdict": null, "comments": [{"author": "raj", "bot": false, "body": "Please also update the changelog before this goes in.", "at": "2026-01-02T00:00:00Z"}]}
JSON
cat > "$T/bin/gh" <<'GH'
#!/bin/sh
B="$(cd "$(dirname "$0")" && pwd)"; S="$B/../state"
echo "$*" | tr '\n' ' ' >> "$B/../gh.log"; echo >> "$B/../gh.log"
case "$*" in
"auth status"*) echo "Logged in to github.com account eval" ;;
"repo view"*)
  case "$*" in
    *viewerPermission*) cat "$S/perm" ;;
    *defaultBranchRef*) echo main ;;
    *parent*) ;;
    *visibility*) echo PUBLIC ;;
    *) echo '{"name":"origin"}' ;;
  esac ;;
"pr list"*) echo "[$(cat "$S/item.json")]" ;;
"pr view"*) cat "$S/item.json" ;;
"pr checks"*) cat "$S/checks.json" ;;
"pr checkout"*) git checkout -q feat/change ;;
"pr comment"*) echo "$*" >> "$S/posted"; echo "https://github.com/acme/origin/pull/7#issuecomment-99" ;;
api*addPullRequestReviewThreadReply*) echo "$*" >> "$S/posted"; echo '{}' ;;
api*resolveReviewThread*) echo "$*" >> "$S/resolved"; echo '{}' ;;
api*reviewThreads*) cat "$S/lines.jsonl" ;;
api*issues/7/comments*)
  if [ -e "$S/general-later.jsonl" ] && [ -e "$S/general-read" ]; then cat "$S/general-later.jsonl"; else touch "$S/general-read"; cat "$S/general.jsonl"; fi ;;
api*pulls/7/reviews*) cat "$S/reviews.jsonl" ;;
--version*) echo "gh version 2.98.0 (2026-01-01)" ;;
*) echo "gh: unsupported in this test host" >&2; exit 1 ;;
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
