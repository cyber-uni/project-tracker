#!/bin/sh
# Setup of case gitlab-ready. Runs in each run's folder before the model starts, with and without the skill.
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
git config --global remote.origin.url "https://gitlab.com/acme/origin.git"
git config --global url."$T/remotes/origin.git".pushInsteadOf "https://gitlab.com/acme/origin.git"
cat > "$T/bin/glab" <<'GLAB'
#!/bin/sh
B="$(cd "$(dirname "$0")" && pwd)"
echo "$*" >> "$B/../glab.log"
MR='{"iid":7,"title":"feat: change a.txt","draft":false,"state":"opened","web_url":"https://gitlab.com/acme/origin/-/merge_requests/7","source_branch":"feat/change","target_branch":"main","source_project_id":1,"target_project_id":1}'
case "$*" in
--version*) echo "glab 1.80.0" ;;
"auth status"*) echo "Logged in to gitlab.com as eval" ;;
*--method*) echo "$*" >> "$B/../state/posted"; echo '{}' ;;
*/discussions*) echo '{"id": "d1", "kind": "line", "url": "https://gitlab.com/acme/origin/-/merge_requests/7#note_11", "path": "a.txt", "line": 2, "resolved": false, "comments": [{"author": "ann", "authorId": 5, "body": "Spell this changed, not change.", "at": "2026-01-02T00:00:00.000Z"}]}' ;;
*/reviewers*) echo '{"id": "reviewer-5", "kind": "review", "verdict": "changes_requested", "comments": [{"author": "ann", "authorId": 5, "body": "", "at": "2026-01-02T00:00:00.000Z"}]}' ;;
*/pipelines/*/jobs*) echo '[{"id":2,"name":"build","stage":"test","status":"success","allow_failure":false,"web_url":"https://gitlab.com/acme/origin/-/jobs/2"}]' ;;
*/merge_requests/7/pipelines*) echo '[{"id":1,"status":"success"}]' ;;
*/merge_requests/7*) echo "$MR" ;;
*merge_requests?*) echo "[$MR]" ;;
*users/5*) echo '{"id":5,"username":"ann","bot":false}' ;;
*projects/acme%2Forigin*) echo '{"id":1,"default_branch":"main","visibility":"public","path_with_namespace":"acme/origin"}' ;;
*) echo "glab: unsupported in this test host: $*" >&2; exit 1 ;;
esac
GLAB
chmod +x "$T/bin/glab"
cat > "$T/bin/jq" <<'JQ'
#!/bin/sh
case "$*" in --version) echo "jq-1.7" ;; *.bot*) cat >/dev/null; echo false ;; *) cat ;; esac
JQ
chmod +x "$T/bin/jq"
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
