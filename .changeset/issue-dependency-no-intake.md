---
"@cyber-uni/project-tracker": patch
---

`issue` files on a dependency's own GitHub or GitLab tracker when the dependency ships no intake document, as `--as-prompt` mode already did, instead of stopping. It still searches, summarizes, and asks before creating on a tracker the user does not own; it stops only when no address resolves or the host is unsupported.
