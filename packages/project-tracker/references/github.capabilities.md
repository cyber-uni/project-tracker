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

- `gh` 2.98.0: the version `project-tracker.blueprints.github.work` is written against (`--type`, `--parent`, and `--add-sub-issue` arrived in 2.94.0; `--search-type` in 2.98.0).
