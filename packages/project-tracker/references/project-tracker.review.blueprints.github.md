---
description: How the pr skill publishes a branch for review on GitHub; pull requests, their checks, and ownership.
tags: [project-tracker, review, github]
implements: project-tracker.review.blueprints@1
extends: [default]
---

## Host

- Name: `github`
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

## Auto-merge

Needs: Pull requests

Read the pull request's merge state. The read was tested against GitHub; the mutations below follow GitHub's GraphQL schema and have not been run.

```bash
gh api graphql -f query='query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){viewerDefaultMergeMethod mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed pullRequest(number:$number){id state isDraft headRefOid mergeStateStatus mergeable reviewDecision isMergeQueueEnabled autoMergeRequest{mergeMethod enabledBy{login}} mergeQueueEntry{state position}}}}' -f owner=<owner> -f repo=<repo> -F number=<number>
```

- `state` `MERGED` is `merged`. Else a non-null `autoMergeRequest` or `mergeQueueEntry` is `on`, and `off` when both are null.
- What it waits for: `reviewDecision` `REVIEW_REQUIRED` or `CHANGES_REQUESTED` is a review; `mergeStateStatus` `BEHIND` is a branch behind its base, and `DIRTY` a merge conflict, neither of which the host fixes by itself; `isDraft` true is the draft; otherwise the checks still `pending`. A `mergeQueueEntry` is waiting in the merge queue, at its `position`.

Turn on. `<id>` is the pull request's `id`, and `<sha>` the approved head commit:

```bash
gh api graphql -f query='mutation($id:ID!,$sha:GitObjectID!,$method:PullRequestMergeMethod){enablePullRequestAutoMerge(input:{pullRequestId:$id,expectedHeadOid:$sha,mergeMethod:$method}){pullRequest{autoMergeRequest{mergeMethod}}}}' -f id=<id> -f sha=<sha> -f method=<method>
```

- `<method>` is `MERGE`, `SQUASH`, or `REBASE`: the one the user named, when the repository allows it (`mergeCommitAllowed`, `squashMergeAllowed`, `rebaseMergeAllowed`), else `viewerDefaultMergeMethod`.
- When `isMergeQueueEnabled` is true the queue picks the method: leave out `-f method=<method>`. When also `mergeStateStatus` is `CLEAN` or `HAS_HOOKS`, nothing is left to wait for before the queue, so add the pull request to it instead:

```bash
gh api graphql -f query='mutation($id:ID!,$sha:GitObjectID!){enqueuePullRequest(input:{pullRequestId:$id,expectedHeadOid:$sha}){mergeQueueEntry{state position}}}' -f id=<id> -f sha=<sha>
```

- Never turn it on with `gh pr merge`, `--auto` included: it merges at once when nothing is left to wait for.
- A refusal is a non-zero exit with GitHub's message, which is the reason. `Auto merge is not allowed for this repository` means the repository's "Allow auto-merge" setting is off. A message naming a `clean` or `unstable` status means nothing GitHub requires is left to wait for, so there is nothing to turn on; merging is the user's to do.

Turn off, the first when `autoMergeRequest` is set, the second when `mergeQueueEntry` is:

```bash
gh api graphql -f query='mutation($id:ID!){disablePullRequestAutoMerge(input:{pullRequestId:$id}){pullRequest{state}}}' -f id=<id>
gh api graphql -f query='mutation($id:ID!){dequeuePullRequest(input:{id:$id}){mergeQueueEntry{state}}}' -f id=<id>
```

- GitHub keeps auto-merge on when someone with write access pushes to the branch, and turns it off when someone without it does.

## Ownership

```bash
gh repo view <owner>/<repo> --json viewerPermission --jq .viewerPermission
```

- `ADMIN` is `owned`. The owner of a user-owned repository always has `ADMIN` on it, and so does a person who administers an organization's repository. Tested: `ADMIN` on a user-owned and an organization-owned repository the user runs, `READ` on another owner's public repository.
- `MAINTAIN`, `WRITE`, `TRIAGE`, `READ`, or an empty value is `not owned`.
- A non-zero exit (the repository cannot be found, or `gh` is logged out) means unknown.
