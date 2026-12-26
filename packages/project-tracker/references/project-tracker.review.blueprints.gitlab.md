---
description: How the pr skill publishes a branch for review and reads its comments on GitLab; merge requests, their pipelines, and ownership.
tags: [project-tracker, review, gitlab]
implements: project-tracker.review.blueprints@1
extends: [default]
---

## Host

- Name: `gitlab`
- Visibility: public for a `public` project; private for an `internal` or `private` one. Read it with `glab api "projects/<project-enc>" | jq -r .visibility`.
- Needs `glab`, logged in to the host, and `jq`. Check with `glab --version`, `glab auth status --hostname <host>`, and `jq --version`. Every call goes through `glab api`.
- Untested: no command in this reference has run against a GitLab instance. They follow GitLab's documentation. Until each is checked, show the user the command and its output, and stop on any error instead of improvising.

Placeholders used below: `<host>` is the remote's host; `<project>` is the full path (`group/sub/project`) of the project under review, `<push-project>` that of the project the branch is pushed to, and `<project-enc>` and `<push-project-enc>` the same with each `/` written `%2F`; `<iid>` is the number shown in the URL. Pass `--hostname <host>` on every `glab api` call outside the repository's own directory.

## Detect

- The remote's host is `gitlab.com`, or `glab auth status --hostname <host>` succeeds for a self-managed host: `git remote get-url <remote>`, where `<remote>` is `origin` or the routing's `## Review` remote. *(untested)*
- `glab auth status --hostname <host>` succeeds. When `glab` is missing or logged out, run the `init-buddy` skill if it is installed; otherwise tell the user to install `glab` and run `glab auth login --hostname <host>`.
- The pushed project, `<push-project>`, is the one the remote names. The project under review, `<project>` below, is the same one, or the one it was forked from: `glab api "projects/<push-project-enc>" | jq -r '.forked_from_project.path_with_namespace // empty'` prints that project, and nothing for a project that is no fork. *(untested)*

## Find review

Needs: Merge requests

```bash
glab api "projects/<project-enc>/merge_requests?state=opened&source_branch=<branch>" | jq '[.[] | {iid, title, draft, web_url, source_branch, target_branch, source_project_id}]'
```

- Each entry is a review ref *(untested)*: `iid` is the `id`, `source_branch` the `head`, `target_branch` the `base`, `web_url` the `url`; `state` is `draft` when `draft` is true, else `open`.
- A fork's branch of the same name also matches: keep only entries whose `source_project_id` is the id of the pushed project (`glab api "projects/<push-project-enc>" | jq .id`).
- An empty list means no merge request is open for the branch.

## Publish

Needs: Merge requests

Push the branch, then open its merge request *(untested)*:

```bash
git push --set-upstream <remote> <branch>
glab api --method POST "projects/<project-enc>/merge_requests" -f source_branch=<branch> -f target_branch=<base> -f title="<title>" -F description=@<file>
```

- `<remote>` is `origin`, or the routing's `## Review` remote. When the remote is a fork, call the fork's project (`<push-project-enc>`) and add `-F target_project_id=<id>` with the id of the project under review.
- `<base>` is the project's default branch unless the user names another: `glab api "projects/<project-enc>" | jq -r .default_branch`.
- When the project has a merge request template (`.gitlab/merge_request_templates/Default.md`), the body keeps its sections, in order.
- For a draft, which only the user asks for, start the title with `Draft: `.
- The response is the merge request: read the review ref from it as `Find review` does. When the call fails, run `Find review` before any retry: a merge request it left behind is the one to report. A `409` means one is already open for the branch.
- A rejected push (the remote has commits the branch lacks) is not forced: report it and stop.

## Checks

Needs: Pipelines

Read the merge request's latest pipeline, then its jobs *(untested)*:

```bash
glab api "projects/<project-enc>/merge_requests/<iid>/pipelines" | jq '.[0] | {id, status}'
glab api "projects/<project-enc>/pipelines/<pipeline id>/jobs?per_page=100" | jq '[.[] | {id, name, stage, status, allow_failure, web_url}]'
```

- Each job is a check ref: `name` is `<stage> / <name>`, `web_url` the `url`. `status` maps to the `result`: `success` is `pass`; `failed` is `fail` (say "allowed to fail" when `allow_failure` is true); `created`, `waiting_for_resource`, `preparing`, `pending`, `running`, and `scheduled` are `pending`; `skipped` and `manual` are `skipped`; `canceled` is `cancelled`.
- An empty pipeline list means none has started: right after `Publish`, read again after a minute before reporting none.
- None is pending when no job maps to `pending`.
- Log of a failing job: `glab api "projects/<project-enc>/jobs/<job id>/trace"` prints its log as text; report its last lines, from the first error.

## Comments

Needs: Merge requests

All of it is *(untested)*.

**The review unit** by its number, and its head branch checked out, which only a change needs. For a merge request from a fork, stop and say its branch is not on this remote:

```bash
glab api "projects/<project-enc>/merge_requests/<iid>" | jq '{iid, title, draft, state, web_url, source_branch, target_branch, source_project_id, target_project_id}'
git fetch <remote> <source branch> && git switch <source branch>
```

**Read.** Two commands, each to its own items file: the discussions (comments on lines and on the whole), and the reviewers' verdicts. GitLab has no review text apart from a discussion.

```bash
glab api --paginate "projects/<project-enc>/merge_requests/<iid>/discussions?per_page=100" | jq -c '.[] | .id as $id | [.notes[] | select(.system | not)] | select(length > 0) | {id: $id, kind: (if any(.[]; .position != null) then "line" else "general" end), url: "<web_url>#note_\(.[0].id)", path: .[0].position.new_path, line: .[0].position.new_line, resolved: (any(.[]; .resolvable) and all(.[] | select(.resolvable); .resolved)), comments: [.[] | {author: .author.username, authorId: .author.id, body, at: .updated_at}]}' > <discussions file>
glab api --paginate "projects/<project-enc>/merge_requests/<iid>/reviewers" | jq -c '.[] | select(.state == "requested_changes" or .state == "approved") | {id: "reviewer-\(.user.id)", kind: "review", verdict: (if .state == "approved" then "approved" else "changes_requested" end), comments: [{author: .user.username, authorId: .user.id, body: "", at: .created_at}]}' > <reviewers file>
```

A note does not say whether a bot wrote it. Ask once per author, and name each bot to the script with `--bot <username>`; an author not answered for is a person:

```bash
glab api "users/<author id>" | jq -r .bot
```

**Reply**, on a line thread or a comment on the whole:

```bash
glab api --method POST "projects/<project-enc>/merge_requests/<iid>/discussions/<id>/notes" -F body=@<file>
```

**Resolve** a thread:

```bash
glab api --method PUT "projects/<project-enc>/merge_requests/<iid>/discussions/<id>?resolved=true"
```

## Ownership

Read the logged-in user's id, then that user's access level on the project, counting access inherited from its groups *(untested)*:

```bash
glab api user | jq -r .id
glab api "projects/<project-enc>/members/all/<user id>" | jq -r .access_level
```

- `50` (Owner) or `40` (Maintainer) is `owned`. The owner of a project in a user namespace is its Owner.
- A lower level (`30` Developer and below) is `not owned`, and so is a `404 Not found` from the members call: the user is not a member.
- Any other error means unknown.
