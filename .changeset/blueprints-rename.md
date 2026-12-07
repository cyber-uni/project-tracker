---
'@cyber-uni/project-tracker': minor
---

The tracker references are renamed to match cyber-agentkit's blueprints. `project-tracker.capabilities.interface` is now `project-tracker.blueprints.interface`, and `project-tracker.capabilities.github`, `.gitlab`, and `.jira` are now `project-tracker.blueprints.github.work`, `.gitlab.work`, and `.jira.work`, each built on a new `github.capabilities`, `gitlab.capabilities`, or `jira.capabilities` reference. The old names still load, with a `reference-renamed` warning, so existing overrides keep working; rename them when convenient, and rewrite any `project-tracker.routing` pin that names an old reference.

Each blueprint section that relies on a tracker feature now opens with a `Needs:` line, and each capability reference has a section for every feature a `Needs:` line names. Marking a feature `**Unsupported.**` in a repository's own `github.capabilities`, `gitlab.capabilities`, or `jira.capabilities` makes `reference check` warn for each blueprint section that needs it. The shipped blueprints no longer declare `contract: 1`; a team override that still does is read as before.
