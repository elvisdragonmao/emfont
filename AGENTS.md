# Repository Guidelines

## Commit And PR Guidance

Use Linux kernel/Git-style commit subjects with a concrete area, subsystem, component, directory, package, or file prefix:

```
area: imperative patch summary
sub/sys: imperative patch summary
```

The prefix should name the repository area primarily changed. Prefer specific prefixes such as a directory, package, file, subsystem, or component name.

Do not use generic Conventional Commit prefixes such as `fix:`, `feat:`, `chore:`, `docs:`, or `refactor:` unless they are actual repository areas in this repository. The prefix should describe where the change belongs, not what type of change it is.

Use an imperative verb in the summary after the colon, such as `fix`, `clarify`, `split`, `validate`, `rename`, `remove`, `add`, `update`, `document`, etc. Do not use past tense verbs like `fixed` or `added`.

When a patch spans multiple areas, choose the narrowest common area if one exists. If no clear common area exists, use the primary behavior changed rather than listing multiple unrelated prefixes.

The summary after the colon should briefly describe what the patch does, because it becomes the first line shown in the git changelog. Keep it short, imperative, and specific. Prefer subjects under 72 characters. Use lowercase for the first word after the colon unless it is a proper noun, and do not end the subject with a period.

Examples:

```
storybook: clarify build ownership
web/routes: split route-level chunks
ui/field: fix select menu positioning
server/auth: validate session cookie
githooks.txt: improve the intro section
```

Use a commit body when the reason for the change is not obvious from the diff. Explain why the change is needed, not just what changed.

PRs should describe the changed area, summarize the user-visible or developer-visible impact, list validation commands run, link related issues, and include screenshots for visible web UI changes.

If no validation was run, state that explicitly and explain why. Do not claim to have run commands that were not actually executed.

For UI changes that are not easily captured in a screenshot, describe the visual change and any manual checks performed.

## emfont

- Read [plan.md](plan.md) for release gates. Later user decisions override historical prototype notes in [SPEC.md](SPEC.md). Preserve the separate deployed prototype, the legacy font service and the two-family pilot boundary.
- Use pnpm only. Before release run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and both target builds. Builds share an output directory, so finish one target before building another. Do not deploy with an ambiguous Wrangler config.
- Production enters through `apps/api/src/production.ts`. React Router renders public metadata and prerenders stable content. D1 controls visibility, R2 stores immutable font outputs and private uploads. The preview entry is intentionally isolated. See [data flows](apps/web/public/architecture.md) and [operations](docs/operations.md).
- Never edit a migration after applying it. Add a new numbered SQL migration and test both upgrade and empty database creation. Do not introduce admin fixtures, session credentials, unreviewed fonts or public URLs for private uploads.
- Treat the source digest, family, weight, plan digest and converter profile as one release input. Keep old URLs valid. Validate against original outlines and spacing, including U+0020, NFC/NFD mark attachment and cross-pack positioning. See [pack rules](packages/font-packs/README.md), [conversion](apps/runner/README.md) and [release checks](docs/font-packs.md).
- Blog posts live in `apps/web/app/features/guide/posts/<slug>.md` with metadata in `content.ts`. The build accepts embedded HTML only from reviewed repository files.
