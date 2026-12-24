---
"@cyber-uni/project-tracker": minor
---

The `pr` skill now deals with review comments, on GitHub and GitLab. "Address the comments on #68" makes the changes asked for, pushes them, and says what it did about each comment. "Is #68 ready?" names every open comment and failing check, looking again right before it answers. A person's comment blocks until dealt with; a bot's finding is checked first and may be turned down with a reason. It posts no reply and resolves no thread without your say, and never merges.

The host review references gain an optional `Comments` section. A host reference of your own without it keeps working, and the skill says it cannot read comments there.
