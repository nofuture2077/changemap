---
name: changemap
description: Describe one software change, either a plan before coding or a diff after it, as a changemap JSON file. It shows the change on a functional (features), technical (services, modules, endpoints, messages, tables, config) and runtime (processes, pods, ports) level, with the direct neighbours as context, and opens it in the changemap viewer. Use when the user says "changemap", "/changemap", "map this plan", "show what this change touches", or wants to compare a plan with what was built.
---

# changemap

You write **one JSON file** that describes one change. The changemap viewer (https://nofuture2077.github.io/changemap/) draws it as three graphs. The format is `schema.json` in this skill's folder (the folder this file is in, usually `~/.claude/skills/changemap`): read it first.

## 1. What to describe

The user's words decide the source:

- **plan**: a plan file (e.g. `~/.claude/plans/*.md`), the plan just discussed, or a pasted text. `source.kind: "plan"`. Read the code the plan touches, so that you name existing things the way they are named in the code.
- **diff**: real code changes, e.g. `git diff release...HEAD`, one merge commit, or a range, in one or more repos. `source.kind: "diff"`. Start from `git diff --stat`, then read the diffs that matter. Describe **what the code does**, not what commit messages claim.

`source.repos` lists the repo folder names. `source.ref` is the base commit or the range.

If the user wants plan and diff compared and a plan changemap of the same change already exists in `~/.changemap/<project>/`, read it first. Give an element in the diff **the same `layer`, `kind` and `name`** as in the plan when it is the same thing, because the viewer matches by these three. Never give two things the same name just to make them match: what was built differently has to show up as different.

## 2. Elements

An element is changed (`added`, `modified`, `removed`, `replaced`) or `unchanged`. Each changed element needs a `note`: one line on what changes about it. Add `before`/`after` only when a short snippet says more than the note (a signature, columns, a port, a value).

**Include an unchanged element only when it is a direct neighbour**, meaning it is linked to at least one changed element. Leave out everything further away. The validator rejects unchanged elements that have no link to a change.

### Functional level: `feature`
Something a user can see or do, named the way a user would name it ("Donor leaderboard block", "Connect a GiveHub fundraiser"). Use one feature per capability, never one per screen, component or file. Existing features the change builds on (e.g. "Alerts", "Event list") are unchanged neighbours.

### Technical level
| kind | what | name it |
|---|---|---|
| `service` / `app` | a deployable codebase or a front-end bundle | repo or entry point name: `chat-server`, `overlay.html` |
| `module` | one part of it with one job: a file or a folder | path from the repo root: `src/modules/donation/givehub.js` |
| `job` | a loop, schedule or poller | what it does: `GiveHub poller` |
| `library` | a package the code depends on (see *Package dependencies* below) | package name: `ws` |
| `external` | a third-party system or API | `GiveHub API v4` |
| `http` | one endpoint | `GET /givehub/set` (path without query) |
| `ws-message` | one WebSocket message type | the type string: `overlayState` |
| `event` | one internal event or pub/sub topic | the type string: `givehubProgress` |
| `table` | one database table | the table name |
| `migration` | one schema migration | its file path |
| `config` | an env var, setting key or flag | the key |

### Runtime level
`process`, `pod`, `container`, `port` (`8080/tcp`), `volume`. A process counts as **modified** when it gets a new outbound connection, port, env var, schedule or noticeably more load. Say which one in the note. A new outbound connection is also a `consumes` link from the process to the `external` element (`"change": "added"`), so it shows across levels.

### Package dependencies
Read the diff of every manifest (`package.json`, `pom.xml`, `requirements.txt`, `go.mod`, …). Each **direct** dependency the change adds, removes or upgrades is a `library` element: `added`, `removed` or `modified`, with `before`/`after` the versions (`8.18.0` → `8.23.0`) and the reason in the note. Link it from the service, app or module that uses it with `dependsOn`. Leave out lockfile-only changes and dev tools nobody ships, unless they are the point of the change. For a plan, list the packages it names or clearly needs.

Aim for **10–60 elements**. If you get more, group them, for example several files of one folder into one module.

## 3. Links

`from` → `to`, both ids from this file. Ids are short slugs (`f-donor-board`, `m-givehub`, `t-user-givehub-data`).

| kind | from → to |
|---|---|
| `dependsOn` | feature → feature it needs; module → module/library it needs |
| `realizedBy` | feature → the technical elements that build it |
| `contains` | service/app → module/job inside it; module → job it runs |
| `provides` | module → http/ws-message/event it offers; migration → table it creates or alters; process → port |
| `consumes` | module/job → http/ws-message/event/external/config it uses; process → external it connects to |
| `stores` | module/job → table it writes; process → volume |
| `runs` | process/pod/container → service/app/job it runs |
| `replacedBy` | replaced element → its replacement (required for `replaced`) |

Set `"change": "added"` on links the change creates and `"removed"` on ones it drops. Leave `change` out for links that stay.

## 4. Rest of the file

- `title`: the change in a few words.
- `summary`: two or three sentences on what it does for users.
- `risks` and `openQuestions`: short lines. For a diff, add anything the code leaves open.

## 5. Save, validate, open

`scripts/changemap.mjs` in this skill's folder checks and links changemaps. It needs only `node` (if `node` is not found, prefix the commands with `PATH=/opt/homebrew/bin:$PATH`).

1. Write the file to `~/.changemap/<project>/<slug>.<plan|diff>.json`, where `<project>` is the repo folder name (create the folders). Use the same slug for the plan and the diff of one change.
2. Run `node <skill folder>/scripts/changemap.mjs check <file>` and fix every problem until it prints ✓.
3. Run `node <skill folder>/scripts/changemap.mjs link --open <file> [<other file>]`. It opens the viewer in the browser and prints its link. Pass the plan and the diff together to compare them.
   The files travel inside the link, after the `#`: the browser never sends that part to a server, and nothing is uploaded. Anyone who has the link can see the change, so treat it like the file itself.
4. Tell the user, in a few lines, the file path, the counts per level, and anything surprising (in a comparison: what was built but not planned, and what was planned but not built). Say that the printed link can be shared, and what it carries.
