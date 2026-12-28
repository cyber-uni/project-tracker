# pr

Takes a change from a local branch through review: it opens its review unit (a GitHub pull request or a GitLab merge request), reports each check, deals with every comment reviewers wrote, and says whether the unit is ready. Ask for it when a change is ready for others to review, or once they have commented. It never merges, and while publishing it never fixes a failing check: that goes back to whoever owns the change, such as SDD's `/implement`.

## Research

Quick. The request is [repobuddy#1032](https://github.com/repobuddy/repobuddy/issues/1032). No skill in this plugin publishes a branch; the `steward` and `ship` commands some harnesses carry watch an already-published pull request on GitHub only, and hold their host commands in the skill. Recommendation: build `pr` on a review interface of its own in `project-tracker`, `project-tracker.review.blueprints`, apart from the tracker blueprints `issue` uses, since the code host that reviews a change need not be the tracker that holds its issues (Jira for issues, GitHub for review). GitHub and GitLab ship as implementations, and a team adds another host by writing one reference, and keep merging and fixing checks out of it, since a failing check goes back to the workflow that owns the change.

## When to use

- "open a PR for this branch"
- "publish this for review"
- "open a merge request"
- "how did the checks go on my PR?"
- "address the comments on #68"
- "is #68 ready?"

## What it does

1. **Checks the branch.** It stops on uncommitted changes, a detached HEAD, or a branch with nothing the base lacks.
2. **Finds the review host.** A project's `project-tracker.routing` can send review to another remote and host with a `## Review` row. Without one, review goes to the host of `origin`, through the installed `project-tracker.review.blueprints.<host>` reference that matches it: GitHub and GitLab ship with this skill. The host is independent of the tracker that holds the project's issues. GitLab's commands follow GitLab's documentation and have not yet run against a GitLab instance.
3. **Finds an open review unit** for the branch. When one is open, it reports that one and pushes new commits to it, rather than opening a second.
4. **Shows** the title, branches, and body. Asking it to open a PR is your go-ahead; otherwise it asks first, unless you own the repository.
5. **Pushes and opens** the review unit, through the host's review reference. The skill holds no host command.
6. **Reads the checks**, waiting up to 30 minutes for pending ones, and reads the log of each failing one.
7. **Reports** the URL and each check's result.

## Review comments

For a review unit that is already open:

1. **Reads everything**: comments on lines, comments on the whole, and the text of each review, and says which are new since it last looked. It keeps that record in the repository's git directory.
2. **Deals with each one.** It makes the change asked for, or drafts an answer. A person's comment blocks until its change is pushed or its answer posted. A bot's finding is checked against the code, and may be turned down with a reason.
3. **Looks again** right before saying the unit is ready.

A host reference without a `Comments` section still publishes; the skill then says it cannot read comments there.

## Safety

- It never merges, approves, or closes a review unit.
- It never rebases, force-pushes, or re-runs a check. It commits only the changes a review comment asks for.
- It pushes only when you asked it to publish or to address comments, confirmed, or own the repository.
- It posts a reply, under your login, only when you asked for replies or approved the draft, and resolves a thread only when you ask.

## Requirements

`gh` 2.98.0 or later for GitHub, logged in; `glab` and `jq` for GitLab.

## How to invoke

Ask for it directly, or run `/pr`. Add `--draft` for a draft, or `--base <branch>` to target another branch.

## Install

```sh
npx skills add cyber-uni/project-tracker --skill pr
```
