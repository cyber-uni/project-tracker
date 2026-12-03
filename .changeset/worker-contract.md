---
'@cyber-uni/project-tracker': minor
---

The `epic` Handoff run order and the `issue --as-prompt` prompt now open with a line that names the repobuddy worker contract (`worker.contract.md`), which every agent that runs the work reads first. Each rejects a report that does not quote the contract's version line exactly: Handoff treats such a child as not done, and `issue` does not take the report's URL as filed.
