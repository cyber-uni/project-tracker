---
description: How the pr skill publishes a branch for review on GitLab; merge requests, their pipelines, and ownership.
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

## Auto-merge

Needs: Merge requests

Read the merge request's merge state, and whether the project uses merge trains *(untested)*:

```bash
glab api "projects/<project-enc>/merge_requests/<iid>" | jq '{state, draft, sha, detailed_merge_status, merge_when_pipeline_succeeds, merge_error, pipeline: .head_pipeline.status}'
glab api "projects/<project-enc>" | jq '.merge_trains_enabled // false'
glab api version | jq -r .version
```

- `state` `merged` is `merged`. Else `merge_when_pipeline_succeeds` true is `on`, and false is `off`.
- What it waits for: `detailed_merge_status`, such as `ci_still_running` (the pipeline), `not_approved` (an approval), `discussions_not_resolved`, `draft_status`, or `conflict`; a `pipeline` still pending or running is waited for too.

Turn on *(untested)*:

- Needs GitLab 17.11 or later, the first with `auto_merge`. On an older one, report a refusal and make no call.
- When `detailed_merge_status` is `mergeable` and `pipeline` is none of `created`, `waiting_for_resource`, `preparing`, `pending`, `running`, and `scheduled`, nothing is left to wait for, and the call would merge at once: make no call, and report that there is nothing to turn on; merging is the user's to do.
- Otherwise run the first, or the second when the project uses merge trains. `<sha>` is the approved head commit. Pass no squash flag and no method: the project's settings decide both.

```bash
glab api --method PUT "projects/<project-enc>/merge_requests/<iid>/merge" -F auto_merge=true -f sha=<sha>
glab api --method POST "projects/<project-enc>/merge_trains/merge_requests/<iid>" -F auto_merge=true -f sha=<sha>
```

- A refusal is a non-zero exit; report its message. `401` means the user may not merge, `405` that the merge request cannot be merged this way, `409` that the head moved from `<sha>`, and `422` that the merge failed.

Turn off *(untested)*. It also removes the merge request from a merge train:

```bash
glab api --method POST "projects/<project-enc>/merge_requests/<iid>/cancel_auto_merge"
```

- Before GitLab 19.5, call `cancel_merge_when_pipeline_succeeds` instead. It answers `201` for a failure too: read `status` in the body, and report `error` as a refusal.
- GitLab cancels auto-merge when new commits are pushed to the branch.

## Ownership

Read the logged-in user's id, then that user's access level on the project, counting access inherited from its groups *(untested)*:

```bash
glab api user | jq -r .id
glab api "projects/<project-enc>/members/all/<user id>" | jq -r .access_level
```

- `50` (Owner) or `40` (Maintainer) is `owned`. The owner of a project in a user namespace is its Owner.
- A lower level (`30` Developer and below) is `not owned`, and so is a `404 Not found` from the members call: the user is not a member.
- Any other error means unknown.
