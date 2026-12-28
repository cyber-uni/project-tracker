---
title: pr
description: Open a pull or merge request, deal with its review comments, and say whether it is ready. It never merges.
---

`pr` takes a change that is complete on a local branch to a review unit, a GitHub pull request or a
GitLab merge request, and reports each check on it. It never merges, and it never fixes a failing
check: that goes back to whoever owns the change.

## When to use

- "open a PR for this branch", "publish this for review", "open a merge request"
- "how did the checks go on my PR?"
- "address the comments on #68", "is #68 ready?"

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

## Review comments

On an open pull or merge request, `pr` reads the comments on lines, the comments on the whole, and the
text of each review, and says which are new since it last looked. Each gets a change or an answer. A
person's comment blocks until its change is pushed or its answer posted; a bot's finding is checked
first, and may be turned down with a reason. Before it says **Ready** it looks again, and needs no open
comment and every check passed or skipped.

The host commands are in the optional `Comments` section of the review reference. With a reference
that lacks it, `pr` says it cannot read comments on that host.

## Safety

- It never merges, approves, or closes a review unit.
- It never rebases, force-pushes, or re-runs a check. It commits only the changes a review comment asks for.
- It posts a reply, under your login, only when you asked for replies or approved the draft, and resolves
  a thread only when you ask.
