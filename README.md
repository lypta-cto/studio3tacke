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

Apple's Human Interface Guidelines are the design guide (`docs/style.md`).

- **Mac / iPad landscape** — a macOS sidebar (translucent, Studio / Economy
  sections that fold, the current page on an accent pill), collapses to an
  icon rail; ⌘K search.
- **Phone** — a tab bar (Home · Sessions · People · Money · More), large
  titles that collapse into the navigation bar, forms in bottom sheets.
  Add it to the Home Screen: it runs standalone with its own icon.
- **The one "+"** — in every navigation bar: *what happened?* Payment in ·
  Expense · Transfer · Session · Voucher.
- **Light and dark** — Settings → Appearance (Automatic / Light / Dark).
- **Rebrandable at runtime** — Settings → Studio renames the app everywhere
  (sidebar, browser tab, sign-in screen) without a redeploy. Admins only.
- **Sign-in with Google** — the front door. The email form stays folded behind
  it for the first owner. No public sign-up: accounts are created by an admin
  and claimed on the person's first Google sign-in.
- **Sessions** — access token in memory, rotating refresh token in an httpOnly
  cookie, every session a row the owner can revoke from Settings.

## Building blocks

All in `app/components/`, with usage in `docs/style.md`.

| Block | For |
| --- | --- |
| `AppPage` | Every screen: navigation bar, large title, back button, the "+" |
| `ListSection` + `ListRow` + `IconTile` | Inset grouped lists — the main building block |
| `FormSlideover` / `AppSheet` + `FieldRow` | Forms in a sheet: Cancel · title · Save, fields as rows |
| `SegmentedControl` | 2–5 peer choices (In / Out / Transfer, Month / Year) |
| `ActionSheet`, `useConfirm()` | Choices and confirmations (iOS action sheet and alert) |
| `AddButton` + `useQuickActions()` | The one "+" and what it offers |
| `StatePill`, `EmptyState` | A state capsule; a quiet empty screen |
| `SheetCard` | A dense table on a wide screen (the Money ledger) |
| `useCommandPalette()` | `register()` your own ⌘K groups alongside Go to |

## Docs

[`vision.md`](docs/vision.md) · [`architecture.md`](docs/architecture.md) ·
[`style.md`](docs/style.md) · [`deploy.md`](docs/deploy.md) ·
[`changelog.md`](docs/changelog.md)
