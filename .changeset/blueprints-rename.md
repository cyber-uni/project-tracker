---
'@cyber-uni/project-tracker': minor
---

The tracker references are renamed to match cyber-agentkit's blueprints. `project-tracker.capabilities.interface` is now `project-tracker.blueprints.interface`, and `project-tracker.capabilities.github`, `.gitlab`, and `.jira` are now `project-tracker.blueprints.github.work`, `.gitlab.work`, and `.jira.work`, each built on a new `github.capabilities`, `gitlab.capabilities`, or `jira.capabilities` reference. The old names still load, with a `reference-renamed` warning, so existing overrides keep working; rename them when convenient, and rewrite any `project-tracker.routing` pin that names an old reference.
