# Architecture

## Overview

Grocery Split uses a client-server architecture in a pnpm monorepo. A React
application provides the user interface, and a Hono API handles application
requests on Cloudflare Workers. The API stores application data in Cloudflare
D1 through Drizzle ORM. Better Auth handles Google sign-in and sessions.

```text
Browser: React + React Router + TanStack Query
    |  HTTPS requests and session cookies
    v
Cloudflare Worker: Hono API + Better Auth <--> Google OAuth
    |  Drizzle ORM
    v
Cloudflare D1 database
```

The frontend is built with Vite and configured for deployment to Cloudflare.
Local development uses Vite, Wrangler, and a local D1 database. The root
[README](../README.md) explains setup and the development commands.

## Project Structure

```text
Grocery_Split/
├── documentation/             # Requirements, testing, and design artifacts
├── packages/
│   ├── react-frontend/        # React application and Playwright tests
│   ├── api/                   # Hono Worker, routes, middleware, API tests
│   ├── db/                    # Drizzle schema, migrations, and seed data
│   ├── validation/            # Shared Zod validators and TypeScript types
│   ├── eslint-config/         # Shared ESLint configuration
│   └── prettier-config/       # Shared Prettier configuration
├── .github/workflows/         # CI workflow
├── pnpm-workspace.yaml
└── package.json
```

The application packages have their own dependencies, TypeScript
configuration, and development scripts. pnpm workspaces link packages so the
API and frontend can share types and validation rules.

## Frontend — `packages/react-frontend`

- React and TypeScript implement pages for groups, shopping lists, trips,
  balances, and group settings. React Router maps URLs to the pages.
- Components in `src/components` handle the forms, item tables, payment
  history, and other reusable interface elements.
- `src/lib/client.ts` configures the typed Hono API client and Better Auth
  client. Requests include credentials so the session cookie reaches the API.
- TanStack Query manages server data and caching. Queries and cache keys live
  in `src/lib/queries.ts` and `src/lib/queryKeys.ts`.
- Vite builds the application, and the PWA plugin configures a web app
  manifest and static-asset caching. Playwright tests live in `e2e/`.

## API — `packages/api`

- `src/index.ts` creates the Hono Worker, configures CORS and error handling,
  mounts authentication, and connects the route modules.
- `src/routes` handles groups and memberships, invitations, items and their
  shares, trips, and transactions. Group resources are nested under
  `/api/groups/:groupId`; invitations can also be accepted under
  `/api/invites`.
- Authentication middleware resolves the current session. Protected routes
  require authentication, and parameter and membership checks restrict access
  to the relevant group and resources.
- `src/lib/balances.ts` calculates grocery debts and incorporates recorded
  payments. The API uses shared validation schemas to check request data.
- `wrangler.jsonc` configures Worker environments, origins, and D1 bindings;
  credentials are supplied separately from the source code.

## Database — `packages/db`

- Drizzle schema files define users and authentication data, groups and
  memberships, invitations, trips, items and their shares, and transactions.
  Relationships are defined in `src/relations.ts`.
- The API imports the shared schema and relationships and connects to the D1
  binding with Drizzle. Migration files record database schema changes.
- The seed script migrates and populates a local database for development and
  testing. See [the database README](../packages/db/README.md) for migration
  commands and production database configuration.

## Validation — `packages/validation`

Shared Zod schemas validate IDs, request parameters, and data such as groups,
items, trips, and transactions. The package also exports TypeScript types used
by the frontend and API, keeping the two sides aligned on data shapes.

## Authentication and Request Flow

1. The user signs in through Google using Better Auth. Better Auth stores
   account and session data in D1 and manages the session cookie.
2. The browser sends credentialed requests to the API. CORS is configured for
   the frontend origin, and authentication middleware resolves the session.
3. Protected routes validate the input and check group or resource access.
   They read or update D1 through Drizzle and return JSON to the frontend.
4. The frontend updates or invalidates cached queries so views reflect changes.

The access-control sequence diagrams are embedded in the [root README](../README.md).
The `/api/test/login` helper exists for browser tests and is enabled only in
`MODE=test`; it is not a production login method.

## Tooling and Design Artifacts

- pnpm manages the workspace, and shared ESLint and Prettier packages provide
  common checks. Husky runs the workspace pre-commit scripts, which use
  lint-staged in application packages.
- GitHub Actions runs formatting, lint, API tests, and Playwright tests. See
  [testing documentation](TESTING.md) for the test setup and limitations.
- The [database class diagram source](../packages/db/Database%20Class%20UML%20Diagram.drawio)
  can be edited in draw.io. The earlier design worksheets and diagrams are in
  [TE4](TE4/); treat planned portions of those documents as historical design
  decisions, and compare them with the current implementation when needed.
