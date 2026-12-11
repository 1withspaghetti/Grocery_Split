# Grocery Split

Grocery Split is a web application for roommates to coordinate grocery shopping and split costs fairly, including the cost of shared bulk items.

## About

Roommates often need a better way to coordinate grocery purchases, plan shopping trips, and work out who owes what. Grocery Split brings shared grocery tracking and expense splitting together so groups can plan purchases and see each person's share.

### Features

- Track groceries shared by a roommate group including cost, amount, and requesters.
- Organize groceries into trips, with a shopping list for each trip.
- Review group IOUs and see how grocery costs are split, including bulk items.

The app connects groups, shopping lists, trips, balances, and payment history to the API.

## Live App

Visit [Grocery Split](https://grocery-split.tyler.place), select **Sign in with Google** on the home page, and follow the Google sign-in prompts. Use the same button to create an account on your first visit; a separate Grocery Split password is not needed.

## Project Structure

- `packages/react-frontend`: React with Vite SPA PWA
- `packages/api`: Hono API using Cloudflare Workers
- `packages/db`: Drizzle schema and Cloudflare D1 migrations
- `packages/validation`: Shared TypeScript types and Zod schemas

## Getting Started

Requirements: Node.js 22.12 or newer, pnpm 11.22.0, and a Google account and Google OAuth web client for sign-in. The root package configuration pins pnpm.

Install dependencies and create local configuration files from the repository root:

```bash
pnpm install
cp packages/api/.env.example packages/api/.env
cp packages/react-frontend/.env.example packages/react-frontend/.env
```

To update an existing checkout, run these commands from the repository root:

```bash
git pull
pnpm install
```

In `packages/api/.env`, set `BETTER_AUTH_SECRET` to a new value generated with `openssl rand -base64 32`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to credentials for a Google OAuth **web application**. In the Google Cloud console, configure the OAuth consent screen and add `http://localhost:8787/api/auth/callback/google` as an authorized redirect URI. If the consent screen is in testing mode, add your Google account as a test user. Ask a project maintainer for access to the team's OAuth project, or create your own; never commit credentials.

The frontend template sets `VITE_FRONTEND_BASE` to `http://localhost:5173/` and `VITE_API_BASE` to `http://localhost:8787/`. These are public browser settings, not secrets. The API's matching local origins are in `packages/api/wrangler.jsonc`; update both sides and the Google redirect URI if you change ports or hosts.

Initialize the local D1 database and load sample data:

```bash
pnpm --filter @grocery-split/db db:seed
```

The seed command creates and migrates the local database and resets its sample records. It can replace existing sample data, so use it deliberately. For later schema changes, see [`packages/db/README.md`](packages/db/README.md).

### Run Locally

Start the frontend and API in separate terminals from the repository root:

```bash
pnpm --filter @grocery-split/react-frontend dev
```

```bash
pnpm --filter @grocery-split/api dev
```

Open [http://localhost:5173](http://localhost:5173) and sign in with Google. The API normally runs at `http://localhost:8787`.

## Documentation

See the [documentation folder](documentation/) for the [architecture](documentation/architecture.md), [SRD](documentation/SRD.docx), and other project materials.

The [UI prototype](https://www.figma.com/design/8jdYpanHlBggPlPfFc49g1/Grocery-Split-%E2%80%94-Mobile-Screens?node-id=0-1&t=64JDCJJH3wuiTpLH-1) documents the team's initial design. Last updated: October 2, 2026.

The [GitHub project board](https://github.com/users/SamanSP1386/projects/1/views/1) tracks the team's sprint work.

## Tests

Install dependencies with `pnpm install` and install the browser with
`pnpm --filter @grocery-split/react-frontend exec playwright install chromium`.
Run all tests from the repository root with `pnpm test`. See [testing documentation](documentation/TESTING.md)
for workspace commands, test data, and limitations.

## Contributing

See [contribution guidelines](documentation/CONTRIBUTING.md) for contribution guidelines.

## TE6: Access Control

We use Better Auth with Google sign-in instead of passwords. The session token is kept in an httpOnly cookie and sent with every API call.

### Sign Up
![Sign Up](documentation/TE6/TE6-SignUp-Flow.png)

### Sign In
![Sign In](documentation/TE6/TE6-SignIn-Flow.png)

### Protected Request
![Protected Request](documentation/TE6/TE6-Protected-Request.png)
