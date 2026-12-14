---
'@cyber-uni/project-tracker': minor
---

Add the `pr` skill: it pushes a finished branch, opens its pull request or merge request, and reports each check with the log of a failing one, without merging. Review has its own interface, `project-tracker.review.blueprints`, apart from the tracker blueprints, since the code host need not be the issue tracker; GitHub and GitLab implement it. The routing gains an optional `## Review` section that sends review to a host and remote other than `origin`.
