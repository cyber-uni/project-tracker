---
description: What the GitHub system offers the project-tracker blueprints, with the tools needed, how to detect it, and what is verified.
tags: [project-tracker, github, capabilities]
extends: [default]
---

## System

GitHub, reached through `gh` 2.98.0 or later. General behavior is in the [documentation](https://docs.github.com/en/rest); the project-tracker blueprint for it holds the commands and what a skill decides on.

## Detect

- The `origin` remote host is `github.com`: `git remote get-url origin`.
- `gh --version` prints the version; `gh auth status` succeeds when logged in.

## Verified

- `gh` 2.98.0: the version `project-tracker.blueprints.github` is written against (`--type`, `--parent`, and `--add-sub-issue` arrived in 2.94.0; `--search-type` in 2.98.0).

## Issue types

**Partial.** Organization-owned repositories have issue types (`Bug`, `Feature`, `Task` by default); user-owned repositories have none, and a label carries the category.

The blueprint's `Kinds` section reads them with GraphQL. Mark this **Unsupported.** in a repository's own copy when none of its repositories have types.

## Sub-issues

Native parent and child links between issues, across repositories. Read the tree with `gh issue view <n> --json subIssues,subIssuesSummary,parent`.

Since: gh 2.94.0 (`--parent` and `--add-sub-issue`)

## Issue dependencies

Blocked-by and blocking links between issues, added with `gh issue edit <n> --add-blocked-by <other>`.

Since: GitHub Enterprise Server 3.19. Before it, a line in the issue body (`Related to #12`) stands in.

## Projects

GitHub Projects boards, reached with `gh project`. The token needs the `project` scope: `gh auth status` lists it.

## Issue transfer

Moves an issue to another repository with the same owner, with `gh issue transfer`. The issue gets a new number and URL, and a private repository's issue cannot move to a public one.

## Pull requests

Pull requests and the checks on them, reached with `gh pr`. `gh pr checks` reports check runs and commit statuses from every source; `gh run view --log-failed` reads the log of a GitHub Actions job only.
