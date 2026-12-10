# TE7 - Testing

## 1. Test-Driven Development Documentation

Fixing a bug where deleting groups returned the group instead of Status 204 with an empty body. 

First, I wrote a failing test that deletes a group and expects the status of 204. 
```ts
it("deletes a group", async () => {
    const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000003" });
    const res = await api.delete(`/api/groups/${createdGroupId}`, { headers });
    expect(res.status).toBe(204);
});
```
```
 FAIL  test/groups.test.ts > groups routes > deletes a group
AssertionError: expected 200 to be 204 // Object.is equality

- Expected
+ Received

- 204
+ 200

 ❯ test/groups.test.ts:368:22
    366|   const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000003" });
    367|   const res = await api.delete(`/api/groups/${createdGroupId}`, { headers });
    368|   expect(res.status).toBe(204);
       |                      ^
    369|  });
    370|
```

Then, I edited the DELETE /api/groups route to change the behavior

```diff
        .delete("/:groupId", validateGroupParam, async (c) => {
                const { user } = c.var.session;
 
-               const res = await db
+               await db
                        .delete(schema.group)
                        .where(and(eq(schema.group.id, c.var.groupId), eq(schema.group.ownerId, user.id)))
-                       .returning();
 
-               return c.json(firstOrNotFound(res, "Group Not Found") as Group);
+               return c.body(null, 204);
        })
```
And the test passed.
```
     ✓ deletes a group 14ms
```

BUT, then a previous test started to fail. It expected the delete route to return 404 (fail when you do not have permission to access the group), but it was now returning 204 (success) 

```
 FAIL  test/groups.test.ts > groups routes > fails to delete a group whom you are not the owner of
AssertionError: expected 204 to be 404 // Object.is equality

- Expected
+ Received

- 404
+ 204

 ❯ test/groups.test.ts:361:22
    359|   const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000002" });
    360|   const res = await api.delete("/api/groups/group00000000001", { headers });
    361|   expect(res.status).toBe(404);
       |                      ^
    362|   expect(await res.json()).toStrictEqual({ message: "Not Found" });
    363|  });
```
This needed me to refactor. 

This issue turned out to be caused by code not knowing if the sql command succeeded or not because it was no longer returning anything. 

The following fix was needed: 
```diff
        .delete("/:groupId", validateGroupParam, async (c) => {
                const { user } = c.var.session;
 
-               await db
+               const res = await db
                        .delete(schema.group)
                        .where(and(eq(schema.group.id, c.var.groupId), eq(schema.group.ownerId, user.id)))
+                       .returning();
+
+               if (res.length == 0) throw new HTTPException(404, { message: "Not Found" });
 
                return c.body(null, 204);
        })
```
So now if the group was not actually deleted, nothing is returned by the command and an error can be thrown.

Finally, all the tests passed.
```
 ✓ test/groups.test.ts (39 tests) 378ms
 ✓ test/trips.test.ts (45 tests) 436ms

 Test Files  3 passed (3)
      Tests  85 passed (85)
```

## 2. Unit Tests

Unit tests check isolated behavior without API requests. Vitest runs
`packages/api/test/validation.test.ts` against shared validators. Examples
include rejecting negative prices and duplicate item shares, accepting valid
prices and shares, and accepting an empty share list. The suite also tests
payment amounts and other validation rules.

```bash
pnpm --filter @grocery-split/api exec vitest run test/validation.test.ts
```

## 3. System Tests

Vitest and Cloudflare's Vitest plugin exercise the Worker routes, middleware,
authentication, and D1 together. For example, group tests check creation,
retrieval, authorization, and deletion; other files cover trips, items,
invitations, balances, and validation. The tests apply migrations and seed
isolated test databases.

```bash
pnpm --filter @grocery-split/api test
```

The API test script builds the API before running Vitest. Test sessions are
created with Better Auth's test utilities instead of the Google sign-in flow.

## 4. UI and Browser Tests

Playwright runs Chromium against the React application, a local Worker API,
and a separate local D1 database. Coverage includes:

- Creating groups, joining with invites, group access and ownership.
- Adding, editing, sharing, and deleting grocery items.
- Creating, editing, and deleting trips.
- Balances, payment corrections, and payment history.
- Form drafts, validation, error recovery, and navigation guards.

`e2e/balances-math.spec.ts` also uses the Playwright test runner for isolated
balance calculations; the other specs exercise browser workflows. Some tests
intercept requests to exercise failure and concurrency scenarios.

### Authentication and Test Database

Google sign-in is not automated. The browser tests use the test-only
`POST /api/test/login` route and Better Auth's test utilities to create a
session for a seeded user. The test plugin is loaded only in `MODE=test`.

Playwright resets, migrates, and seeds `packages/api/.wrangler/e2e` at the start
of a run, then starts the API at `http://localhost:8788` and frontend at
`http://localhost:5174`. These are separate from the normal development
database and ports. The configuration supplies test-only environment values;
no personal Google credentials are needed for the browser tests.

Install the browser and run tests from the repository root:

```bash
pnpm --filter @grocery-split/react-frontend exec playwright install chromium
pnpm --filter @grocery-split/react-frontend test
pnpm --filter @grocery-split/react-frontend test:headed
pnpm --filter @grocery-split/react-frontend test:ui
```

The last two commands open a visible browser or Playwright's interactive UI.

## Running Every Test

From the repository root, `pnpm test` runs each workspace's configured test
script, including the API and browser suites. Install dependencies with
`pnpm install` and Chromium as shown above first. `npm test` also invokes the
root script, but requires pnpm on the PATH.

The GitHub Actions workflow runs formatting and lint checks, API tests, and
Playwright tests, installing the browser and its system dependencies in CI.

## Limitations

- Google OAuth itself is not tested by the automated browser suite.
- Browser tests currently run only in Chromium.
- Browser tests share a database reset once per run and execute with one
  worker; individual tests must avoid conflicting with each other's data.
