---
'@cyber-uni/project-tracker': minor
---

Add the `pr` skill: it pushes a finished branch, opens its pull request or merge request, and reports each check with the log of a failing one, without merging. The blueprints interface gains the optional `Find review`, `Publish`, and `Checks` sections, with GitHub and GitLab implementations, and the routing gains an optional `## Review` section that sends review to a remote other than `origin`.
