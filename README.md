# SendGo (Frontend)

A React + Vite + TypeScript UI for the [SendGo API](../Backend) (WhatsApp via Whapi.Cloud).
Navigation is a floating circular dock at the bottom of the screen.

## Sections
- **Home** — placeholder; shows backend health (API / WhatsApp / DB status).
- **Connections** — create a WhatsApp connection (`POST /v1/connections`); created
  connections are remembered locally (the backend has no list-all endpoint).
- **Send** — placeholder for now.
- **Templates** — create and store message templates (name, language, variables)
  locally for reuse.
- **Users** — create users (`POST /v1/users`), view a user's linked connections
  and link new ones.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
```

The dev server proxies `/v1/*` to the backend at `http://localhost:1337`
(see `vite.config.ts`), so start the backend first.

## Build

```bash
npm run build    # tsc type-check + vite production build -> dist/
```
