---
title: pr
description: Publish a finished branch for review as a pull or merge request, and report its checks. Merges only through auto-merge you approve.
---

`pr` takes a change that is complete on a local branch to a review unit, a GitHub pull request or a
GitLab merge request, and reports each check on it. It merges only through the host's auto-merge,
and only when you approve it, and it never fixes a failing check: that goes back to whoever owns
the change.

## When to use

- "open a PR for this branch", "publish this for review", "open a merge request"
- "how did the checks go on my PR?"
- "open a PR and auto-merge it", "approve auto-merge on #12", "cancel auto-merge on #12"

## Invoke

Run `/pr`, or ask in plain words. `--draft` opens a draft; `--base <branch>` targets a branch other
than the default.

## What it does

1. Checks the branch: it stops on uncommitted changes, a detached HEAD, or a branch with nothing the
   base lacks.
2. Finds the review host, which need not be the tracker that holds the project's issues. A
   `## Review` row in the project's `project-tracker.routing` sends review to another remote and
   host. Without one, review goes to the host of `origin`: GitHub
   (`gh` 2.98.0 or later) and GitLab (`glab` and `jq`, not yet tested against a GitLab instance)
   ship with the skill.
3. Looks for a review unit already open for the branch. When one is, it reports that one, pushing
   any new commits, and opens no second.
4. Shows the remote, the branches, the title, and the body. Asking it to open a PR is your
   go-ahead; otherwise it waits for one, unless you own the repository.
5. Pushes the branch and opens the review unit. Every host command comes from the host's review
   reference, `project-tracker.review.blueprints.<host>` (`Find review`, `Publish`, `Checks`), none
   from the skill.
6. Reads the checks, waiting up to 30 minutes for pending ones, and reports each check's result and
   URL, with the log of each failing one.

## Auto-merge

Off unless you approve it for that pull or merge request, either in the request that opens it or
later. Owning the repository or passing checks is not approval.

The skill then asks the host to merge once its required checks and reviews pass, through the merge
queue or train when the branch has one, else by a method the repository allows. It reports whether
the change merged, is waiting and for what, or was refused and why, and it can turn auto-merge off
again while the change is not merged. It never skips a required check or review, never merges
directly, and changes no repository setting. When nothing is left to wait for, merging is yours to
do.

The host commands come from the `Auto-merge` section of the review reference, which is optional: with
a reference that lacks it, the skill says it cannot auto-merge there. The GitHub mutations and the
GitLab commands have not yet been run against a live host.

Approval covers the commit it was given for. Before the skill pushes new commits it turns auto-merge
off and asks again. GitHub keeps auto-merge on when someone else with write access pushes, so those
commits would merge under your approval; GitLab cancels it.

## Safety

- It never merges a review unit itself, and never approves or closes one.
- It never commits, rebases, force-pushes, or re-runs a check.
