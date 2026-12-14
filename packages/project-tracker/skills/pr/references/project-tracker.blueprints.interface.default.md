---
description: The interface a project-tracker.blueprints.<tracker> reference implements, the version skills check, and the format of project-tracker.routing.
tags: [project-tracker, interface]
aliases: [project-tracker.capabilities.interface, project-tracker.contract]
interface:
  cardinality: many
  version: 1
  sections:
    - {heading: Tracker, required: true, holds: "Name, visibility, levels and categories held, and the prerequisites"}
    - {heading: Detect, required: true, holds: "How to tell the tracker applies, whether the user is logged in, and the scope"}
    - {heading: Kinds, holds: "How each category and level is expressed on this tracker"}
    - {heading: Search, holds: "The commands to find existing items, including closed ones"}
    - {heading: Create, holds: "The command that creates an item at a level, with a category, an optional parent, and a body file"}
    - {heading: Link, holds: "How to attach a child, detach it, and relate two items"}
    - {heading: Retype, holds: "How an item changes level, per change: in place or a new item, open children, and limits"}
    - {heading: Close, holds: "How to close an item as done, not planned, or moved"}
    - {heading: Url, holds: "How to print an item's URL and parse one"}
    - {heading: Ownership, holds: "How to tell whether the logged-in user owns the scope Detect resolved"}
    - {heading: Board, holds: "How to add an item to a planning board and set a single-select field on it"}
    - {heading: Transfer, holds: "How to move an item to another repository or project, and what happens to its links"}
    - {heading: Depend, holds: "How to add and remove blocked-by links in a batch, and read them back"}
    - {heading: Sync body, holds: "How to rewrite a parent's child list in its body from the native child tree"}
    - {heading: Find review, holds: "How to find the review unit open for a branch"}
    - {heading: Publish, holds: "How to push a branch and open its review unit, with a title, a base branch, and a body file"}
    - {heading: Checks, holds: "How to read each check on a review unit, and the log of a failing one"}
---

## Version

This is the `project-tracker.blueprints` interface, version **1**. It was named `project-tracker.capabilities.interface`, and before that `project-tracker.contract`; both names still load it, with a `reference-renamed` warning. A blueprints reference is named `project-tracker.blueprints.<tracker>` and declares the version it follows in its frontmatter as `implements: project-tracker.blueprints@1`. A reference written before the interface declares `contract: 1` instead, and a team's override of one may still do so; project-tracker's own references declare `implements` only. A skill reads the version from `implements`, or from `contract` when there is no `implements`, loads a reference with version 1, and stops on any other value or on none, saying which tracker and which version. A change that adds a section or an optional field keeps the number; a change that renames or removes a section, or changes the item ref, raises it.

`reference check project-tracker.blueprints.<tracker>` verifies a reference that declares `implements` against this interface: its sections, their order, and that `Tracker` and `Detect` are present and not `**Unsupported.**`.

## Sections

A blueprints reference has these `##` sections, in this order. Heading text is API. The `interface` block in this document's frontmatter lists the same sections for `reference check`; `Tracker` and `Detect` are required, since a skill cannot pick or use a tracker without them.

| Section | Holds | Writes |
|---|---|---|
| `Tracker` | Bullets: `Name`, `Visibility` (public or private, and how to read it), `Levels held`, `Categories held`, and the prerequisites (the tool, its minimum version, how to check it) | no |
| `Detect` | How to tell the tracker applies to this repository, whether the user is logged in, and how to resolve the scope | no |
| `Kinds` | How each category and each level is expressed on this tracker, read from the tracker rather than assumed | no |
| `Search` | The commands to find existing items, including closed ones | no |
| `Create` | The command that creates an item at a level, with a category, an optional parent, and a body file | yes |
| `Link` | How to attach a child, detach it, and relate two items | yes |
| `Retype` | How an item changes level, for each of issue → epic, epic → initiative, epic → issue, and initiative → epic: in place or a new item, what happens to open children, and the limits | yes |
| `Close` | How to close an item with a reason: done, not planned, or moved | yes |
| `Url` | How to print an item's URL and parse one | no |
| `Ownership` | Optional. How to tell whether the logged-in user owns the tracker's scope (the repository or project `Detect` resolved): the command, and which of its answers mean `owned` and `not owned` | no |
| `Board` | Optional. How to add an item to a planning board (a GitHub Projects board, say) and set a single-select field on it, such as `Status` | yes |
| `Transfer` | Optional. How to move an item to another repository or project, what happens to its number, URL, and links, and how to re-link it from its parent's body | yes |
| `Depend` | Optional. How to add and remove blocked-by links for many items from one list, without a shell loop, and read the result back | yes |
| `Sync body` | Optional. How to rewrite a parent's `Child Issues` list in its body from the native child tree | yes |
| `Find review` | Optional. How to find the review unit (a GitHub pull request, a GitLab merge request) open for a branch, returning a review ref for each | no |
| `Publish` | Optional. How to push a branch to the review host, and how to open its review unit from a title, a base branch, and a body file, returning a review ref; the two run apart, so a branch whose unit is already open is pushed without opening a second | yes |
| `Checks` | Optional. How to read each check on a review unit as a check ref, how to tell when none is pending, and how to read the log of a failing one | no |

A section that relies on a feature of the tracker opens with a `Needs:` line naming the feature sections of the tracker's capability reference (`<tracker>.capabilities`), comma-separated, as their headings read: `Needs: Sub-issues, Issue dependencies`. A repository that marks a needed feature `**Unsupported.**` in its own copy of that reference gets a `feature-unsupported` warning from `reference check`, naming the section and the feature.

