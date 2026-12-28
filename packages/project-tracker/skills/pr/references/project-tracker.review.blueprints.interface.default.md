---
description: The interface a project-tracker.review.blueprints.<host> reference implements, so the pr skill can publish a branch for review and deal with its comments on that code host, and the format of the routing's Review section.
tags: [project-tracker, review, interface]
interface:
  cardinality: many
  version: 1
  sections:
    - {heading: Host, required: true, holds: "Name, visibility, and the prerequisites"}
    - {heading: Detect, required: true, holds: "How to tell the host applies to a remote, whether the user is logged in, and the scope"}
    - {heading: Find review, required: true, holds: "How to find the review unit open for a branch"}
    - {heading: Publish, required: true, holds: "How to push a branch and open its review unit, with a title, a base branch, and a body file"}
    - {heading: Checks, holds: "How to read each check on a review unit, and the log of a failing one"}
    - {heading: Comments, holds: "How to read one review unit and every comment on it, how to reply, and how to resolve a thread"}
    - {heading: Ownership, holds: "How to tell whether the logged-in user owns the scope Detect resolved"}
---

## Version

This is the `project-tracker.review.blueprints` interface, version **1**. A review reference is named `project-tracker.review.blueprints.<host>` and declares the version it follows in its frontmatter as `implements: project-tracker.review.blueprints@1`. A skill loads a reference whose version is 1, and stops on any other value or on none, saying which host and which version. A change that adds a section or an optional field keeps the number; a change that renames or removes a section, or changes a ref, raises it.

Review is its own interface, apart from `project-tracker.blueprints.interface`, because the code host that reviews a change need not be the tracker that holds its issues: a project can track work in Jira and review it on GitHub. A host can implement both, each in its own reference.

`reference check project-tracker.review.blueprints.<host>` verifies a reference that declares `implements` against this interface: its sections, their order, and that the required ones are present and not `**Unsupported.**`.

## Sections

A review reference has these `##` sections, in this order. Heading text is API. The `interface` block in this document's frontmatter lists the same sections for `reference check`.

| Section | Holds | Writes |
|---|---|---|
| `Host` | Bullets: `Name`, `Visibility` (public or private, and how to read it), and the prerequisites (the tool, its minimum version, how to check it) | no |
| `Detect` | How to tell the host applies to a git remote, whether the user is logged in, and how to resolve the scope (the repository or project) from the remote | no |
| `Find review` | How to find the review unit (a GitHub pull request, a GitLab merge request) open for a branch, returning a review ref for each | no |
| `Publish` | How to push a branch to the remote, and how to open its review unit from a title, a base branch, and a body file, returning a review ref; the two run apart, so a branch whose unit is already open is pushed without opening a second. It names the host's review template, when the host has one | yes |
| `Checks` | Optional. How to read each check on a review unit as a check ref, how to tell when none is pending, and how to read the log of a failing one | no |
| `Comments` | Optional. How to read one review unit by its number and check its branch out; how to read every comment on it (on lines, on the whole, and the text and verdict of a review) as comment items; how to reply; and how to resolve a thread | yes |
| `Ownership` | Optional. How to tell whether the logged-in user owns the scope `Detect` resolved: the command, and which of its answers mean `owned` and `not owned` | no |

A section that relies on a feature of the host opens with a `Needs:` line naming the feature sections of the host's capability reference (`<host>.capabilities`), comma-separated, as their headings read.

A skill confirms with the user before `Publish`, unless the user's request itself asked to publish (such as "open a PR"), or its own workflow lets the publish run without a confirmation turn because `Ownership` answered `owned`. A missing or `**Unsupported.**` `Ownership` section, or a result the section does not map to either answer, a failed command included, means the ownership is unknown, and a skill treats unknown as `not owned`.

## Unsupported

A section the host cannot honor starts with the line `**Unsupported.**`, then one sentence saying why, then an optional `Workaround:` line. A skill reads that first line before anything else in the section. A section that is absent counts as unsupported with no workaround. With no `Checks`, a skill reports the review unit's URL and says it cannot read the checks. With no `Comments`, a skill says it cannot read comments on that host, and never calls a review unit ready.

## Review ref

`Find review` and `Publish` give the skill this record for a review unit:

| Field | Holds |
|---|---|
| `id` | the host's identifier, such as a pull request number or a merge request iid |
| `title` | the title |
| `state` | `open`, `draft`, `closed`, or `merged` |
| `url` | the link to the review unit |
| `head` | the branch under review |
| `base` | the branch it would merge into |

## Check ref

`Checks` gives one record per check:

| Field | Holds |
|---|---|
| `name` | the check's name, with its workflow or stage when the host has one |
| `result` | `pass`, `fail`, `pending`, `skipped`, or `cancelled` |
| `url` | the link to the check |
| `log` | how to read its log, or `none` when the host keeps no log for it |

## Comment item

`Comments` prints one JSON object per line for each thread, comment, or review text, which the `pr` skill's `pr-comments.mjs` reads:

| Field | Holds |
|---|---|
| `id` | the host's identifier, the one its reply and resolve commands take |
| `kind` | `line`, `general`, or `review` |
| `url` | the link to it |
| `path`, `line` | for `line`, the file and the line |
| `resolved` | whether the thread is resolved; leave it out where nothing can be |
| `verdict` | for `review`, `approved`, `changes_requested`, `dismissed`, or `null` |
| `comments` | the thread, first comment first: `author`, `bot` (true only when the host says so), `body`, and `at` (when it was last edited, as the host writes it) |

## Overrides

This interface is never composed: a contribution over `project-tracker.review.blueprints.interface` is ignored with a warning. A team changes one section of a review reference by writing a reference with the host's name, such as `project-tracker.review.blueprints.github`, in `.agents/references/`; its sections replace the sections they match by heading. A team adds a host, such as Bitbucket, by writing `project-tracker.review.blueprints.<host>` there with every required section.

## Routing

`project-tracker.routing` (its format is in `project-tracker.blueprints.interface`) may hold an optional `## Review` section, after `## Moves`, saying where a branch goes for review when that is not the host of the `origin` remote. It is a table of one row:

| Column | Holds |
|---|---|
| `Host` | the pin: `<plugin>/project-tracker.review.blueprints.<host>`, or the bare `project-tracker.review.blueprints.<host>` when the project itself defines the host |
| `Remote` | the git remote the branch is pushed to, such as `upstream` or `review` |

With no `## Review` section, review goes to the host of the `origin` remote: a skill lists the installed `project-tracker.review.blueprints.<host>` references with `reference search project-tracker.review.blueprints` and loads the one whose `Detect` matches. The `Routes` table never routes review, even through an `any` row. A pin is read as `project-tracker.blueprints.interface` says for the routing's other pins.
