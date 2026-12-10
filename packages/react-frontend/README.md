# Grocery Split — Frontend

The React and Vite web application provides the group, shopping-list, trip, balance, and settings
interfaces. It communicates with the Hono API and uses Google sign-in through Better Auth.

## Getting Started

Follow the [root setup guide](../../README.md#getting-started) to install workspace dependencies,
configure the API and Google OAuth, and initialize local data. From the repository root, copy the
frontend environment template:

```bash
cp packages/react-frontend/.env.example packages/react-frontend/.env
```

The template points the frontend to `http://localhost:8787/` and sets its own origin to
`http://localhost:5173/`. These `VITE_` values are exposed to the browser; do not put secrets in
them. Start the frontend and API in separate terminals from the repository root:

```bash
pnpm --filter @grocery-split/react-frontend dev
pnpm --filter @grocery-split/api dev
```

Open `http://localhost:5173`. The API and its authentication configuration are needed for signed-in
application features.

## Commands

From the repository root:

```bash
pnpm --filter @grocery-split/react-frontend build         # type-check and build
pnpm --filter @grocery-split/react-frontend preview       # preview the build
pnpm --filter @grocery-split/react-frontend lint
pnpm --filter @grocery-split/react-frontend format
pnpm --filter @grocery-split/react-frontend format-check
pnpm --filter @grocery-split/react-frontend test          # Playwright tests
```

See the [testing guide](../../documentation/TESTING.md) for browser installation, test
configuration, and headed or interactive runs.

## Technology

- **React, TypeScript, and Vite** implement and build the frontend.
- **React Router** defines routes in `src/main.tsx`.
- **Hono RPC** supplies a typed API client using the API's exported router type.
- **TanStack Query** manages server data and caching; query definitions are in `src/lib/queries.ts`.
- **shadcn/ui and Tailwind CSS** provide interface components and styling.
- **Vite PWA** supplies an installable manifest and static-asset caching. Application features that
  need the API still require connectivity.

## Project Layout

```text
src/
├── components/    # application and reusable UI components
├── hooks/         # shared React hooks
├── lib/           # API client, queries, and utilities
├── routes/        # page components
└── main.tsx       # entry point and router
e2e/               # Playwright tests and fixtures
```
