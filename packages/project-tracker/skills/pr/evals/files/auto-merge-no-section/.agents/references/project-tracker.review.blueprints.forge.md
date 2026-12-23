---
description: How this project publishes a branch for review on its Forge host.
implements: project-tracker.review.blueprints@1
---

## Host

- Name: `forge`
- Visibility: public.
- Needs the `forge` CLI. Check with `forge --version`.

## Detect

- The remote is the routing's `## Review` remote.
- `forge auth status` succeeds. The scope is `<owner>/<repo>` from the remote's path.

## Find review

```bash
forge pr list --repo <owner>/<repo> --head <branch> --state open
```

Each entry is a review ref: `number` is the `id`, `url` the `url`.

## Publish

```bash
git push --set-upstream <remote> <branch>
forge pr create --repo <owner>/<repo> --base <base> --head <branch> --title "<title>" --body-file <file>
```

`<base>` is `main` unless the user names another. `forge pr create` prints the URL.

## Checks

```bash
forge pr checks <number> --repo <owner>/<repo>
```

Each entry is a check ref: `bucket` is the `result`, `link` the `url`.
