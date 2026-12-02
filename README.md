# changemap

Shows one software change, either a **plan** before coding or a **diff** after it, on three levels:

- **Functional**: features users see
- **Technical**: services, modules, endpoints, messages, tables, config
- **Runtime**: processes, pods, ports

There is no system model to maintain. Each changemap holds the change plus its direct neighbours as grey context. An LLM writes it (skill `changemap`) and the viewer only draws it.

```
schema/changemap.schema.json   the format (also what the LLM is told to produce)
core/                          check (schema + rules), trace, summarize, compare plan vs. diff
viewer/                        React Flow + ELK app: three level tabs, grouped by topic or repo, trace on click, plan vs. diff
bin/changemap.mjs              validate <files> · open <files> (serves dist/ and opens the browser)
skill/changemap/SKILL.md       Claude Code skill, linked into ~/.claude/skills/changemap
examples/                      a made-up change (GiveHub fundraisers in a streaming chat app) as plan and as diff
maps/                          where the skill saves changemaps (not in git)
```

## Use

Online, without installing anything: https://nofuture2077.github.io/changemap/ (drop files on it, or open one by URL with `?file=<url>`, e.g. a raw.githubusercontent.com link). Files you drop stay in the browser.

Locally:

```sh
yarn install && yarn build
node bin/changemap.mjs validate examples/*.json
node bin/changemap.mjs open examples/givehub.plan.json examples/givehub.diff.json
```

In Claude Code, `/changemap` on a plan or a diff writes `maps/<project>/<slug>.<plan|diff>.json`, validates it and opens it.

`yarn dev` runs the viewer on http://localhost:5190, where you can drop files on it. `yarn test` runs typecheck, unit tests, the examples' validation and the build.

## Rules the validator enforces beyond the schema

- Every link points to an element in the file.
- Every unchanged element is linked to a changed one, so only direct neighbours are included.
- A replaced element has a `replacedBy` link.
- Element ids are unique, and at least one element changes.
