---
description: What the GitLab system offers the project-tracker blueprints, with the tools needed, how to detect it, and what is verified.
tags: [project-tracker, gitlab, capabilities]
extends: [default]
---

## System

GitLab, reached through `glab`, logged in to the host. General behavior is in the [documentation](https://docs.gitlab.com/ee/api/rest/); the project-tracker blueprint for it holds the commands and what a skill decides on.

## Detect

- The `origin` remote host is `gitlab.com`, or `glab auth status --hostname <host>` succeeds for a self-managed host.
- `glab --version` prints the version; the tier (`free`, `premium`, or `ultimate`) comes from `glab api "namespaces/<group-enc>" | jq -r .plan`.

## Verified

- None: no command in `project-tracker.blueprints.gitlab` has run against a GitLab instance yet; it follows GitLab's documentation.

## Group epics

**Partial.** A group epic is a work item of type `Epic`, on Premium and Ultimate only. Free has no epics; an issue labelled `epic` stands in.

Mark this **Unsupported.** in a repository's own copy for a Free or user-namespace project.

## Nested epics

**Partial.** Only Ultimate nests epics, so a Free or Premium project cannot hold an initiative as an epic of epics.

Mark this **Unsupported.** in a repository's own copy below Ultimate.

Since: Ultimate

## Child tasks

A task is a work item that sits under an issue, in the same project, on every tier. It is how a Free project gives an epic children.

## Issue links

**Partial.** Related links work on every tier; blocking and blocked-by links may need Premium.

## Merge requests

Merge requests, reached with `glab api "projects/<project-enc>/merge_requests"`.

## Pipelines

GitLab CI/CD pipelines and their jobs, read per merge request with `glab api "projects/<project-enc>/merge_requests/<iid>/pipelines"`. A project with CI/CD turned off has none: mark this **Unsupported.** in its own copy.
