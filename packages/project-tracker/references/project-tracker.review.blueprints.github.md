---
description: How the pr skill publishes a branch for review and reads its comments on GitHub; pull requests, their checks, and ownership.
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

## Comments

Needs: Pull requests

**The review unit** by its number, and its head branch checked out, which only a change needs:

```bash
gh pr view <number> --repo <owner>/<repo> --json number,title,state,isDraft,url,headRefName,baseRefName
gh pr checkout <number> --repo <owner>/<repo>
```

**Read.** Three commands, each to its own items file: the comments on lines, the comments on the whole, and the review texts.

```bash
gh api graphql --paginate -F owner=<owner> -F repo=<repo> -F number=<number> -f query='query($owner:String!,$repo:String!,$number:Int!,$endCursor:String){repository(owner:$owner,name:$repo){pullRequest(number:$number){reviewThreads(first:100,after:$endCursor){pageInfo{hasNextPage endCursor}nodes{id isResolved path line comments(first:100){nodes{author{login __typename}body url updatedAt}}}}}}}' --jq '.data.repository.pullRequest.reviewThreads.nodes[] | {id, kind: "line", url: .comments.nodes[0].url, path, line, resolved: .isResolved, comments: [.comments.nodes[] | {author: (.author.login // "ghost"), bot: (.author.__typename == "Bot"), body, at: .updatedAt}]}' > <lines file>
gh api --paginate "repos/<owner>/<repo>/issues/<number>/comments" --jq '.[] | {id: .node_id, kind: "general", url: .html_url, comments: [{author: (.user.login // "ghost"), bot: (.user.type == "Bot"), body: (.body // ""), at: .updated_at}]}' > <general file>
gh api --paginate "repos/<owner>/<repo>/pulls/<number>/reviews" --jq '.[] | select(.state != "PENDING") | {id: .node_id, kind: "review", url: .html_url, verdict: ({APPROVED: "approved", CHANGES_REQUESTED: "changes_requested", DISMISSED: "dismissed"}[.state]), comments: [{author: (.user.login // "ghost"), bot: (.user.type == "Bot"), body: (.body // ""), at: .submitted_at}]}' > <reviews file>
```

**Reply.** On a line thread, then on a comment on the whole or a review text:

```bash
gh api graphql -f query='mutation($id:ID!,$body:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$id,body:$body}){comment{url}}}' -f id=<id> -F body=@<file>
gh pr comment <number> --repo <owner>/<repo> --body-file <file>
```

**Resolve** a line thread; a comment on the whole and a review text have nothing to resolve:

```bash
gh api graphql -f query='mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{isResolved}}}' -f id=<id>
```

## Ownership

```bash
gh repo view <owner>/<repo> --json viewerPermission --jq .viewerPermission
```

- `ADMIN` is `owned`. The owner of a user-owned repository always has `ADMIN` on it, and so does a person who administers an organization's repository. Tested: `ADMIN` on a user-owned and an organization-owned repository the user runs, `READ` on another owner's public repository.
- `MAINTAIN`, `WRITE`, `TRIAGE`, `READ`, or an empty value is `not owned`.
- A non-zero exit (the repository cannot be found, or `gh` is logged out) means unknown.
