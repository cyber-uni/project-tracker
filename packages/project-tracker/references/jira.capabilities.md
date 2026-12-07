---
description: What the Jira Cloud system offers the project-tracker blueprints, with the tools needed, how to detect it, and what is verified.
tags: [project-tracker, jira, capabilities]
extends: [default]
---

## System

Jira Cloud, reached through `curl` and `jq`, and `JIRA_EMAIL` and `JIRA_API_TOKEN`. General behavior is in the [documentation](https://developer.atlassian.com/cloud/jira/platform/rest/v3/); the project-tracker blueprint for it holds the commands and what a skill decides on.

## Detect

- No host selects Jira; the team records a site and a project key.
- `jira "https://<site>/rest/api/3/myself"` returns the account when the token works.

## Verified

- None: no command in `project-tracker.blueprints.jira.work` has run against a Jira site yet; it follows Atlassian's documentation.
