# Contributing

## Tools

This project is a pnpm monorepo. Use the pnpm version pinned in the root
`package.json`, Node.js 22.12 or newer, and the shared ESLint and Prettier
configuration in `packages/eslint-config` and `packages/prettier-config`.

## How to Contribute

- Report bugs by opening an issue and describe how to reproduce them.
- Discuss major features in an issue before starting work.
- Submit changes through a pull request and request review from the team.
- Keep the related sprint issue and its estimated and actual hours current.

## Development Setup

1. Clone the repository and run `pnpm install` at the root. This installs
   workspace dependencies and sets up the Husky hook through `prepare`.
2. Follow the [root README](../README.md#getting-started) to configure Google
   sign-in, local environment files, and the local D1 database. Keep credentials
   and local environment files out of commits.
3. Start the frontend and API in separate terminals from the root:

   ```bash
   pnpm --filter @grocery-split/react-frontend dev
   pnpm --filter @grocery-split/api dev
   ```

The frontend normally runs at `http://localhost:5173` and the API at
`http://localhost:8787`. The workspace contains `react-frontend`, `api`, `db`,
`validation`, and shared configuration packages. Run a package script with
`pnpm --filter <package-name> <script>`.

The `db` package defines the D1 schema and migrations. Consult its
[README](../packages/db/README.md) before generating or applying migrations,
especially against a production database.

## Testing and Checks

Run all configured tests from the root with `pnpm test`. Browser tests need
Chromium installed first. See [TESTING.md](TESTING.md) for installation,
individual commands, test databases, and limitations.

Each application package provides `lint` and `format` scripts; packages with a
`format-check` script can check formatting without changing files. For example:

```bash
pnpm --filter @grocery-split/react-frontend lint
pnpm --filter @grocery-split/react-frontend format-check
```

## Formatting and Hooks

The Husky pre-commit hook runs the root `pre-commit` script, which invokes
package-level lint-staged checks. These checks run formatting and linting for
staged files in the configured packages. Use the shared formatting and lint
settings when configuring your editor, and review any automatic changes before
committing.

## Commit Message Format

Use `<type>: <concise imperative description>`, for example:

- `feat: add search filtering options`
- `fix: prevent sign-in failure on Windows`
