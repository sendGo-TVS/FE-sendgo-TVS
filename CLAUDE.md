# CLAUDE.md

Guidance for working in this repo (the WhatsApp test console frontend).

## What this is
A React + Vite + TypeScript SPA — an internal-team console for sending WhatsApp
messages through Whapi.Cloud. It manages Whapi connections (one per linked
number), creates message templates, sends template campaigns (single or bulk)
with delivery tracking, and shows a live inbox.

The backend lives in a sibling folder: `../Backend` (Express + Postgres + Whapi).

## ⚠️ Rule: do not change the backend
This is a frontend repo. **Never edit files in `../Backend`** (or its DB/schema).
If a task needs a backend change — a new/changed endpoint, a different response
shape, a migration, etc. — **stop and tell me what's needed instead.** I will make
the backend change myself. Reading backend files to understand the API is fine.

## Commands
- `npm run dev` — start the dev server at http://localhost:3000
- `npm run build` — type-check (`tsc -b`) **and** production build (`vite build`)
- `npm run preview` — preview the production build

Always run `npm run build` after changes — it's the type-check + build gate used
throughout this project.

## Backend connection
- API base URL comes from `VITE_API_BASE_URL` (see `.env`), default
  `http://localhost:1337`. If left empty, the Vite dev proxy forwards `/v1` to
  the backend instead (`vite.config.ts`).
- The backend enables CORS for the frontend origin (`CORS_ORIGIN`), which must
  include `http://localhost:3000` (the FE dev port).
- Start the backend (`cd ../Backend && npm start`, port 1337) before the FE.

## Layout
- `src/api/client.ts` — fetch wrapper (`api.get/post/del`); throws `ApiCallError`
  shaped from the backend's `{ error: { code, message } }`.
- `src/api/types.ts` — all API request/response types.
- `src/api/templateCache.ts` — caches fetched WhatsApp templates per connection
  in localStorage (prefetched on Home so pages show data without a refresh).
- `src/auth.tsx` — `AuthProvider` + `useAuth`; session persisted in localStorage.
- `src/storage.ts` — localStorage-backed hooks (`useConnections`, `useTemplates`).
- `src/components/` — `TopNav` (floating circular dock, top), `TemplateBubble`
  (reusable WhatsApp message mockup), `TemplatePreview` (modal).
- `src/pages/` — `Home`, `Login`, `Connections`, `Templates` + `AddTemplate`,
  `SendMessage` (Campaigns list) + `AddCampaign`, `Inbox`, `Status`, `Users`.
- `src/styles.css` — single global stylesheet (no CSS modules / framework).
  Theme is a light/white WhatsApp palette via CSS variables at the top.

## Routes
`/` Home · `/connections` · `/campaigns` (+ `/campaigns/add`) ·
`/templates` (+ `/templates/add`) · `/tags` · `/blocklist` · `/inbox` · `/status` · `/users`. `/send` redirects to `/campaigns`.
The app is gated by login (`App.tsx` renders `<Login>` until there's a session).
Exception: `/u/:token` (`OptOut` page) is public — the opt-out link recipients get in campaign messages.

## Conventions & gotchas
- **Postgres ids come back as strings** (BIGSERIAL). Coerce with `Number()` before
  using as a number or sending where the backend expects an integer
  (e.g. `connection_id`). Types use `number | string` for these fields.
- WhatsApp credentials are **per-connection** in the DB, not env. A connection
  is a Whapi channel: `access_token` is the Whapi token, `phone_number_id` holds
  the Whapi channel id. The token is returned by the API and stored locally so
  editing prefills it (this is an internal tool).
- Templates are stored by the backend (no Meta review), always `APPROVED`. Three
  kinds (`templateKind()` in `api/types.ts`): plain message, message with real
  buttons (`BUTTONS` component: URL / PHONE_NUMBER / COPY_CODE / QUICK_REPLY, max 3),
  or poll (`POLL` component with `options` + `multiple`).
- The inbox reads chats live from Whapi; there is no webhook and no 24h window.
- "Add" flows are their **own pages** (`/templates/add`, `/campaigns/add`) opened
  by a `+` `icon-btn` in the card header — not inline forms or modals.
- Reuse `TemplateBubble` for any WhatsApp message preview.
- Use `ConfirmDialog` (components/) for "are you sure?" prompts, not `window.confirm`.
- Use the existing CSS classes (`card`, `card-head`, `list`/`list-row`, `btn`,
  `btn-secondary`, `btn-danger`, `btn-ghost`, `badge badge-*`, `select`,
  `add-field`) rather than introducing new styling patterns.

## Reference (key backend endpoints)
- `POST /v1/auth/login`, `GET /v1/auth/me`, `GET /v1/dashboard?days=`
- `POST /v1/connections` (`{ access_token, label }`), `GET /v1/connections` (admin: all, no tokens),
  `DELETE /v1/connections/:id` (admin; deletes it and everything under it),
  `GET /v1/connections/:id/status`
- `GET/POST /v1/whatsapp/:connectionId/templates`, `POST .../send-template`
- `POST /v1/campaigns` (single/bulk via `to`), `GET /v1/campaigns`,
  `GET /v1/campaigns/:id`, `DELETE /v1/campaigns/:id`, `DELETE /v1/campaigns` (`{ ids }`)
- `POST /v1/users`, `GET /v1/users`, `GET/POST /v1/users/:id/connections`,
  `DELETE /v1/users/:id/connections/:connectionId` (admin; also drops their tags on it)
- `GET/PUT /v1/users/:id/tags` (`{ tag_ids }`, PUT admin only) — a non-admin's inbox shows only chats
  from numbers in their tags (none without tags); `GET /v1/conversations` returns `restricted`, `tag_numbers`
- `GET/POST /v1/blocklist` (`?account_id=` / `{ account_id, phone_numbers, reason? }`),
  `POST /v1/blocklist/check`, `DELETE /v1/blocklist/:phone?account_id=` — per-connection;
  campaigns record blocked numbers as recipient status `blocked` and never send to them
- `GET/POST /v1/optout/:token` — public, no login; POST adds the recipient to the block list.
  `POST /v1/campaigns` takes optional `optout_text` (must contain `{link}`)
- `GET/POST /v1/status` (WhatsApp Status posts; `contacts` limits the audience)
- `GET /v1/conversations?connection_id=`, `GET /v1/conversations/:number`,
  `POST /v1/conversations/:number/reply`, `GET /v1/media/:id`
