# Contributing

Thanks for your interest in improving `spec-driven-development`! This guide covers how the repository is organized and how to develop, test and release changes.

## Prerequisites

- **Node.js** ≥ 24 (the packages declare `engines.node >= 24.19.0`)
- **pnpm** 11 (the version is pinned in the root `package.json` via `packageManager`; running `corepack enable` will pick it up)

## Repository layout

```
.
├── packages/
│   ├── spec-glue/               # @computerwwwizards/spec-glue: Markdown spec → step bindings
│   │   ├── src/create-feature.ts
│   │   ├── 001.Scenario.rfc.md  # design RFCs live next to the package
│   │   └── Glossary.md
│   ├── screenplay-storybook/    # @computerwwwizards/screenplay-storybook: Screenplay DSL
│   │   └── src/serenity.ts
│   ├── spec-by-example-parser/  # @computerwwwizards/spec-by-example-parser: spec → AST
│   │   └── src/create-spec-parser.ts
│   └── spec-by-example-readers/ # @computerwwwizards/spec-by-example-readers: spec text → nodes, one entry per reader
│       └── src/parse-spec.spec.md
├── examples/
│   └── storybook-demo/          # Storybook project using both packages (not published)
├── docs/specs/                  # Alloy model of the draft BDD Spec AST
└── .changeset/                  # Pending release notes (Changesets)
```

This is a pnpm workspace (`packages/*` and `examples/*`). Shared dependency versions (`vitest`, `storybook`) are set once in the `catalog` section of `pnpm-workspace.yaml`.

## Getting started

```sh
pnpm install
```

| Command | What it does |
|---|---|
| `pnpm test` | Run all tests with Vitest |
| `pnpm test:spec-glue` | Run only `spec-glue` tests |
| `pnpm test:screenplay-storybook` | Run only `screenplay-storybook` tests |
| `pnpm test:spec-by-example-parser` | Run only `spec-by-example-parser` tests |
| `pnpm test:spec-by-example-readers` | Run only `spec-by-example-readers` tests |
| `pnpm build` | Build all packages with rslib (outputs to `dist/`) |
| `pnpm example:storybook` | Start the demo Storybook on port 6006 |
| `pnpm changeset` | Record a change for the next release |

## Development workflow

1. Create a branch from `main`.
2. Make your change and add or update tests. `spec-glue` is tested with its own Markdown specs (see `src/extract-bindings-minimal-spec.spec.md`), so prefer adding a scenario there.
3. Run `pnpm test` and `pnpm build`.
4. If your change affects a published package, run `pnpm changeset` and describe it. Pick `patch`, `minor` or `major` following semver (the project is `0.x`, so breaking changes are `minor`).
5. Open a pull request.

### Design changes

For significant API or behavior changes, write a short RFC next to the affected package, following [`packages/spec-glue/001.Scenario.rfc.md`](./packages/spec-glue/001.Scenario.rfc.md) (Summary, Motivation, Detailed Design, Drawbacks, Rationale and alternatives). Add new domain terms to the package's `Glossary.md`.

### The Spec AST drafts

`packages/spec-by-example-parser/src/ast.tsp` and `docs/specs/module-BddSpecAst.als` describe a planned format-agnostic AST. They are **drafts of assumptions**, not a binding contract. Changes to them are welcome, but keep the TypeSpec and Alloy models consistent with each other.

## Releases

Releases use [Changesets](https://github.com/changesets/changesets):

1. Merged PRs add `.changeset/*.md` entries.
2. `pnpm version` (`changeset version`) bumps package versions and writes changelogs.
3. Publishing to npm is done by the manually triggered **Release** GitHub Actions workflow (`.github/workflows/release.yml`), which builds and publishes `packages/*`.

`examples/storybook-demo` is private and ignored by Changesets.

## Dependencies

Dependabot opens weekly dependency-update PRs, and a workflow keeps `pnpm-lock.yaml` in sync. Use `catalog:` for dependencies shared across workspace packages.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
