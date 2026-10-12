# Napkin

## Corrections
| Date | Source | What Went Wrong | What To Do Instead |
|------|--------|----------------|-------------------|
| 2026-07-15 | self | Treated a project read-write bearer token as a sufficient William identity for shared access | Project tokens are capabilities, not distinct people; require a unique authenticated or anonymous principal per person, then explicitly map access members to expense participants |
| 2026-07-15 | self | Assumed a workspace `set()` response includes `content` because the SDK type declares it; the live service response omitted it | Verify workspace writes with a follow-up `get()` until the SDK/service response contract is aligned |
| 2026-07-08 | self | Reversed payment signs in balance calc: subtracted from sender and added to receiver | Payments reduce the receiver's credit and reduce the payer's debt: add to sender, subtract from receiver |


## User Preferences
- Single shared group, no multi-trip support.
- Equal split by default, but adjustable per expense.
- Simple file import/export as the "backend".
- Wipe the Vite starter UI; fresh minimal UI is fine.
- Currency: display as `$X.XX`.

## Patterns That Work
- Use absolute amounts in the `split` map, even when created from equal split.
- Keep calculations pure and separate from UI components.
- Use a small epsilon for floating-point money comparisons.
- When editing expense participants, immediately remove deselected people from the split state so validation totals stay correct.
- For mobile reflow of wide tables, dedicated card components + a small `useMediaQuery` hook are cleaner than CSS-only `data-label` reflow when the card layout should differ significantly from the table (e.g., title + amount prominent).
- **Local-First Sync**: Load file content instantly from local cache (`localStorage`), then perform background checking of remote cloud version. Debounce saving local updates to cloud. If offline, continue operating on local copy, marking as pending sync, and retry on next load or update.
- **Header Pill Modals**: Setup/Metadata screens (like group member management) should be placed in modal overlays accessible via a pill button in the title header rather than being displayed as primary navigation tabs. This helps users focus on primary transaction tabs (Expenses, Payments, Balances).
- **GitHub Pages Deployment**: Set the `base` path in `vite.config.js` to matching repository path (e.g., `/shared-expenses/`) and use `gh-pages` library with `"predeploy": "npm run build"` and `"deploy": "gh-pages -d dist"` scripts to automate deployment.
- **Modern UI Styling**:
  - **Aesthetics & Theming**: Use OKLCH color palettes and dynamic `@supports (color: light-dark(...))` for seamless system-adapted light/dark modes.
  - **Premium Controls**: Swap browser-default navigation tabs for pill-based Segmented Controls (`.tabs`) and checkbox inputs for styled toggle pills (`label:has(:checked)`).
  - **Visual Depth**: Apply glassmorphism (`backdrop-filter`) to modal backdrops and containers, and animate modal entrances (`modalFadeIn`) with a soft scale and translation pop.
- json-drop v0.3.0 accepts the existing API token for workspace APIs: `db.me()`, `db.workspaces.list()`, workspace creation, membership listing, and owner-only deletion all succeeded in a disposable lifecycle test on 2026-07-15.
- The workspace ledger smoke test successfully created a ledger with two expenses, listed and reread it, rejected a stale write with `409`, and persisted a third expense with a versioned update before cleanup.

## Patterns That Don't Work
- Blocking the UI/initial load on cloud database fetching, as this breaks offline usage and degrades performance.
- Repository-wide `git diff --check` currently reports trailing whitespace in pre-existing user edits to `src/index.css`; do not attribute or alter those unrelated changes during backend-design work.

## Domain Notes
- json-drop is currently used as a public project namespace: browser localStorage holds an optional project token, while expense data is stored as documents under `shared-expenses/`. Group sharing needs server-enforced, group-scoped credentials rather than sharing that project token.
- The linked json-drop SDK is v0.3.0 and provides anonymous sessions, role-based workspaces, invitations, recovery links, and workspace-scoped versioned documents. Use a workspace for an expense group; keep expense participants separate from workspace access members.
- Legacy `all-expenses` was migrated on 2026-07-15 into workspace `fXjVLqXxnAG1rwhs2ohCtn` with ledger document `noQqJ89kawU1miK2BAFMhL`; the full JSON payload matched the source, and the authenticated principal is its sole owner. The original legacy document remains unchanged.
- The frontend now uses workspace discovery and workspace-scoped ledger writes; an authenticated owner sees `all-expenses` through `workspaces.list()` and its `shared-expenses` collection. Invite UI must wait until an invite-redemption/anonymous-session route is implemented.
- Balance formula: `paid − owed + sent − received`.
  - `paid`: money the person paid on behalf of the group (positive).
  - `owed`: the person's share of expenses (negative).
  - `sent`: payments the person made to others (reduces their debt, positive).
  - `received`: payments the person received from others (reduces their credit, negative).
- Settlement uses greedy matching of largest debtor to largest creditor.
