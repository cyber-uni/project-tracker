# pr

Publishes a change that is complete on a local branch for review: it pushes the branch, opens its review unit (a GitHub pull request or a GitLab merge request), and reports each check with the log of a failing one. Ask for it when a change is ready for others to review. It merges only through the host's auto-merge, and only when you approve it, and it never fixes a failing check: that goes back to whoever owns the change, such as SDD's `/implement`.

## Research

Quick. The request is [repobuddy#1032](https://github.com/repobuddy/repobuddy/issues/1032). No skill in this plugin publishes a branch; the `steward` and `ship` commands some harnesses carry watch an already-published pull request on GitHub only, and hold their host commands in the skill. Recommendation: build `pr` on a review interface of its own in `project-tracker`, `project-tracker.review.blueprints`, apart from the tracker blueprints `issue` uses, since the code host that reviews a change need not be the tracker that holds its issues (Jira for issues, GitHub for review). GitHub and GitLab ship as implementations, and a team adds another host by writing one reference, and keep merging and fixing checks out of it, since a failing check goes back to the workflow that owns the change.

## When to use

- "open a PR for this branch"
- "publish this for review"
- "open a merge request"
- "open a PR and auto-merge it", "approve auto-merge on #12", "cancel auto-merge on #12"
- "how did the checks go on my PR?"

## What it does

1. **Checks the branch.** It stops on uncommitted changes, a detached HEAD, or a branch with nothing the base lacks.
2. **Finds the review host.** A project's `project-tracker.routing` can send review to another remote and host with a `## Review` row. Without one, review goes to the host of `origin`, through the installed `project-tracker.review.blueprints.<host>` reference that matches it: GitHub and GitLab ship with this skill. The host is independent of the tracker that holds the project's issues. GitLab's commands follow GitLab's documentation and have not yet run against a GitLab instance.
3. **Finds an open review unit** for the branch. When one is open, it reports that one and pushes new commits to it, rather than opening a second.
4. **Shows** the title, branches, and body. Asking it to open a PR is your go-ahead; otherwise it asks first, unless you own the repository.
5. **Pushes and opens** the review unit, through the host's review reference. The skill holds no host command.
6. **Turns auto-merge on or off**, only when you approve or ask, through the host reference's optional `Auto-merge` section. Without that section it says it cannot auto-merge there. It never merges directly or bypasses a required check or review. Before pushing new commits it turns auto-merge off and asks again.
7. **Reads the checks**, waiting up to 30 minutes for pending ones, and reads the log of each failing one.
8. **Reports** the URL and each check's result. With auto-merge: merged, waiting and for what, refused and why, or off.

## Safety

- It never merges a review unit itself, and never approves or closes one. It turns on auto-merge only with your approval of that unit.
- It never commits, rebases, force-pushes, or re-runs a check.
- It pushes only when you asked it to publish, confirmed, or own the repository.

## Requirements

`gh` 2.98.0 or later for GitHub, logged in; `glab` and `jq` for GitLab.

## How to invoke

Ask for it directly, or run `/pr`. Add `--draft` for a draft, or `--base <branch>` to target another branch.

## Install

```sh
npx skills add cyber-uni/project-tracker --skill pr
```
