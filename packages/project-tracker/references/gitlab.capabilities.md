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

- None: no command in `project-tracker.blueprints.gitlab.work` has run against a GitLab instance yet; it follows GitLab's documentation.
