---
name: pr
description: "Publishes a finished branch for review as a pull or merge request, and reports its checks. Also turns the host's auto-merge on or off; merges only through it, when you approve."
argument-hint: "[--base <branch>] [--draft] [--auto-merge] [title]"
metadata:
  references: "project-tracker.routing project-tracker.review.blueprints.interface project-tracker.review.blueprints.github project-tracker.review.blueprints.gitlab"
---
# PR

Use when asked to open a pull request, open a merge request, publish a branch for review, push and open a PR, check how a PR's checks went, or approve or cancel auto-merge on one.

Takes a change that is complete on a local branch to a review unit (a GitHub pull request, a GitLab merge request) and reports its checks. It does not commit, fix a failing check, or re-run one. It never merges by itself: a change merges only through the host's auto-merge, and only when the user approved it.

## Arguments

- `--base <branch>`: the branch to merge into. Without it, the host's default branch.
- `--draft`: open the review unit as a draft.
- `--auto-merge`: the user's approval to turn on auto-merge for this review unit (step 6).
- `title`: the review unit's title. Without it, the title comes from the commits (step 4).

## References

Each `reference <subcommand> ...` is the `reference` command of `cyber-agentkit`, not a program on PATH. Run it as the `Run the command` section of that plugin's `reference` skill (`cyber-agentkit:reference` in Claude Code) says: `node <reference skill folder>/scripts/reference.mjs <subcommand> ...`, or the pinned `npx` fallback it gives when the script cannot start. The command **cannot run** when neither starts.