A skill confirms with the user before any section marked as writing. The one exception is a create or a publish that the skill's own workflow lets run without a confirmation turn because `Ownership` answered `owned`. A skill with no such rule always confirms.

`Ownership` answers `owned` or `not owned`. A missing or `**Unsupported.**` `Ownership` section, or a result the section does not map to either answer, a failed command included, means the ownership is unknown. A skill treats unknown as `not owned`.

## Unsupported

A section the tracker cannot honor starts with the line `**Unsupported.**`, then one sentence saying why, then an optional `Workaround:` line. A skill reads that first line before anything else in the section. A section that is absent counts as unsupported with no workaround. The fallbacks live in the skills, once: with no `Search`, the user confirms there is no duplicate; with no native `Link`, the link goes in the body; with no in-place `Retype`, create at the new level, link, and close the old item after confirmation.

## Item ref

Every operation that returns an item gives the skill this record, read from whatever the tool printed:

| Field | Holds |
|---|---|
| `id` | the tracker's identifier |
| `title` | the title |
| `state` | `open`, `closed`, or `other: <text>` |
| `url` | the link to the item |
| `level` | `issue`, `epic`, or `initiative` |

`Create` returns at least `id` and `url`; `Search` returns the whole record for each hit.

## Review ref

`Find review` and `Publish` give the skill this record for a review unit:

| Field | Holds |
|---|---|
| `id` | the tracker's identifier, such as a pull request number or a merge request iid |
| `title` | the title |
| `state` | `open`, `draft`, `closed`, or `merged` |
| `url` | the link to the review unit |
| `head` | the branch under review |
| `base` | the branch it would merge into |

`Checks` gives one record per check:

| Field | Holds |
|---|---|
| `name` | the check's name, with its workflow or stage when the tracker has one |
| `result` | `pass`, `fail`, `pending`, `skipped`, or `cancelled` |
| `url` | the link to the check |
| `log` | how to read its log, or `none` when the tracker keeps no log for it |

## Overrides

This interface is never composed: a contribution over `project-tracker.blueprints.interface` is ignored with a warning. A team changes one section of a blueprints reference by writing a reference with the tracker's name, such as `project-tracker.blueprints.github`, in `.agents/references/`. Its sections replace the sections they match by heading path, since `patch` is the default `merge`; `merge: combine` adds to a section instead, `replace` swaps the whole document, and `remove` turns the name off. Over a tracker two plugins ship, the override names the one it builds on in frontmatter `extends`, such as `extends: [<plugin>]`; `reference customize <name> --extends <plugin>` writes that pick.

## Routing

`project-tracker.routing` is the project's own reference, in its `.agents/references/` folder; no default ships, so its absence means the project has no routing. The `project-tracker` skill writes it and the level skills read it. It has two `##` sections, in this order, each a table, and an optional third, `## Review`.

`## Routes`: which tracker holds a level and a category.

| Column | Holds |
|---|---|
| `Level` | `issue`, `epic`, `initiative`, or `any` |
| `Category` | `bug`, `feature`, `task`, or `any` |
| `Tracker` | the pin: `<plugin>/project-tracker.blueprints.<tracker>`, or the bare `project-tracker.blueprints.<tracker>` when the project itself defines the tracker |

The first row that matches the level and category wins; `any` matches everything. A level and category that no row matches have no route, and a level skill stops instead of guessing. Put specific rows first and a catch-all last.

`## Moves`: what happens to the source when an item moves from one tracker to another.

| Column | Holds |
|---|---|
| `From` | the pin the item leaves |
| `To` | the pin it moves to |
| `Source after the move` | `moved` (close the source as moved) or `mirror` (keep it open) |

A pair with no row means `moved`, except that a move from a private tracker to a public one is never allowed, with a row or without: visibility is read from each reference's `Tracker` section, a row for that pair is invalid, and a skill that meets the pair stops. A private tracker's details never go into a public one. When an item moves from a public tracker to a private one, the public item says only that it is tracked internally, with no title or URL.

`## Review`: optional; where a branch goes for review, when that is not the host of the `origin` remote.

| Column | Holds |
|---|---|
| `Tracker` | the pin of the blueprints reference whose `Find review`, `Publish`, and `Checks` the `pr` skill runs |
| `Remote` | the git remote the branch is pushed to, such as `upstream` or `review` |

The table holds one row. With no `## Review` section, review goes to the host of the `origin` remote, found the way a skill finds the tracker with no routing; the `Routes` table never routes review, even through an `any` row.

Reading a pin: `reference load <pin>` resolves it. `reference load <pin> --format json` exits 0 either way and reports a `status`: `missing` (code `reference-missing`) means the pin is missing; `ambiguous` (code `reference-ambiguous`, the plugins in `options`) means a bare name is ambiguous. `--metadata` adds the composed frontmatter, so a found pin has its version (`implements`, or `contract`) in `metadata`; without it, a found pin prints its content alone. Exit 1 means the command could not complete, and exit 2 means it was called wrongly. To turn a bare name from `reference search` into a pin, run `reference where <name>`: its `used` list names the plugin, and with no `used`, only the project's own `.agents/references/` defines it and the bare name is the pin. A pin `repobuddy/project-tracker.<rest>` was written before these skills moved from the `repobuddy` plugin to `project-tracker`: read it as `project-tracker/project-tracker.<rest>`, load that, and tell the user once that the routing still names the old pin and that `project-tracker` change rewrites it. This holds for an intake document's `Pin` too.
