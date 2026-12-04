---
'@cyber-uni/project-tracker': patch
---

The `epic`, `initiative`, `issue`, and `project-tracker` skills no longer quote `npx -y cyber-agentkit@<version> reference` as the fallback for the `reference` command. That form fails from the root of a pnpm workspace where only a nested package depends on `cyber-agentkit`; the skills now defer to the pinned `npx` fallback the `reference` skill gives.
