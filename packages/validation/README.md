# @grocery-split/validation

Shared TypeScript types and Zod schemas for the frontend and API. The package covers group, user,
invitation, item, trip, transaction, ID, and request parameter data. The API uses the validators to
check inputs; the frontend also imports types and validation rules.

## Structure

- `src/types/` defines exported TypeScript types.
- `src/validator/` defines Zod schemas and validation helpers.
- `src/index.ts` exports the package's public API.

When changing a shared data shape, update the relevant types, validators, callers, and tests
together. Validation unit tests live in `packages/api/test/validation.test.ts`; see the
[testing guide](../../documentation/TESTING.md) for commands.

From the repository root:

```bash
pnpm --filter @grocery-split/validation build
pnpm --filter @grocery-split/validation lint
pnpm --filter @grocery-split/validation format
```
