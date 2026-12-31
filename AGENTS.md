# The Daily Score

Paste a daily-game result, parse it, and file it on the global leaderboard. Friends can filter that board. Share to Instagram builds a branded story.

Shared App Shell rules live in `.cursor/rules/`. Product behavior and IA live in `documentation/ARCHITECTURE.md` — keep this file short.

## Stack

React 19 (Vite 6) + Redux Toolkit 2 + Tailwind CSS 4 + Ionic React 8 + Capacitor 7 + Slate 0.148, Express 5 + PostgreSQL (`pg` 8) + Passport sessions. Push via `@capacitor/push-notifications` + Firebase Admin. Socket.io/group parlor tables may remain but are unlinked. Pin versions to `package.json`.

## Docs (read when relevant — do not inline unless asked)

- `documentation/ARCHITECTURE.md` — features, APIs, board/friends/stories behavior
- `documentation/DATABASE_SCHEMA.md` — `users`, `games`, `scores`, friends, groups (legacy)
- `documentation/TESTING_GUIDELINES.md`
- `documentation/BRAND_GUIDELINES.md` — Editorial Broadsheet
- `documentation/SCREENS.md`
- `tailwind.config.js` — paper, ink, carmine

## Product constraints

- Core IA: Home, Board, Profile (+ Admin for admins). Board query params and friends/paste/story rules are in `ARCHITECTURE.md`.
- `/groups`, `/messages`, `/join/:token` redirect to Board; do not re-link parlor/group UX unless asked.
- Persistence: update `DATABASE_SCHEMA.md` plus `server/db/schema.sql` and `server/db/migrations/` (`npm run db:migrate`). Cloud SQL schemas `qa` / `prod`.
- UI: existing tokens + `BRAND_GUIDELINES.md`; clone masthead, auth panel, or desk.
- No `@capacitor/camera` or photo-library Info.plist strings. `KeyboardResize.None`. iOS OAuth uses the system browser.
- Accounts: `password`, `google_id`, `apple_id` on `users` — no `auth_provider` / `provider_id`.

## Commands

- `npm test` — Jest
- `npm run dev` — Vite + Express
- `npm run db:migrate` — incremental SQL
- `npm run s` — Capacitor iOS sync (dev bundle id)
