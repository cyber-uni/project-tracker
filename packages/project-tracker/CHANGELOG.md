# @cyber-uni/project-tracker

## 0.4.0

### Minor Changes

- 0fac95d: The `pr` skill now deals with review comments, on GitHub and GitLab. "Address the comments on #68" makes the changes asked for, pushes them, and says what it did about each comment. "Is #68 ready?" names every open comment and failing check, looking again right before it answers. A person's comment blocks until dealt with; a bot's finding is checked first and may be turned down with a reason. It posts no reply and resolves no thread without your say, and never merges.
  
  The host review references gain an optional `Comments` section. A host reference of your own without it keeps working, and the skill says it cannot read comments there.

## 0.3.0

### Minor Changes

- 1ee9cca: Add the `pr` skill: it pushes a finished branch, opens its pull request or merge request, and reports each check with the log of a failing one, without merging. Review has its own interface, `project-tracker.review.blueprints`, apart from the tracker blueprints, since the code host need not be the issue tracker; GitHub and GitLab implement it. The routing gains an optional `## Review` section that sends review to a host and remote other than `origin`.

### Patch Changes

- af9d255: Fix the `pr` skill's outcome eval cases, whose `(?i)` regexes JavaScript rejects, so the cases run.

## 0.2.0

### Minor Changes

- aaa0c32: The tracker references are renamed to match cyber-agentkit's blueprints. `project-tracker.capabilities.interface` is now `project-tracker.blueprints.interface`, and `project-tracker.capabilities.github`, `.gitlab`, and `.jira` are now `project-tracker.blueprints.github`, `.gitlab`, and `.jira`, each built on a new `github.capabilities`, `gitlab.capabilities`, or `jira.capabilities` reference. The old names still load, with a `reference-renamed` warning, so existing overrides keep working; rename them when convenient, and rewrite any `project-tracker.routing` pin that names an old reference.
  
  Each blueprint section that relies on a tracker feature now opens with a `Needs:` line, and each capability reference has a section for every feature a `Needs:` line names. Marking a feature `**Unsupported.**` in a repository's own `github.capabilities`, `gitlab.capabilities`, or `jira.capabilities` makes `reference check` warn for each blueprint section that needs it. The shipped blueprints no longer declare `contract: 1`; a team override that still does is read as before.
- 4cb3da3: The `epic` Handoff run order and the `issue --as-prompt` prompt now load `delegation.contract` and copy its version line and `Delegatee` section into the brief. The plugin needs `cyber-agentkit` 2.17.0 or later.
- 3d84d27: `project-tracker.levels` defines three done terms: releasable (an issue is done when it ships and breaks nothing), usable (an epic is done when a user can complete the outcome end to end), and effective (an initiative is done when its metric is met).
- 7398439: `project-tracker.criteria.epic` gives each criterion a tier (core, guard, support, handoff) and adds three core criteria: EP15 (each child is releasable on its own), EP16 (a done-when item observes the outcome end to end, so it is usable), and EP17 (the epic passes the level's size checks, now judged in Review too). EP3 accepts a linked demo or recording, and list-item IDs are optional.

## 0.1.1

### Patch Changes

- 81a53a7: Rebuild the `epic` skill's `epic-plan.mjs` so it carries the package name `@cyber-uni/project-tracker`.
- 2e68181: `issue` files on a dependency's own GitHub or GitLab tracker when the dependency ships no intake document, as `--as-prompt` mode already did, instead of stopping. It still searches, summarizes, and asks before creating on a tracker the user does not own; it stops only when no address resolves or the host is unsupported.
- 4c7088b: The `epic`, `initiative`, `issue`, and `project-tracker` skills no longer quote `npx -y cyber-agentkit@<version> reference` as the fallback for the `reference` command. That form fails from the root of a pnpm workspace where only a nested package depends on `cyber-agentkit`; the skills now defer to the pinned `npx` fallback the `reference` skill gives.

## 0.1.0

### Minor Changes

- b6948b9: First release: the `project-tracker`, `issue`, `epic`, and `initiative` skills, with every `project-tracker.*` reference and `research.method`, moved here from the `repobuddy` plugin. The plugin depends on `cyber-agentkit`.
  
  A routing or intake pin written before the move, `repobuddy/project-tracker.<rest>`, still loads: the skills read it as `project-tracker/project-tracker.<rest>` and say so. `project-tracker` check names each old pin, and its change mode rewrites them.
