# @grocery-split/db

This package defines the Cloudflare D1 schema and relationships using
[Drizzle ORM](https://orm.drizzle.team/), along with migrations and local seed data. The API imports
the schema and uses D1 through Drizzle.

Unless noted otherwise, run the commands below from `packages/db`. See the
[root README](../../README.md#getting-started) for the full local setup.

## Initialize and Seed the Local Database

```bash
pnpm run db:seed
```

This creates or opens the local D1 database under the API package's `.wrangler` directory, applies
migrations, and loads sample data. The seed operation deletes and recreates its predefined sample
records, so use it deliberately. It also adds existing authenticated users to sample groups. The
browser tests use a separate database directory.

## Create Migrations

After changing schema files, generate a migration:

```bash
pnpm run db:generate
```

For custom SQL migrations:

```bash
pnpm run db:generate-custom
```

Review generated SQL before applying it. Check migrations for conflicts with `pnpm run db:check`.

## Apply Migrations

Apply migrations to an **existing local database**:

```bash
pnpm run db:migrate
```

The local Drizzle configuration locates the SQLite file under `packages/api/.wrangler`. If it does
not exist yet, initialize the local database with the seed command above. To inspect it, use
`pnpm run db:studio`.

### Production Database

Production commands connect to the configured remote D1 database. First copy the template from this
directory and set the Cloudflare account ID, database ID, and D1 API token:

```bash
cp .env.example .env
```

Keep this file and its credentials private. Confirm the target database and review migrations before
running:

```bash
pnpm run db:migrate-prod
pnpm run db:studio-prod
```

The second command opens Drizzle Studio against the configured production database. Use production
access with care.
