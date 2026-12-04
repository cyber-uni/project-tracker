# @cyber-uni/project-tracker

## 0.2.0

### Minor Changes

- 4cb3da3: The `epic` Handoff run order and the `issue --as-prompt` prompt now load `delegation.contract` and copy its version line and `Delegatee` section into the brief. The plugin needs `cyber-agentkit` 2.17.0 or later.

## 0.1.1

### Patch Changes

- 81a53a7: Rebuild the `epic` skill's `epic-plan.mjs` so it carries the package name `@cyber-uni/project-tracker`.
- 2e68181: `issue` files on a dependency's own GitHub or GitLab tracker when the dependency ships no intake document, as `--as-prompt` mode already did, instead of stopping. It still searches, summarizes, and asks before creating on a tracker the user does not own; it stops only when no address resolves or the host is unsupported.
- 4c7088b: The `epic`, `initiative`, `issue`, and `project-tracker` skills no longer quote `npx -y cyber-agentkit@<version> reference` as the fallback for the `reference` command. That form fails from the root of a pnpm workspace where only a nested package depends on `cyber-agentkit`; the skills now defer to the pinned `npx` fallback the `reference` skill gives.

## 0.1.0

### Minor Changes

- b6948b9: First release: the `project-tracker`, `issue`, `epic`, and `initiative` skills, with every `project-tracker.*` reference and `research.method`, moved here from the `repobuddy` plugin. The plugin depends on `cyber-agentkit`.
  
  A routing or intake pin written before the move, `repobuddy/project-tracker.<rest>`, still loads: the skills read it as `project-tracker/project-tracker.<rest>` and say so. `project-tracker` check names each old pin, and its change mode rewrites them.
