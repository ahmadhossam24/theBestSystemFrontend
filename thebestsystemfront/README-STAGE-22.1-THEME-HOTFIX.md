# Stage 22.1 — Appearance hotfix

Apply this patch after Stage 22.1. Close the app tabs, stop your frontend development server, extract the changed/new files over the project root (overwrite matching files), and restart normally. Keep your existing browser site data. There is no data migration, change to the storage schema, new dependency or Django work.

## Changes

- The authenticated shell owns a single account-scoped theme store, shared with the Appearance page through React context.
- Selecting a theme applies its CSS variables and actual workspace/sidebar background colors immediately. All six existing theme IDs and saved preference keys remain compatible.
- The sidebar brand, navigation selection, workspace canvas, table headers and themed controls visibly reflect the palette. Data cells retain a neutral surface; reservation and warning/error/success colors retain meaning.
- Appearance is now a main sidebar item for all roles. The existing /settings/appearance route remains unchanged.
- A storage failure is reported clearly; the selected theme still works in the current session but may not survive refresh.

## Quick manual acceptance

1. Sign in, click **Appearance** directly in the sidebar (without opening Settings).
2. Switch from Ocean Blue to Rose, then Sage, then Graphite. Confirm the actual sidebar, brand header, active sidebar item, workspace background and top accent border change immediately, not just the preview card.
3. Navigate to a dataset/general table. Check the table header and selection styling follow the theme while your own reservation remains green.
4. Reload the browser tab. The theme should remain selected and visible. Sign out and sign back in as the same user; it should still be retained.
5. Sign into another account and select a different theme. Switch back and check each account retains its own selection.
6. In two tabs using the same account, select another theme in one tab; the other tab should update without a manual refresh.

Run the checks separately from your project root:

    node tests/run-stage22-theme-hotfix.mjs
    node tests/run-stage22.1.mjs
    node tests/run-stage22-regression.mjs

The automated checks passed here. Full Next.js/browser rendering was not executed: the supplied project source lacks its complete package manifest/dependencies and the local Chromium executable is unavailable. The quick manual acceptance remains the gate before the Django stages.
