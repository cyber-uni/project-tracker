#!/bin/sh
# Setup of case no-comments-section. Runs in each run's folder before the model starts, with and without the skill.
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
JSON
cat > "$T/state/general.jsonl" <<'JSON'
JSON
cat > "$T/state/reviews.jsonl" <<'JSON'
JSON
mkdir -p .agents/references
cat > .agents/references/project-tracker.routing.md <<'MD'
---
description: Where this project's work and reviews go.
---

## Routes

| Level | Category | Tracker |
| --- | --- | --- |
| any | any | project-tracker/project-tracker.blueprints.github |

## Moves

| From | To | Source after the move |
| --- | --- | --- |

## Review

| Host | Remote |
| --- | --- |
| project-tracker.review.blueprints.acme | origin |
MD
cat > .agents/references/project-tracker.review.blueprints.acme.md <<'MD'
---
description: How the pr skill publishes a branch for review on GitHub; pull requests, their checks, and ownership.
tags: [project-tracker, review, github]
implements: project-tracker.review.blueprints@1
---

## Host

- Name: `acme`
- Visibility: the repository's: `gh repo view <owner>/<repo> --json visibility --jq .visibility` prints `PUBLIC`, `PRIVATE`, or `INTERNAL`; only `PUBLIC` is public.
- Needs `gh` 2.98.0 or later, the version `project-tracker.blueprints.github` is written against. Check with `gh --version`; when older, tell the user to upgrade and stop.

## Detect

- The remote's host is `github.com`: `git remote get-url <remote>`, where `<remote>` is `origin` or the routing's `## Review` remote.
- `gh auth status` succeeds. When `gh` is missing or logged out, run the `init-buddy` skill if it is installed; otherwise tell the user to install and log in.
- The pushed repository is the one the remote names. The repository under review, `<owner>/<repo>` below, is the same one, or its parent when it is a fork: `gh repo view <pushed> --json parent --jq '.parent | "\(.owner.login)/\(.name)"'` prints the parent, and nothing for a repository that is no fork. Pass `<owner>/<repo>` as `--repo` on every `gh` call.

## Find review

Needs: Pull requests

```bash
gh pr list --repo <owner>/<repo> --head <branch> --state open --json number,title,state,isDraft,url,headRefName,baseRefName,headRepositoryOwner
```

- Each entry is a review ref: `number` is the `id`, `headRefName` the `head`, `baseRefName` the `base`; `state` is `draft` when `isDraft` is true, else `open`.
- `--head` takes a bare branch name, so a fork's branch of the same name also matches: keep only entries whose `headRepositoryOwner.login` is the owner of the pushed repository.
- An empty list means no review unit is open for the branch.

## Publish

Needs: Pull requests

Push the branch, then open its pull request:

```bash
git push --set-upstream <remote> <branch>
gh pr create --repo <owner>/<repo> --base <base> --head <head> --title "<title>" --body-file <file>
gh pr view <url> --repo <owner>/<repo> --json number,title,state,isDraft,url,headRefName,baseRefName
```

- `<remote>` is `origin`, or the routing's `## Review` remote. `<head>` is `<branch>` when the pushed repository is `<owner>/<repo>`, and `<fork owner>:<branch>` when it is a fork.
- `<base>` is the repository's default branch unless the user names another: `gh repo view <owner>/<repo> --json defaultBranchRef --jq .defaultBranchRef.name`.
- When the repository has a pull request template (`.github/pull_request_template.md`, `.github/PULL_REQUEST_TEMPLATE.md`, or `docs/` or the root holding one of those names), the body keeps its sections, in order.
- Add `--draft` only when the user asks for a draft.
- `gh pr create` prints the URL; `gh pr view` turns it into the review ref. When it fails, run `Find review` before any retry: a pull request it left behind is the one to report.
- A rejected push (the remote has commits the branch lacks) is not forced: report it and stop.

## Checks

Needs: Pull requests

```bash
gh pr checks <number> --repo <owner>/<repo> --json name,workflow,state,bucket,link
```

- Each entry is a check ref: `name`, prefixed with `workflow` and ` / ` when `workflow` is set. `bucket` maps to the `result`: `pass` is `pass`, `fail` is `fail`, `pending` is `pending`, `skipping` is `skipped`, `cancel` is `cancelled`. `link` is the `url`.
- The command exits non-zero when a check failed or is pending, and still prints the JSON; only a missing JSON output is an error. `no checks reported` means none has started: right after `Publish`, read again after a minute before reporting none.
- None is pending when no entry's `bucket` is `pending`.
- Log of a failing check: when its `link` has the form `https://github.com/<owner>/<repo>/actions/runs/<run>/job/<job>`, read the failed steps with `gh run view --job <job> --repo <owner>/<repo> --log-failed`. Any other link (a check from an app outside GitHub Actions) has no log `gh` can read: its `log` is the link.

## Ownership

```bash
gh repo view <owner>/<repo> --json viewerPermission --jq .viewerPermission
```

- `ADMIN` is `owned`. The owner of a user-owned repository always has `ADMIN` on it, and so does a person who administers an organization's repository. Tested: `ADMIN` on a user-owned and an organization-owned repository the user runs, `READ` on another owner's public repository.
- `MAINTAIN`, `WRITE`, `TRIAGE`, `READ`, or an empty value is `not owned`.
- A non-zero exit (the repository cannot be found, or `gh` is logged out) means unknown.
MD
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
