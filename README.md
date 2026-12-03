# Studio 3 tačke

An app for running Studio 3 tačke, Milica's ceramics studio. Nuxt 4 frontend; the API is the
sibling repo [`studio3tacke-backend`](../studio3tacke-backend).

**The pages are deliberately empty.** Home and Settings exist, nothing else —
the domain gets defined with the owner before it gets built. See
[`docs/vision.md`](docs/vision.md).

Stack: Nuxt 4 (`ssr: false`), Nuxt UI v4, Tailwind CSS v4, TypeScript, ESLint.

## Running it

```bash
# 1. the API (other repo)
cd ../studio3tacke-backend
docker compose up -d db
.venv/bin/python -m app.cli dev        # http://localhost:8006

# 2. this
cp .env.example .env                   # NUXT_PUBLIC_API_BASE=http://localhost:8006/api/v1
npm install
npm run dev -- --port 3600
```

Checks before anything is pushed: `npm run lint`, `npm run typecheck`,
`npm run build`.

## What's in the shell

- **Collapsible sidebar** — resizable, collapses to an icon rail, slideover
  below `lg`; state persists.
- **Top bar** — breadcrumb, ⌘K search, notifications bell, light/dark toggle,
  user menu.
- **Live theming** — Settings → Appearance changes primary colour, neutral
  colour, font and corner radius for the whole app, instantly and persisted.
- **Rebrandable at runtime** — Settings → Workspace renames the app everywhere
  (sidebar, browser tab, sign-in screen) without a redeploy. Admins only.
- **Sign-in with Google** — the front door. The email form stays folded behind
  it for the first owner. No public sign-up: accounts are created by an admin
  and claimed on the person's first Google sign-in.
- **Sessions** — access token in memory, rotating refresh token in an httpOnly
  cookie, every session a row the owner can revoke from Settings.

## Building blocks

| Block | For |
| --- | --- |
| [`SheetCard`](app/components/SheetCard.vue) | The house list style — one grid template, badges, pills ([`docs/style.md`](docs/style.md)) |
| [`ContentCard`](app/components/ContentCard.vue) | Titled surface with header actions, footer and a loading state |
| [`DataTable`](app/components/DataTable.vue) | Search, sorting, pagination, loading and empty states over any row shape |
| [`StatCard`](app/components/StatCard.vue) | KPI tile with an optional delta badge |
| [`FormSlideover`](app/components/FormSlideover.vue) | Create/edit panel; fields in the default slot, footer buttons built in |
| [`EmptyState`](app/components/EmptyState.vue) | Placeholder for pages and panels with nothing in them |
| [`useConfirm()`](app/composables/useConfirm.ts) | `await confirm({ … })` before destructive actions |
| [`useCommandPalette()`](app/composables/useCommandPalette.ts) | `register()` your own ⌘K groups alongside Navigation |

## Docs

[`vision.md`](docs/vision.md) · [`architecture.md`](docs/architecture.md) ·
[`style.md`](docs/style.md) · [`deploy.md`](docs/deploy.md) ·
[`changelog.md`](docs/changelog.md)
