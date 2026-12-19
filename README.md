# Gym Management System

An admin-only web app for a local gym in the Philippines. Members currently sign a paper logbook at the door. The goal is to speed up check-in and let the owner see attendance and income from home.

This portfolio project is at the proposal stage. The gym hasn't committed to adopting it, so the first milestone is a working demo with sample data only.

## What's built

- Cloudflare Access sign-in for active accounts, with separate permissions for the owner, staff and shared front desk.
- Staff management, including PIN resets and unlocks. The shared front desk requires a staff member's PIN for each change.
- Device pairing and revocation. The station at `/station` can verify its connection.
- An append-only audit log. The owner can filter changes by person, action and date.

## What's planned

- Member records and virtual ID cards with QR codes for check-in.
- Membership payments, walk-in fees and reports on attendance and income.
- SMS reminders before and on the day a membership expires. The demo will log messages without sending them.

## Stack

The app uses TypeScript throughout. One Cloudflare Worker serves the Hono API and the React app built with Vite. The UI uses Tailwind CSS and shadcn/ui. Drizzle ORM manages the Cloudflare D1 database. Private R2 storage is planned for member photos. Tests use Vitest and Playwright.

## Local setup

Use Node.js 24 and npm. From the repository root, run these commands on first setup.

```sh
npm ci
npx playwright install chromium
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

Open the localhost URL printed by Vite. You start as the owner. To try the audit log, edit a sample staff name under **Staff**, then open **Activity log**.

### Switch users

Set `DEV_IDENTITY_EMAIL` in `.dev.vars` to one of the addresses from [the sample seed](scripts/seed.sql), then restart `npm run dev`. Dev sign-in works only with `ENVIRONMENT=local` on `localhost` or `127.0.0.1`.

| Account              | DEV_IDENTITY_EMAIL      | Sample PIN                  |
| -------------------- | ----------------------- | --------------------------- |
| Owner (default)      | `owner@example.com`     | None set                    |
| Maria Santos (staff) | `maria@example.com`     | `1234`                      |
| Paolo Reyes (staff)  | `paolo@example.com`     | `5678`                      |
| Shared front desk    | `frontdesk@example.com` | Uses the staff member's PIN |

Personal accounts don't need a PIN to save changes. All current management screens are owner-only, so staff and front-desk users see a placeholder dashboard.

## npm scripts

| Command                    | Purpose                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `npm run dev`              | Start the Vite development server with the Cloudflare plugin.  |
| `npm run build`            | Generate Worker types, check TypeScript and build the app.     |
| `npm run preview`          | Build the app and preview it locally.                          |
| `npm run lint`             | Run ESLint and check formatting with Prettier.                 |
| `npm run format`           | Format files with Prettier.                                    |
| `npm run typecheck`        | Generate Worker types and check TypeScript.                    |
| `npm test`                 | Generate Worker types and run both Vitest projects once.       |
| `npm run test:e2e`         | Run Playwright tests in Chromium.                              |
| `npm run e2e:db`           | Reset, migrate and seed the separate end-to-end test database. |
| `npm run cf-typegen`       | Generate TypeScript types for Worker bindings with Wrangler.   |
| `npm run db:generate`      | Generate migrations from the Drizzle schema.                   |
| `npm run db:migrate:local` | Apply pending migrations to local D1.                          |
| `npm run db:seed:local`    | Add sample data to local D1, leaving existing rows unchanged.  |

## Testing

`npm test` runs two Vitest projects. The `workers` project tests server and shared code in the Workers runtime with local D1. The `client` project tests client code in Node.js with a mocked `fetch`.

`npm run test:e2e` resets and seeds its own database in `.wrangler/e2e` before each run. Playwright starts a separate Vite server on port 5174 and runs tests one at a time. Your local development database stays intact.

## Environments

- **Local** uses Vite, local D1 and the dev identity in `.dev.vars`.
- **Staging** is for testing changes with sample data before release.
- **Production** is reserved for the sample-data demo until the gym adopts the app.

The deployment plan gives staging and production separate Workers, D1 databases and R2 buckets on Cloudflare. Cloudflare Access protects the admin app on `workers.dev`. The station uses a device token. The maintainer handles deployments manually.

## Screenshots

Screenshots of the staff, device and activity screens will follow with sample data only.

## AI-assisted development

[AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md) and [`.ai/`](.ai/) are committed and public by design. They document the instructions, decisions and plans used during AI-assisted development.