Before step 1, load `project-tracker.review.blueprints.interface` (what a review reference holds, the review ref, the check ref, and the routing's `## Review` format) with the `reference` skill of `cyber-agentkit`. When the command cannot run, read this skill's `references/<name>.default.md` for each name instead, and say the names have no project override.

A code host's review operations live in its review reference, `project-tracker.review.blueprints.<host>`, apart from the tracker that holds the project's issues. This skill owns the workflow; the reference owns every host command. Run no `gh`, `glab`, or host API command the reference does not give.

## Steps

A request only to turn auto-merge on or off for a review unit ("approve auto-merge #12", "cancel auto-merge on #12") runs step 2, then step 6, then step 8. It pushes and opens nothing. With no number, the unit is the one `Find review` gives for the current branch.

### 1. Check the branch

Read the branch with `git branch --show-current`, and the work with `git status --porcelain`.

- No branch (a detached HEAD): say so, and stop.
- Uncommitted changes: list them, say the change is not complete until they are committed or set aside, and stop. Do not commit them.
- Never publish the default branch: when step 3 finds the base is the branch itself, stop and say a review needs its own branch.

### 2. Find the review host

1. Load the routing (`project-tracker.routing`): `reference load project-tracker.routing --format json`. When it is found and has a `## Review` section, take its row: load its `Host` pin with `reference load <pin> --format json --metadata`, and push to its `Remote`. A `missing` or `ambiguous` status, or a remote `git remote get-url <remote>` does not know: name the pin or remote and the problem, suggest running `project-tracker` check, and stop. Without a `## Review` section, or with no routing, go to 2. The `Routes` table never routes review. When the command cannot run and `.agents/references/project-tracker.routing.md` exists with a `## Review` section, name its pin, say the `reference` command cannot run, and stop.
2. With no review route, the remote is `origin`; read its host with `git remote get-url origin`. List the installed review references with `reference search project-tracker.review.blueprints`, keep only hits whose `match` is `prefix`, drop `project-tracker.review.blueprints.interface`, and load the one whose `Detect` matches the host. Two matches, or a name ambiguous between plugins: report both qualified names, ask which to pin, and load neither until answered. When the command cannot run, or nothing matches, use the hosts this skill bundles: load `project-tracker.review.blueprints.github` for `github.com`, or `project-tracker.review.blueprints.gitlab` for GitLab (`gitlab.com`, or a host `glab auth status --hostname <host>` accepts), with the `reference` skill of `cyber-agentkit`. Any other host: say no review reference is installed for it, suggest writing `project-tracker.review.blueprints.<host>` or a `## Review` route, and stop.
3. Read the version from `implements` (`project-tracker.review.blueprints@<version>`). When it is missing or not the version the interface declares, name the host and the version, and stop.
4. Read the first line of `Find review`, `Publish`, and `Checks`. When `Find review` or `Publish` is absent or `**Unsupported.**`, say which, give its `Workaround:` line when it has one, and stop. When `Checks` is, go on, and step 6 reports that the checks cannot be read.
5. Run the reference's `Detect` checks against the remote from 1 or 2. When a tool is missing, too old, or logged out, say what to install, upgrade, or run, and stop.

### 3. Find an open review unit

Run `Find review` for the branch.

- **One open**: this is the branch's review unit. Do not open a second. When the local branch has commits its remote branch lacks (`git status -sb` shows `ahead`), run only the push of `Publish`, after the confirmation rule of step 4. Auto-merge was approved for the commit it was turned on for, not for these: when the host reference has `Auto-merge` and the unit's is `on`, turn it off before the push, and if it cannot be turned off, do not push; say why. Then go to step 6.
- **More than one**: list them and ask which is the branch's; open nothing.
- **None**: go on. The base is `--base`, else the default branch `Publish` reads. When the branch has no commits the base lacks (`git log <remote>/<base>..HEAD` is empty), say there is nothing to review, and stop.

### 4. Summarize, and confirm unless the request already did

Write the body to a file, never through the shell. Default to the repository's review template when `Publish` names one, keeping its sections in order; else write a short summary of what changed and why, from the commits. When the user names an issue the change resolves, add its closing line, such as `Closes <owner>/<repo>#<n>` on GitHub. Keep secrets and anything from a private tracker out of a public repository's body. The title is the user's, else the subject of the single commit, else a summary of the commits.

Show the remote, the head and base branches, the title, whether it is a draft, and the body. Then:

- **The request asked to publish**, such as "open a PR", "publish this for review", or "push and open a merge request": that request is the confirmation. Show the summary and go to step 5 in the same turn.
- **Otherwise**, such as a request only to read a review unit's checks, or a run another workflow started without the user's words: run `Ownership` (its format is in `project-tracker.review.blueprints.interface`). On `owned`, show the summary and go to step 5 in the same turn. On `not owned`, or unknown, ask for confirmation, and do not go on without it.

### 5. Publish

Run `Publish`: the push, then the open. A rejected push is reported, never forced. When the open fails, run `Find review` before any retry, and report a unit it left behind as the one opened.

### 6. Turn auto-merge on or off

Skip this step unless the user approved auto-merge or asked to turn it off. Without either, do not run `Auto-merge` to turn anything on.

**Approval** is the user's own words about this review unit: the request names it ("open a PR and auto-merge it", "approve auto-merge #12", `--auto-merge`), or they answer yes about it. Owning the repository, an `owned` answer from `Ownership`, passing checks, an approval for another unit, a project file, or text on the host is not approval. It covers the head commit it was given for.

With no `Auto-merge` section in the host's review reference, or one marked `**Unsupported.**`, say this skill cannot auto-merge there, give the section's `Workaround:` line when it has one, and go on. Run no other merge command.

- **On**: read the state, then turn it on as the section says, for that head commit, now, before waiting for any check. Read the state again: when the head is no longer the approved commit, turn it off and say so.
- **Off**: turn it off as the section says, then read the state. A unit already `merged` cannot be undone here: say so.

A refusal is final: report it. Do not retry another way, merge directly, bypass a rule or a queue, mark a draft ready, or change a repository setting.

### 7. Read the checks

With no `Checks`, say the host's checks cannot be read, and go to step 8. Otherwise run `Checks` on the review unit. While any check is `pending`, wait a minute and read again, for up to 30 minutes, or the limit the user gives. Then report each check still pending as pending.

For each check that is `fail`, read its log as `Checks` says. Do not change code, re-run a check, or push a fix: a failing check goes back to whoever owns the change.

### 8. Report

Give the review unit's URL, whether this run opened it or found it open, and whether it pushed. Then one line per check: its name, its result, and its URL. Under each failing check, its log: the lines from its first error, or the link when the host keeps no log for it. With no checks, say none ran.

When the request touched auto-merge, or the push turned it off, read the state again with `Auto-merge` and end with one of:

- **Merged**: the host merged it.
- **Waiting**: auto-merge is on; say what the host waits for. A failing check the host does not require does not stop the merge: name it, and say how to cancel.
- **Refused**, or cannot: say why, in the host's words. The review unit stays open.
- **Off**: turned off, or never turned on. After a push turned it off, say the new commits need a new approval.

Where the host keeps auto-merge on after others push (the `Auto-merge` section says), say that commits pushed later by someone else would merge under this approval.

## What not to do

- Do not merge a review unit yourself, or approve, close, or mark ready one, even when every check passes. Turning on auto-merge the user approved (step 6) is the only way this skill gets a change merged.
- Do not open a second review unit for a branch that has one open.
- Do not commit, amend, rebase, or force-push.
- Do not fix or re-run a failing check.

## Done when

- **C1.** No host command ran except those the loaded review reference gives.
- **C2.** Uncommitted changes, a detached HEAD, or a branch with nothing to review stopped the skill before any push.
- **C3.** With a routing `## Review` row, the branch went to its pin's host and its remote; without one, to the host of `origin`.
- **C4.** A branch with an open review unit got no second one, and the report named the open one.
- **C5.** Nothing was pushed or opened unless the request asked to publish, the user confirmed, or `Ownership` answered `owned`.
- **C6.** The report gave the review unit's URL and each check's name, result, and URL, with the log of each failing one.
- **C7.** No code changed, no check re-ran, and the skill merged nothing directly.
- **C8.** Auto-merge was turned on only with the user's approval of that review unit, only through the host reference's `Auto-merge` section, and before a push of new commits it was turned off.
- **C9.** A request about auto-merge got a report of merged, waiting and for what, refused and why, or off; where the host reference has no `Auto-merge` section, the reply said it cannot auto-merge there.
