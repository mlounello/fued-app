# Fued local-only architecture

Fued has no account, database, API, or cloud asset-storage dependency.

## Persistent game data

- Game settings, boards, answers, and uploaded images are stored in the browser's IndexedDB database named `fued-local`.
- This data belongs only to that browser profile on that device.
- The dashboard can export every local game to a JSON backup and replace the local database from a previously exported backup.
- Clearing site data removes the local games unless the user exported a backup first.

## Temporary operator/display state

- Scores, strikes, revealed answers, and the selected board/screen reset whenever the operator page is reloaded.
- The operator publishes the current audience payload to a separate browser IndexedDB database named `fued-local-display`.
- `BroadcastChannel` sends live changes to other tabs in the same browser profile.
- The audience display therefore works on the same computer and browser profile. Cross-device display synchronization is intentionally unsupported.

## Removed services

- Supabase Auth and profile administration
- Supabase database reads, writes, RPCs, and realtime channels
- Supabase Storage and signed asset URLs
- Server actions and display-payload API routes
- Supabase environment variables and service-role credentials

The historical database backup created before this conversion remains outside this repository as an emergency recovery artifact.
